if (typeof importScripts === "function") importScripts("lib/core.js");

(function (chrome) {
// Firefox and Safari have a document-backed event page. Load our own
// analyzer only on demand and keep the handler in this extension context.
const eventPage = typeof document !== "undefined";
let analyzerLoad;
function loadAnalyzer() {
  if (!analyzerLoad) {
    analyzerLoad = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = chrome.runtime.getURL("analyzer-bundle.js");
      script.onload = () => typeof self.noPeekAnalyze === "function"
        ? resolve() : reject(new Error("Analyzer did not register"));
      script.onerror = () => reject(new Error("Analyzer failed to load"));
      document.head.append(script);
    }).catch(error => { analyzerLoad = null; throw error; });
  }
  return analyzerLoad;
}

const core = self.NoPeekCore;
const BADGE_ON = "#C2313E";
const BADGE_SAFE = "#8F2531";
const BADGE_OFF = "#8A6A1F";
const MAX_STATS = 100000;

let creatingOffscreen = null;
let aiStatus = { status: "idle", backend: "", peopleReady: false };
let globalStats = null;
let statsTimer = null;
const tabStats = new Map();

async function readSettings() {
  const { settings } = await chrome.storage.local.get("settings");
  return core.normalizeSettings(settings);
}

async function writeSettings(settings) {
  await chrome.storage.local.set({ settings: core.normalizeSettings(settings) });
  return settings;
}

async function ensureOffscreen() {
  if (eventPage) return loadAnalyzer();
  try {
    if (await chrome.offscreen.hasDocument()) return;
  } catch {}
  if (!creatingOffscreen) {
    creatingOffscreen = chrome.offscreen
      .createDocument({
        url: "analyzer.html",
        reasons: ["DOM_SCRAPING"],
        justification: "Runs the bundled image classification models locally on this device."
      })
      .catch((error) => {
        if (!/single offscreen|already exists/i.test(String(error))) throw error;
      })
      .finally(() => {
        creatingOffscreen = null;
      });
  }
  await creatingOffscreen;
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(label || "timeout")), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function validPayload(payload) {
  if (!payload || typeof payload !== "object") return false;
  const hasUrl = typeof payload.url === "string" && /^https?:\/\//i.test(payload.url);
  const hasData = typeof payload.dataUrl === "string" && /^data:image\//i.test(payload.dataUrl);
  if (!hasUrl && !hasData) return false;
  if (hasData && payload.dataUrl.length > 2500000) return false;
  return !!(payload.wantNsfw || payload.wantPeople);
}

async function sendToOffscreen(message, timeoutMs, label) {
  if (eventPage) return withTimeout(self.noPeekAnalyze(message), timeoutMs, label);
  let lastError = null;
  const deadline = Date.now() + Math.min(4000, timeoutMs);
  while (Date.now() < deadline) {
    try {
      const response = await withTimeout(
        chrome.runtime.sendMessage(message),
        timeoutMs,
        label
      );
      return response;
    } catch (error) {
      lastError = error;
      if (!/establish connection|receiving end/i.test(String((error && error.message) || error))) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 180));
    }
  }
  throw lastError || new Error(label || "offscreen-unavailable");
}

async function classify(payload) {
  if (!validPayload(payload)) return { ok: false, error: "invalid-request" };
  try {
    await ensureOffscreen();
    const response = await sendToOffscreen(
      {
        type: "classify",
        target: "np-offscreen",
        payload
      },
      45000,
      "ai-timeout"
    );
    if (response && typeof response === "object") {
      if (response.ok) aiStatus = { status: "ready", backend: response.backend || aiStatus.backend };
      return response;
    }
    return { ok: false, error: "empty-ai-response" };
  } catch (error) {
    return { ok: false, error: String((error && error.message) || error) };
  }
}

async function warmupAI(payload) {
  try {
    await ensureOffscreen();
    const response = await sendToOffscreen(
      {
        type: "warmup",
        target: "np-offscreen",
        wantNsfw: true,
        wantPeople: !!(payload && payload.wantPeople)
      },
      75000,
      "warmup-timeout"
    );
    if (response && response.ok) {
      aiStatus = {
        status: "ready",
        backend: response.backend || aiStatus.backend,
        peopleReady: !!response.peopleReady
      };
    }
    return response || { ok: false, error: "empty-warmup-response" };
  } catch (error) {
    return { ok: false, error: String((error && error.message) || error) };
  }
}

async function getGlobalStats() {
  if (globalStats) return globalStats;
  const { npStats } = await chrome.storage.local.get("npStats");
  globalStats ??= {
    days: npStats?.days || {},
    scanned: Number(npStats && npStats.scanned) || 0,
    blocked: Number(npStats && npStats.blocked) || 0,
    ai: Number(npStats && npStats.ai) || 0,
    since: Number(npStats && npStats.since) || Date.now()
  };
  return globalStats;
}

async function addGlobalStats(delta) {
  const stats = await getGlobalStats();
  const day = new Date().toLocaleDateString("sv-SE");
  const today = stats.days[day] ??= {scanned:0,blocked:0,ai:0};
  for (const key of Object.keys(today)) today[key] += delta[key];
  for (const old of Object.keys(stats.days).sort().slice(0,-7)) delete stats.days[old];
  stats.scanned = Math.min(MAX_STATS * 100, stats.scanned + delta.scanned);
  stats.blocked = Math.min(MAX_STATS * 100, stats.blocked + delta.blocked);
  stats.ai = Math.min(MAX_STATS * 100, stats.ai + delta.ai);
  if (!stats.since) stats.since = Date.now();
  if (!statsTimer) {
    statsTimer = setTimeout(async () => {
      statsTimer = null;
      const snapshot = await getGlobalStats();
      await chrome.storage.local.set({ npStats: snapshot });
    }, 1200);
  }
}

function recordTabStats(tabId, message) {
  if (typeof tabId !== "number") return;
  const delta = {
    scanned: Math.max(0, Math.min(5000, Number(message.scanned) || 0)),
    blocked: Math.max(0, Math.min(5000, Number(message.blocked) || 0)),
    ai: Math.max(0, Math.min(5000, Number(message.ai) || 0))
  };
  if (!delta.scanned && !delta.blocked && !delta.ai) return;
  const current = tabStats.get(tabId) || { scanned: 0, blocked: 0, ai: 0 };
  current.scanned += delta.scanned;
  current.blocked += delta.blocked;
  current.ai += delta.ai;
  tabStats.set(tabId, current);
  addGlobalStats(delta);
  updateBadgeForTab(tabId).catch(() => {});
}

async function updateBadgeForTab(tabId, tabArg) {
  if (!chrome.action?.setBadgeText || !chrome.action?.setBadgeBackgroundColor) return;
  let tab = tabArg;
  if (!tab) {
    try {
      tab = await chrome.tabs.get(tabId);
    } catch {
      return;
    }
  }
  let host = "";
  try {
    host = core.siteHost(tab.url || "");
  } catch {}
  if (!host) {
    await chrome.action.setBadgeText({ tabId, text: "" });
    return;
  }
  const settings = await readSettings();
  const effective = core.resolve(settings, host);
  const stats = tabStats.get(tabId);
  if (!effective.enabled) {
    await chrome.action.setBadgeText({ tabId, text: "OFF" });
    await chrome.action.setBadgeBackgroundColor({ tabId, color: BADGE_OFF });
    return;
  }
  await chrome.action.setBadgeBackgroundColor({
    tabId,
    color: effective.safe ? BADGE_SAFE : BADGE_ON
  });
  if (stats && stats.blocked > 0) {
    await chrome.action.setBadgeText({
      tabId,
      text: stats.blocked > 99 ? "99+" : String(stats.blocked)
    });
  } else {
    await chrome.action.setBadgeText({ tabId, text: "" });
  }
}

async function refreshAllBadges() {
  let tabs = [];
  try {
    tabs = await chrome.tabs.query({});
  } catch {
    return;
  }
  for (const tab of tabs) {
    if (tab.id) updateBadgeForTab(tab.id, tab).catch(() => {});
  }
}

async function queryAiStatus() {
  try {
    if (eventPage ? !self.noPeekAnalyze : !(await chrome.offscreen.hasDocument())) {
      return { status: "idle", backend: "", ready: false };
    }
    const response = await withTimeout(
      eventPage ? self.noPeekAnalyze({type:"status"}) : chrome.runtime.sendMessage({ type: "status", target: "np-offscreen" }),
      2500,
      "status-timeout"
    );
    return {
      status: response && response.ready ? "ready" : "loading",
      backend: (response && response.backend) || aiStatus.backend,
      ready: !!(response && response.ready),
      peopleReady: !!(response && response.peopleReady)
    };
  } catch {
    return { status: aiStatus.status, backend: aiStatus.backend, ready: false };
  }
}

chrome.runtime.onInstalled.addListener(async (details) => {
  const { settings } = await chrome.storage.local.get("settings");
  if (!settings) {
    await chrome.storage.local.set({ settings: core.DEFAULT_SETTINGS });
  }
  if (chrome.contextMenus?.create) await setupContextMenus().catch(() => {});
  if (details.reason === "install") {
    try {
      await chrome.tabs.create({ url: chrome.runtime.getURL("ui/options.html?welcome=1") });
    } catch {}
  }
  refreshAllBadges();
});

async function setupContextMenus() {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({id:"np-correct",title:"Always show this image until reload",contexts:["image"]});
  chrome.contextMenus.create({id:"np-block",title:"Always hide this image until reload",contexts:["image"]});
  chrome.contextMenus.create({id:"np-block-word",title:"Add selection to blocked words",contexts:["selection"]});
  chrome.contextMenus.create({id:"np-site-rules",title:"Manage site profiles",contexts:["page"]});
  chrome.contextMenus.create({
    id: "np-hide-image",
    title: chrome.i18n.getMessage("menuHideImage"),
    contexts: ["image"]
  });
  chrome.contextMenus.create({
    id: "np-reveal-image",
    title: chrome.i18n.getMessage("menuRevealImage"),
    contexts: ["image"]
  });
  chrome.contextMenus.create({
    id: "np-separator",
    type: "separator",
    contexts: ["image", "page"]
  });
  chrome.contextMenus.create({
    id: "np-pause-site",
    title: chrome.i18n.getMessage("menuPauseSite"),
    contexts: ["page"]
  });
  if (chrome.sidePanel?.open) chrome.contextMenus.create({
    id: "np-open-panel",
    title: chrome.i18n.getMessage("menuOpenPanel"),
    contexts: ["page", "action"]
  });
}

chrome.contextMenus?.onClicked?.addListener(async (info, tab) => {
  if (info.menuItemId === "np-site-rules") {
    await chrome.tabs.create({url:chrome.runtime.getURL("ui/options.html#tools")});
    return;
  }
  if (info.menuItemId === "np-block-word") {
    const s=await readSettings();
    const term=info.selectionText?.trim().toLowerCase().slice(0,64);
    if (!term || s.safe.enabled) return;
    s.keywords.custom=[...new Set([...s.keywords.custom,term])];
    s.keywords.enabled=true;
    s.level=core.deriveLevel(s);
    await writeSettings(s);
    return;
  }
  if (info.menuItemId === "np-open-panel") {
    try {
      await chrome.sidePanel.open({ windowId: (tab && tab.windowId) || undefined });
    } catch {}
    return;
  }
  if (!tab || !tab.id) return;
  if (info.menuItemId === "np-pause-site") {
    const host = core.siteHost(info.pageUrl || tab.url || "");
    if (!host) return;
    const settings = await readSettings();
    if (settings.safe.enabled) return;
    settings.sites[host] = { enabled: false };
    await writeSettings(settings);
    return;
  }
  const action = ({"np-correct":"correct","np-block":"block","np-hide-image":"hide"})[info.menuItemId] || "reveal";
  try {
    await chrome.tabs.sendMessage(
      tab.id,
      { type: "nopeek:context", action, srcUrl: info.srcUrl || "" },
      { frameId: info.frameId || 0 }
    );
  } catch {}
});

chrome.commands?.onCommand?.addListener(async (command, tab) => {
  const settings = await readSettings();
  if (settings.safe.enabled) return;
  if (command === "toggle-nopeek") {
    settings.enabled = !settings.enabled;
    await writeSettings(settings);
    return;
  }
  if (command === "reveal-page" && tab && tab.id) {
    try {
      await chrome.tabs.sendMessage(tab.id, { type: "nopeek:reveal-all" }, { frameId: 0 });
    } catch {}
  }
});

async function pixelSample(src) {
  if (typeof src!=="string" || !/^https?:\/\//i.test(src)) return null;
  const res=await fetch(src,{credentials:"omit",cache:"force-cache",signal:AbortSignal.timeout(8000)});
  if (!res.ok || !res.headers.get("content-type")?.startsWith("image/") || Number(res.headers.get("content-length"))>16000000) return null;
  const blob=await res.blob();
  if(blob.size>16000000) return null;
  const bitmap=await createImageBitmap(blob,{resizeWidth:14,resizeHeight:14});
  try {
    const canvas=new OffscreenCanvas(14,14);
    canvas.getContext("2d").drawImage(bitmap,0,0);
    const bytes=new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
    return {url:"data:image/png;base64,"+btoa(String.fromCharCode(...bytes))};
  } finally { bitmap.close(); }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type==="nopeek:pixelate" && sender.tab) {
    pixelSample(message.src).then(sendResponse,()=>sendResponse(null));
    return true;
  }
  if (!message || typeof message !== "object") return;

  if (message.type === "ai-status" && message.target === "np-background") {
    aiStatus = {
      status: message.status || "unknown",
      backend: message.backend || "",
      peopleReady: !!message.peopleReady
    };
    return;
  }

  if (message.type === "nopeek:classify") {
    classify(message.payload).then(sendResponse);
    return true;
  }



  if (message.type === "nopeek:warmup") {
    warmupAI(message).then(sendResponse);
    return true;
  }

  if (message.type === "nopeek:stats") {
    if (sender.tab && sender.tab.id) recordTabStats(sender.tab.id, message);
    sendResponse({ ok: true });
    return;
  }

  if (message.type === "nopeek:get-tab-stats") {
    const tabId = message.tabId;
    sendResponse({
      stats: tabStats.get(tabId) || { scanned: 0, blocked: 0, ai: 0 }
    });
    return;
  }

  if (message.type === "nopeek:get-global-stats") {
    getGlobalStats().then((stats) => sendResponse({ stats }));
    return true;
  }

  if (message.type === "nopeek:get-ai-status") {
    queryAiStatus().then(sendResponse);
    return true;
  }

  if (message.type === "nopeek:refresh-badges") {
    refreshAllBadges();
    sendResponse({ ok: true });
    return;
  }

  if (message.type === "nopeek:open-options") {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return;
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) refreshAllBadges();
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  updateBadgeForTab(tabId).catch(() => {});
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "loading" && changeInfo.url) {
    tabStats.delete(tabId);
  }
  if (changeInfo.status === "complete" || changeInfo.url) {
    updateBadgeForTab(tabId, tab).catch(() => {});
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  tabStats.delete(tabId);
});

refreshAllBadges();

})(globalThis.browser || globalThis.chrome);
