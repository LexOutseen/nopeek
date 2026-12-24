(() => {
  "use strict";

  const UI = window.NoPeekUI;
  const core = UI.core;
  const { $, $$, msg, coverName } = UI;


  const LEVEL_ORDER = ["off", "explicit", "suggestive", "everything"];

  const state = {
    settings: null,
    eff: null,
    tab: null,
    host: "",
    page: null,
    ai: null,
    statsTimer: null
  };

  let uiState = { coverOpen: false };

  function readUi() {
    return new Promise((resolve) => {
      chrome.storage.local.get("popupUi", (data) => {
        const saved = (data && data.popupUi) || {};
        resolve({ coverOpen: !!saved.coverOpen });
      });
    });
  }

  function writeUi() {
    chrome.storage.local.set({ popupUi: uiState });
  }

  function renderDisclosure() {
    const locked = !!(state.settings && state.settings.safe.enabled);
    const open = uiState.coverOpen && !locked;
    $("#coverGroup").classList.toggle("open", open);
    $("#coverHead").setAttribute("aria-expanded", open ? "true" : "false");
    $("#coverHead").disabled = locked;
  }

  let panelMode = new URLSearchParams(location.search).get("panel") === "1" || window.innerHeight > 620;
  function enablePanelMode() {
    panelMode = true;
    document.documentElement.classList.add("panel");
    document.body.classList.add("panel");
    const opener = $("#openPanel");
    if (opener) opener.hidden = true;
  }
  if (panelMode) enablePanelMode();
  try {
    chrome.runtime
      .getContexts?.({ contextTypes: ["SIDE_PANEL"] })
      .then((contexts) => {
        if (contexts && contexts.length) enablePanelMode();
      })
      .catch(() => {});
  } catch {}
  const reduceMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function brand() {
    const root = $("#brand");
    root.innerHTML = `${UI.brandMark()}<span class="brand-copy"><span class="brand-name">NoPeek</span><span class="brand-sub">by Outseen Digital</span></span>`;
  }

  function levelName(level) {
    const plan = core.LEVELS[level];
    return plan ? msg(plan.label) : msg("popStatusOn");
  }

  function levelShort(level) {
    const plan = core.LEVELS[level];
    return plan ? msg(`${plan.label}Short`) : msg("popStatusOn");
  }

  // The pill carries the state; the headline names the protection state.
  function statusInfo(active, paused) {
    if (!state.eff) return { pill: "", cls: "" };
    if (state.eff.safe) return { pill: msg("popSafePill"), cls: "safe" };
    if (paused) return { pill: msg("popPausedPill"), cls: "paused" };
    if (!state.eff.enabled || !active) return { pill: msg("popOffPill"), cls: "off" };
    return { pill: msg("popOnPill"), cls: "on" };
  }

  function profileName(profile) {
    return msg(`popProfile${profile.charAt(0).toUpperCase()}${profile.slice(1)}`);
  }

  function aiLabel() {
    if (!state.eff.siteEnabled && !state.eff.safe && state.settings.enabled) return { text: msg("popAiPaused"), dot: "" };
    if (!state.eff.enabled || (!state.eff.nsfw.enabled && !state.eff.people.enabled)) {
      return { text: msg("popAiOff"), dot: "" };
    }
    if (!state.ai || state.ai.status === "idle") return { text: msg("popAiIdle"), dot: "" };
    if (state.ai.status === "error") return {text:msg("popAiError"), dot:"off"};
    if (state.ai.ready) return { text: msg("popAiReady"), dot: "on" };
    if (state.ai.status === "loading") return { text: msg("popAiLoading"), dot: "warn" };
    return { text: msg("popAiIdle"), dot: "" };
  }

  function setDot(el, mode) {
    if (!el) return;
    el.classList.remove("on", "warn", "off");
    if (mode) el.classList.add(mode);
  }

  function setStat(el, value) {
    const next = Math.max(0, Number(value) || 0);
    const from = Number(el.dataset.value) || 0;
    el.dataset.value = String(next);
    if (el.npRaf) cancelAnimationFrame(el.npRaf);
    if (reduceMotion || from === next || Math.abs(next - from) > 400) {
      el.textContent = UI.formatNumber(next);
      return;
    }
    const start = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - start) / 220);
      const eased = 1 - Math.pow(1 - t, 3);
      el.textContent = UI.formatNumber(Math.round(from + (next - from) * eased));
      if (t < 1) el.npRaf = requestAnimationFrame(step);
      else el.npRaf = 0;
    };
    el.npRaf = requestAnimationFrame(step);
  }

  function renderStats() {
    const stats = (state.page && state.page.stats) || { blocked: 0, scanned: 0, ai: 0 };
    setStat($("#statBlocked"), stats.blocked);
    setStat($("#statScanned"), stats.scanned);
    setStat($("#statAi"), stats.ai);
  }

  function renderLevels() {
    const root = $("#levelGrid");
    if (root.childElementCount !== LEVEL_ORDER.length) {
      root.innerHTML = LEVEL_ORDER.map((level) => {
        const plan = core.LEVELS[level];
        return UI.levelButton(level, levelShort(level), msg(`${plan.label}Hint`));
      }).join("");
      for (const button of $$("button", root)) {
        button.addEventListener("click", () => pickLevel(button.dataset.level));
      }
    }
    for (const button of $$("button", root)) {
      const level = button.dataset.level;
      const on = level === state.eff.level;
      button.classList.toggle("active", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
      button.setAttribute("aria-label", levelName(level));
      button.title = levelName(level) + " — " + msg(core.LEVELS[level].label + "Hint");
      button.disabled = !!state.settings.safe.enabled;
    }
    const plan = core.LEVELS[state.eff.level];
    $("#levelHelp").textContent = plan ? msg(`${plan.label}Body`) : "";
  }

  function previewCover(style) {
    UI.paintCoverPreview($("#coverSample"), style, state.settings.cover.custom, coverName(style));
  }

  function bindCoverPreview(root) {
    for (const button of $$("button", root)) {
      const show = () => previewCover(button.dataset.style);
      const hide = () => previewCover(state.settings.cover.style);
      button.addEventListener("pointerenter", show);
      button.addEventListener("pointerleave", hide);
      button.addEventListener("focus", show);
      button.addEventListener("blur", hide);
    }
  }

  function renderCover() {
    const root = $("#coverGrid");
    if (root.childElementCount !== core.COVER_STYLES.length) {
      root.innerHTML = core.COVER_STYLES.map((style) => UI.coverSwatch(style, coverName(style))).join("");
      bindCoverPreview(root);
      for (const button of $$("button", root)) {
        button.addEventListener("click", () => pickCover(button.dataset.style));
      }
    }
    const custom = state.settings.cover.custom;
    for (const button of $$("button", root)) {
      const style = button.dataset.style;
      const name = coverName(style);
      const swatch = $(".cover-swatch", button);
      if (button.dataset.style !== "custom") UI.paintSurface(swatch,button.dataset.style,custom,true);
      if (style === "custom") {
        swatch.classList.toggle("has-custom", !!custom);
        swatch.style.backgroundImage = custom ? `url("${custom}")` : "";
      }
      const on = style === state.settings.cover.style;
      button.classList.toggle("active", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
      button.setAttribute("aria-label", name);
      button.title = name;
      button.disabled = !!state.settings.safe.enabled;
    }
    $("#coverSummary").textContent = coverName(state.eff.cover.style);
    previewCover(state.settings.cover.style);
    const row = $("#coverCustomRow");
    row.hidden = state.settings.cover.style !== "custom";
    $("#coverCustomState").textContent = custom ? msg("coverCustomLoaded") : msg("coverCustomEmpty");
    $("#coverPick").disabled = !!state.settings.safe.enabled;
  }

  function renderSiteIcon() {
    const avatar = $("#siteAvatar");
    const pageUrl = state.host ? state.tab.url : "";
    if (avatar.dataset.page === pageUrl) return;
    avatar.dataset.page = pageUrl;
    avatar.innerHTML = npIcons.globe;
    if (!pageUrl || !chrome.runtime.getManifest().permissions.includes("favicon")) return;
    const url = new URL(chrome.runtime.getURL("_favicon/"));
    url.searchParams.set("pageUrl", pageUrl);
    url.searchParams.set("size", "32");
    const image = new Image();
    image.alt = "";
    image.onload = () => {
      if (avatar.dataset.page === pageUrl) avatar.replaceChildren(image);
    };
    image.src = url.href;
  }

  function renderSite() {
    const host = state.host;
    $("#siteHost").textContent = host || msg("popNoSite");
    renderSiteIcon();
    $(".site-card").classList.toggle("unavailable", !host);
    $("#siteHost").title = host;
    const paused = !!(host && state.settings.sites[host] && state.settings.sites[host].enabled === false);
    const stateLabel = $("#siteState");
    stateLabel.textContent = !host ? msg("popNoSiteHint") : paused ? msg("popSitePaused") : msg("popSiteActive");
    stateLabel.classList.toggle("paused", paused);
    const button = $("#siteToggle");
    button.textContent = paused ? msg("popResumeSite") : msg("popPauseSite");
    button.disabled = !host || state.settings.safe.enabled;
  }

  function render() {
    const active = state.eff.enabled && (state.eff.hideAll || state.eff.nsfw.enabled || state.eff.people.enabled || state.eff.keywords.enabled);
    const paused = !state.eff.safe && !state.eff.siteEnabled && state.settings.enabled;
    const profile = state.eff.profile;
    const info = statusInfo(active, paused);
    $("#statusTitle").textContent = state.eff.safe ? msg("popStatusSafe") : paused ? msg("popStatusPaused") :
      !state.eff.enabled ? msg("popStatusOff") : active ? msg("popStatusProtected") : msg("popStatusNoFilters");
    $("#statusDetail").textContent = paused ? msg("popDetailPaused") :
      !state.eff.enabled || !active ? msg("popDetailInactive") :
      profile !== "custom" && !state.eff.safe ? msg("popDetailProfile", [profileName(profile)]) :
      state.eff.people.enabled && !state.eff.nsfw.enabled && !state.eff.keywords.enabled ? msg("popDetailPeople") :
      state.eff.hideAll ? msg("popDetailAll") : levelName(state.eff.level);
    $("#statusPill").textContent = info.pill;
    $("#hero").classList.toggle("inactive", !active);
    const pill = $("#statusPill");

    pill.className = `pill ${info.cls}`.trim();

    const hero = $("#hero");
    hero.classList.toggle("on", state.eff.enabled && state.eff.siteEnabled && !state.eff.safe);
    hero.classList.toggle("off", !state.eff.enabled || !state.eff.siteEnabled || state.eff.safe);
    hero.classList.toggle("safe", !!state.eff.safe);

    const safe = state.settings.safe.enabled;
    $("#safeBanner").hidden = !safe;
    $("#enabled").checked = safe ? true : state.settings.enabled;
    $("#enabled").disabled = safe;
    UI.syncSwitch($("#enabled"));
    $("#shieldFirst").disabled = safe || state.eff.profile !== "custom" || state.eff.level === "off";
    UI.setSwitch($("#shieldFirst"),state.eff.shieldFirst);

    renderLevels();
    renderCover();
    renderSite();
    renderStats();
    renderDisclosure();

    const ai = aiLabel();
    $("#aiState span:last-child").textContent = ai.text;
    setDot($("#aiState .dot"), ai.dot);

    const reveal = $("#revealPage");
    const revealed = !!(state.page && state.page.revealedAll);
    reveal.textContent = revealed ? msg("popRestore") : msg("popReveal");
    reveal.disabled = safe || !state.eff.reveal || !state.eff.enabled || !state.host;
    $("#rescan").disabled = !state.host;
  }

  async function commit(mutator) {
    if (!state.settings || state.settings.safe.enabled) return;
    mutator(state.settings);
    state.settings.level = core.deriveLevel(state.settings);
    state.settings = await UI.writeSettings(state.settings);
    state.eff = core.resolve(state.settings, state.host);
    render();
  }

  async function pickLevel(level) {
    if (state.settings.safe.enabled) return;
    state.settings = core.applyLevel(state.settings, level);
    state.settings = await UI.writeSettings(state.settings);
    state.eff = core.resolve(state.settings, state.host);
    render();
  }

  async function pickCover(style) {
    if (state.settings.safe.enabled) return;
    if (style === "custom" && !state.settings.cover.custom) {
      await commit((settings) => {
        settings.cover.style = "custom";
      });
      $("#coverFile").click();
      return;
    }
    await commit((settings) => {
      settings.cover.style = style;
    });
  }

  async function pickCustomImage(file) {
    if (!file) return;
    const result = await UI.readCoverImage(file);
    if (!result.ok) {
      UI.toast(msg(result.reason));
      return;
    }
    await commit((settings) => {
      settings.cover.custom = result.dataUrl;
      settings.cover.style = "custom";
    });
    UI.toast(msg("coverCustomDone"));
  }

  async function refreshStats() {
    const tab = state.tab;
    const next = core.resolve(state.settings,state.host);
    if(next.profile !== state.eff.profile){state.eff=next;render();}
    if (state.tab && state.tab.id) {
      const response = await UI.send({ type: "nopeek:get-tab-stats", tabId: state.tab.id });
      if (tab !== state.tab) return;
      const stats = response && response.stats;
      if (stats) {
        if (!state.page) state.page = { stats: { blocked: 0, scanned: 0, ai: 0 } };
        state.page.stats = stats;
      }
    }
    const page = await UI.sendTab(state.tab && state.tab.id, { type: "nopeek:get-page-stats" });
    if (tab !== state.tab) return;
    if (page) state.page = page;
    renderStats();
    const reveal = $("#revealPage");
    if (page && !state.settings.safe.enabled) {
      const revealed = !!page.revealedAll;
      reveal.textContent = revealed ? msg("popRestore") : msg("popReveal");
    }
  }

  async function refreshAi() {
    state.ai = await UI.send({ type: "nopeek:get-ai-status" });
    const ai = aiLabel();
    $("#aiState span:last-child").textContent = ai.text;
    setDot($("#aiState .dot"), ai.dot);
  }

  function bind() {
    for (const el of document.querySelectorAll("[data-icon]")) el.innerHTML = npIcons[el.dataset.icon];
    $("#editProfile").onclick = () => UI.openOptions("tools");
    $("#viewActivity").onclick = () => UI.openOptions("activity");
    $("#coverHead").addEventListener("click", () => {
      uiState.coverOpen = !uiState.coverOpen;
      writeUi();
      renderDisclosure();
      if(uiState.coverOpen) setTimeout(()=>$("#coverGroup").scrollIntoView({block:"nearest"}),240);
    });

    $("#enabled").addEventListener("change", (event) => {
      const checked = event.target.checked;
      UI.syncSwitch(event.target);
      commit((settings) => {
        settings.enabled = checked;
      });
    });
    UI.bindSwitch($("#shieldFirst"), (checked) =>
      commit((settings) => {
        settings.shieldFirst = checked;
      })
    );

    $("#coverPick").addEventListener("click", () => $("#coverFile").click());
    $("#coverFile").addEventListener("change", (event) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = "";
      pickCustomImage(file);
    });

    $("#siteToggle").addEventListener("click", () => {
      if (!state.host) return;
      commit((settings) => {
        const rule = settings.sites[state.host];
        const paused = rule && rule.enabled === false;
        if (paused) delete settings.sites[state.host];
        else settings.sites[state.host] = { enabled: false };
      });
    });

    $("#revealPage").addEventListener("click", async () => {
      const revealed = !!(state.page && state.page.revealedAll);
      const response = revealed
        ? await UI.sendTab(state.tab && state.tab.id, { type: "nopeek:resume" })
        : await UI.sendTab(state.tab && state.tab.id, { type: "nopeek:reveal-all" });
      if (response && response.ok) {
        UI.toast(revealed ? msg("popToastResumed") : msg("popToastRevealed"));
        await refreshStats();
      } else {
        UI.toast(msg("toastSafeLocked"));
      }
    });

    $("#rescan").addEventListener("click", async () => {
      const response = await UI.sendTab(state.tab && state.tab.id, { type: "nopeek:rescan" });
      if (response && response.ok) UI.toast(msg("popToastRescanned"));
      await refreshStats();
    });

    const panelButton = $("#openPanel");
    if (panelMode || !chrome.sidePanel || !chrome.sidePanel.open) {
      panelButton.hidden = true;
    } else {
      panelButton.hidden = false;
      panelButton.addEventListener("click", async () => {
        try {
          await chrome.sidePanel.open({ windowId: state.tab && state.tab.windowId });
          window.close();
        } catch {
          UI.toast(msg("popPanelFailed"));
        }
      });
    }

    $("#manageSafe").addEventListener("click", () => {
      UI.openOptions("safe");
      if (!panelMode) window.close();
    });
    $("#openOptions").addEventListener("click", () => {
      UI.openOptions("general");
      if (!panelMode) window.close();
    });

    let tabRequest = 0;
    async function updateSite() {
      const request = ++tabRequest;
      const tab = await UI.activeTab();
      if (request !== tabRequest) return;
      state.tab = tab;
      state.host = core.siteHost(tab?.url || "");
      state.page = null;
      state.eff = core.resolve(state.settings, state.host);
      render();
      await refreshStats();
    }
    chrome.tabs.onActivated.addListener(updateSite);
    chrome.tabs.onUpdated.addListener((id, change) => {
      if (id !== state.tab?.id) return;
      if (change.url || change.status === "loading") updateSite();
      else if (change.favIconUrl || change.status === "complete") {
        delete $("#siteAvatar").dataset.page;
        renderSiteIcon();
      }
    });

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes.settings) return;
      state.settings = core.normalizeSettings(changes.settings.newValue);
      state.eff = core.resolve(state.settings, state.host);
      render();
    });
  }

  async function init() {
    brand();
    UI.applyI18n();
    state.settings = await UI.readSettings();
    uiState = await readUi();
    state.tab = await UI.activeTab();
    state.host = core.siteHost((state.tab && state.tab.url) || "");
    state.eff = core.resolve(state.settings, state.host);
    render();
    bind();
    await Promise.all([refreshStats(), refreshAi()]);
    state.statsTimer = setInterval(() => {
      refreshStats();
      refreshAi();
    }, 2500);
    window.addEventListener("pagehide", () => clearInterval(state.statsTimer));
  }

  init();
})();
