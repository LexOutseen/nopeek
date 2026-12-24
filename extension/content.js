(() => {
  "use strict";
  if (window.__noPeekContentLoaded) return;
  window.__noPeekContentLoaded = true;

  const core = globalThis.NoPeekCore;
  if (!core) return;

  const hostName = location.hostname || "";
  const CACHE_LIMIT = 400;
  const state = {
    raw: null,
    eff: null,
    matcher: null,
    started: false,
    revealedAll: false,
    aiDown: false,
    aiFailStreak: 0,
    aiRunning: false,
    aiQueue: [],
    aiQueued: new WeakSet(),
    aiScheduled: new WeakSet(),
    aiSent: 0,
    pending: new Map(),
    requestSeq: 0,
    tracked: new WeakMap(),
    painted: new WeakMap(),
    covered: new Set(),
    aiCache: new Map(),
    counters: { scanned: 0, blocked: 0, ai: 0 },
    pendingStats: { scanned: 0, blocked: 0, ai: 0 },
    statsTimer: null,
    scheduled: new Set(),
    idleHandle: null,
    ui: null,
    badgeTarget: null,
    hideTarget: null,
    hideFrame: 0,
    toastTimer: null,
    scanRoots: new WeakSet(),
    bgPending: new Set(),
    bgFrame: 0,
    contextInvalid: false
  };

  const t = (key, substitutions) => {
    try {
      return chrome.i18n.getMessage(key, substitutions) || key;
    } catch {
      return key;
    }
  };

  const uiLocale = (() => {
    try {
      return chrome.i18n.getMessage("@@ui_locale") || "en";
    } catch {
      return "en";
    }
  })();
  const rtl = /^(ur|ar|fa|he)/i.test(uiLocale);

  function normalizeText(value) {
    let text = String(value || "");
    try {
      text = decodeURIComponent(text);
    } catch {}
    return text
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[\u064b-\u065f\u0670]/g, "")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .replace(/https?:\/\//g, " ")
      .replace(/[%\u200b\u200c\u200d]/g, " ")
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function buildMatcher(keywords) {
    if (!keywords || !keywords.enabled) return null;
    const terms = [];
    for (const entry of core.presetTerms(keywords.presets)) terms.push(entry);
    for (const term of keywords.custom) terms.push({ term, preset: "custom" });
    const singles = new Map();
    const phrases = [];
    for (const entry of terms) {
      const normalized = normalizeText(entry.term);
      if (!normalized) continue;
      const parts = normalized.split(" ").filter(Boolean);
      if (parts.length === 1) {
        if (!singles.has(parts[0])) singles.set(parts[0], entry);
      } else {
        phrases.push({ phrase: ` ${normalized} `, ...entry });
      }
    }
    return { singles, phrases, sources: keywords.sources };
  }

  function sourceStrings(el, kind, bgUrl) {
    const sources = [];
    const matcher = state.matcher;
    if (!matcher) return sources;
    if (matcher.sources.alt) {
      for (const attr of ["alt", "title", "aria-label"]) {
        const value = el.getAttribute && el.getAttribute(attr);
        if (value) sources.push(value);
      }
    }
    if (matcher.sources.url) {
      const urls = new Set();
      if (kind === "background") {
        if (bgUrl) urls.add(bgUrl);
      } else {
        for (const attr of ["src", "currentSrc", "data-src", "data-original", "data-lazy-src", "poster"]) {
          const value = attr === "currentSrc" ? el.currentSrc : el.getAttribute(attr);
          if (value) urls.add(value);
        }
        const srcset = el.getAttribute("srcset");
        if (srcset) {
          for (const chunk of srcset.split(",")) urls.add(chunk.trim().split(/\s+/)[0]);
        }
      }
      for (const url of urls) sources.push(url);
    }
    if (matcher.sources.context) {
      const link = el.closest && el.closest("a");
      if (link) {
        const text = (link.innerText || link.getAttribute("aria-label") || "").slice(0, 200);
        if (text) sources.push(text);
      }
      const card = el.closest?.("ytd-rich-item-renderer,ytd-video-renderer,ytd-compact-video-renderer,article,shreddit-post,[data-test-id=pin]");
      if (card) {
        const title = card.querySelector("#video-title,h1,h2,h3,[data-testid=tweetText],[slot=title]");
        if (title) sources.push(title.textContent.slice(0,240));
      }
      const figure = el.closest && el.closest("figure");
      if (figure) {
        const caption = figure.querySelector("figcaption");
        if (caption) {
          const text = (caption.innerText || "").slice(0, 200);
          if (text) sources.push(text);
        }
      }
      const className = typeof el.className === "string" ? el.className : "";
      if (className) sources.push(className.slice(0, 160));
      const id = el.id;
      if (id) sources.push(id);
      const parent = el.parentElement;
      if (parent && parent !== document.documentElement) {
        const parentClass = typeof parent.className === "string" ? parent.className : "";
        if (parentClass) sources.push(parentClass.slice(0, 160));
      }
    }
    return sources;
  }

  function matchElement(el, kind, bgUrl) {
    const matcher = state.matcher;
    if (!matcher) return null;
    for (const source of sourceStrings(el, kind, bgUrl)) {
      const normalized = normalizeText(source);
      if (!normalized) continue;
      const tokens = normalized.split(" ").filter(Boolean);
      for (const token of tokens) {
        const hit = matcher.singles.get(token);
        if (hit) return hit;
      }
      if (matcher.phrases.length) {
        const padded = ` ${normalized} `;
        for (const entry of matcher.phrases) {
          if (padded.includes(entry.phrase)) return entry;
        }
      }
    }
    return null;
  }

  function getSettings() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get("settings", (data) => {
          if (chrome.runtime.lastError) {
            resolve(null);
            return;
          }
          resolve(data && data.settings ? core.normalizeSettings(data.settings) : core.normalizeSettings(undefined));
        });
      } catch {
        state.contextInvalid = true;
        resolve(null);
      }
    });
  }

  function applySettings() {
    if (!state.raw || !document.documentElement) return;
    state.eff = core.resolve(state.raw, hostName);
    state.matcher = buildMatcher(state.eff.keywords);
    const root = document.documentElement;
    root.dataset.npPolicy = state.eff.enabled && (state.eff.hideAll || state.eff.shieldFirst) ? "shield" : "pass";
    updateFocus();
    root.classList.remove("np-prehide");
    if (!state.eff.enabled) {
      cleanupAll();
      removePrehide();
      return;
    }
    if (!state.started) {
      state.started = true;
      attachPageListeners();
      observeRoot(document);

      scanInitial();
    } else {
      resetAllCovers();
      scanInitial();
      scanBackgrounds();
    }
  }

  function removePrehide() {
    document.documentElement.classList.remove("np-prehide");
  }

  function resetAllCovers() {
    for (const el of [...state.covered]) {
      removeCover(el, { keepEntry: false });
    }
    state.covered.clear();
    cachedObserver?.disconnect();
    forgetReveals();
    state.tracked = new WeakMap();
    state.aiQueue = [];
    state.aiQueued = new WeakSet();
    state.aiScheduled = new WeakSet();
    state.aiCache.clear();
    state.aiSent = 0;
    state.aiDown = false;
    state.aiFailStreak = 0;
    state.revealedAll = false;
    hideBadge();
    hideHideButton();
  }

  function cleanupAll() {
    for (const el of [...state.covered]) removeCover(el, { keepEntry: false });
    state.covered.clear();
    cachedObserver?.disconnect();
    forgetReveals();
    state.tracked = new WeakMap();
    state.aiQueue = [];
    state.aiQueued = new WeakSet();
    state.aiScheduled = new WeakSet();
    state.aiSent = 0;
    state.aiDown = false;
    state.aiFailStreak = 0;
    state.revealedAll = false;
    hideBadge();
    hideHideButton();
    removePrehide();
    state.scheduled.clear();
    state.bgPending.clear();
  }

  const revealed = new Map();
  // Corrections expire with this document and never store image URLs on disk.
  const corrections = new Map();
  function forgetReveals() {
    for (const timer of revealed.values()) clearTimeout(timer);
    revealed.clear();
  }
  function restore(el) {
    clearTimeout(revealed.get(el));
    revealed.delete(el);
    const entry = state.tracked.get(el);
    if (!entry?.manual || !el.isConnected || !state.eff.enabled || state.revealedAll) return;
    entry.manual = false;
    if (entry.previous && entry.previous.type !== "checking") applyCover(el,entry,entry.previous,"restore");
    else { resetEntry(el); processElement(el,entry.bgUrl ? {backgroundUrl:entry.bgUrl} : {}); }
  }
  function updateFocus() {
    const root = document.documentElement;
    const site = ["youtube.com","instagram.com","facebook.com","x.com","reddit.com","pinterest.com"].find(x=>hostName===x || hostName.endsWith("."+x));
    root.dataset.npFocus = state.eff.enabled && state.eff.hideFeeds ? site || "" : "";
    root.dataset.npShort = state.eff.enabled && state.eff.hideShorts ? site || "" : "";
  }
  function refreshPolicy() {
    if (!state.raw || !document.documentElement) return;
    const next = core.resolve(state.raw,hostName);
    if (next.profile !== state.eff?.profile || next.reveal !== state.eff?.reveal) applySettings();
  }
  setInterval(refreshPolicy,15000);
  function attachPageListeners() {
    document.addEventListener("load", e=>{
      if (e.target.tagName !== "IMG") return;
      const entry=state.tracked.get(e.target);
      scheduleMedia(e.target);
      if (entry?.state==="covered" && state.tracked.get(e.target)===entry && state.eff.cover.style==="pixelate") pixelate(e.target,entry);
    },true);
    for (const name of ["pause","ended","loadedmetadata","seeked"]) document.addEventListener(name,e=>{
      if (e.target.tagName === "VIDEO" && e.target.paused) {
        resetEntry(e.target); processElement(e.target);
      }
    },true);
    let held;
    const release = () => { if (held) restore(held); held = null; };
    document.addEventListener("pointerdown",event=>{
      if (event.button !== 0 || state.eff.gesture !== "hold") return;
      const el = findCovered(event.composedPath()[0]);
      if (el && revealElement(el)) { held = el; event.preventDefault(); }
    },true);
    for (const event of ["pointerup","pointercancel","blur"]) window.addEventListener(event,release,true);
    document.addEventListener("visibilitychange",()=>{
      refreshPolicy();
      if (document.hidden && state.eff.autoHide) {
        for (const el of revealed.keys()) restore(el);
        if (state.revealedAll) resumeProtection();
      }
    });
    document.addEventListener("scroll",()=>{
      if (!state.eff.autoHide) return;
      for (const el of revealed.keys()) {
        const r = el.getBoundingClientRect();
        if (r.bottom <= 0 || r.top >= innerHeight) restore(el);
      }
    },{capture:true,passive:true});
    // Some touch browsers omit click on replaced images. Intercept only
    // deliberate taps on covers, leaving scrolling and pinch zoom alone.
    let tap, previousTap;
    document.addEventListener("touchstart", event => {
      tap = null;
      if (event.touches.length !== 1 || state.eff?.gesture === "hold") return;
      const el = findCovered(event.composedPath()[0]);
      if (!el) return;
      const {clientX:x, clientY:y, identifier:id} = event.touches[0];
      tap = {el,x,y,id,start:event.timeStamp};
    }, {capture:true,passive:true});
    document.addEventListener("touchmove", event => {
      if (!tap) return;
      const t = event.touches[0];
      if (event.touches.length !== 1 || Math.hypot(t.clientX-tap.x,t.clientY-tap.y)>10) tap=null;
    }, {capture:true,passive:true});
    document.addEventListener("touchcancel", () => {tap=null;previousTap=null},true);
    document.addEventListener("touchend", event => {
      const current = tap;
      tap = null;
      if (!current || event.touches.length || !event.cancelable || event.timeStamp-current.start>500) return;
      const t = event.changedTouches[0];
      if (!t || t.identifier !== current.id || Math.hypot(t.clientX-current.x,t.clientY-current.y)>10) return;
      if (findCovered(event.composedPath()[0]) !== current.el) return;
      event.preventDefault();
      event.stopPropagation();
      if (state.eff.gesture === "double" && (previousTap?.el !== current.el || event.timeStamp-previousTap.time>400)) {
        previousTap={el:current.el,time:event.timeStamp};
        return;
      }
      previousTap=null;
      revealElement(current.el);
    }, {capture:true,passive:false});
    document.addEventListener("click", onDocumentClick, true);
    document.addEventListener("pointerover", onPointerOver, true);
    document.addEventListener("pointerout", onPointerOut, true);
    const syncOverlays = () => {
      hideBadge();
      scheduleHideButton();
    };
    document.addEventListener("scroll", syncOverlays, { passive: true, capture: true });
    document.addEventListener(
      "play",
      (event) => {
        const video = event.target;
        if (video && video.tagName === "VIDEO") revealPlayback(video);
      },
      true
    );
    window.addEventListener("resize", syncOverlays, { passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) pumpAIQueue();
    });
    if (window.requestIdleCallback) {
      state.idleHandle = window.requestIdleCallback(() => scanBackgrounds(), { timeout: 2500 });
    } else {
      setTimeout(scanBackgrounds, 1200);
    }
  }

  function scanInitial() {
    if (!document.documentElement) return;
    discoverShadowRoots(document);
    const images = document.querySelectorAll("img, video");
    scheduleBatch(images);

    document.documentElement.dataset.npReady = "1";
  }

  // Merge parser, load and mutation notifications. Read sizes together before
  // cover writes invalidate layout. Unchecked media stays shielded by content.css.
  // Animation frames can be heavily throttled in occluded tabs. Yield between
  // batches without making the rest of the queue wait for another paint.
  let mediaPending = false;
  function queueMediaBatch() {
    if (mediaPending) return;
    mediaPending = true;
    setTimeout(flushMedia, 0);
  }
  function scheduleMedia(el) {
    if (!state.eff?.enabled || !el.isConnected) return;
    state.scheduled.add(el);
    queueMediaBatch();
  }

  function scheduleBatch(elements) {
    for (const el of elements) scheduleMedia(el);
  }

  function flushMedia() {
    mediaPending = false;
    if (!state.eff?.enabled) return state.scheduled.clear();
    const batch = [];
    for (const el of state.scheduled) {
      state.scheduled.delete(el);
      if (!el.isConnected) continue;
      batch.push([el, mediaSize(el, el.tagName === "IMG" ? "image" : "video")]);
      if (batch.length >= 80) break;
    }
    for (const [el, size] of batch) processElement(el, { size });
    if (state.scheduled.size) queueMediaBatch();
  }

  function scanBackgrounds() {
    if (!state.eff || !state.eff.enabled || !state.eff.filters.backgrounds) return;
    let all = [];
    try {
      all = document.querySelectorAll("body *");
    } catch {
      return;
    }
    const max = all.length;
    let index = 0;
    const step = (deadline) => {
      if (!state.eff || !state.eff.enabled) return;
      const stop = performance.now() + 8;
      while (index < max && performance.now() < stop) {
        if (deadline && deadline.timeRemaining() < 4 && !deadline.didTimeout) break;
        const el = all[index++];
        if (!el || el === uiHost() || el.closest("[data-np-ui]")) continue;
        if (el.tagName === "IMG" || el.tagName === "VIDEO" || el.tagName === "SVG") continue;
        const rect = el.getBoundingClientRect();
        if (rect.width < state.eff.minSize || rect.height < state.eff.minSize) continue;
        let bg = "";
        try {
          bg = getComputedStyle(el).backgroundImage;
        } catch {
          continue;
        }
        if (!bg || bg === "none" || !bg.includes("url(")) continue;
        const url = extractBackgroundUrl(bg);
        if (!url) continue;
        processElement(el, { backgroundUrl: url });
      }
      if (index < max) {
        if (window.requestIdleCallback) window.requestIdleCallback(step, { timeout: 1000 });
        else setTimeout(() => step(null), 0);
      }
    };
    if (window.requestIdleCallback) window.requestIdleCallback(step, { timeout: 1500 });
    else setTimeout(() => step(null), 500);
  }

  function extractBackgroundUrl(backgroundImage) {
    const match = /url\((['"]?)(.*?)\1\)/i.exec(backgroundImage);
    if (!match) return "";
    const url = match[2];
    if (!url || url.startsWith("data:") || url.startsWith("blob:")) return url;
    try {
      return new URL(url, location.href).href;
    } catch {
      return url;
    }
  }

  function observeRoot(root) {
    if (!root) return;
    if (state.scanRoots.has(root)) {
      if (root.host) {
        scheduleBatch(root.querySelectorAll("img, video"));
        discoverShadowRoots(root);
      }
      return;
    }
    state.scanRoots.add(root);
    if (root.host) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = chrome.runtime.getURL("content.css");
      root.appendChild(link);
      scheduleBatch(root.querySelectorAll("img, video"));
    }
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "attributes") {
          const el = mutation.target;
          if (!el || el.nodeType !== 1) continue;
          if (mutation.attributeName === "class") {
            if (!/^(IMG|VIDEO)$/.test(el.tagName)) scheduleBackgroundRecheck(el);
            continue;
          }
          if (mutation.attributeName === "style") {
            if (!isOwnPaint(el)) scheduleBackgroundRecheck(el);
            continue;
          }
          if (el.tagName === "IMG" || el.tagName === "VIDEO" || el.tagName === "PICTURE") {
            resetEntry(el);
            processElement(el, { force: true });
          }
          continue;
        }
        for (const node of mutation.removedNodes) {
          if (node.nodeType !== 1 || node.isConnected) continue;
          for (const el of [node, ...node.querySelectorAll("img,video,[data-np],[data-np-seen]")]) {
            state.scheduled.delete(el);
            cachedObserver?.unobserve(el);
            state.aiScheduled.delete(el);
            state.aiQueued.delete(el);
            revealed.delete(el);
            if (state.covered.has(el)) removeCover(el);
            state.tracked.delete(el);
            el.removeAttribute("data-np-seen");
          }
        }
        for (const node of mutation.addedNodes) {
          if (node.nodeType !== 1 || !node.isConnected) continue;
          const tag = node.tagName;
          if (tag === "IMG" || tag === "VIDEO") {
            scheduleMedia(node);
            continue;
          }
          if (node.shadowRoot && node !== uiHost()) observeRoot(node.shadowRoot);
          const backgrounds = state.eff.enabled && state.eff.filters.backgrounds && !isExtensionUI(node);
          if (backgrounds) scheduleBackgroundRecheck(node);
          if (!node.firstElementChild) continue;
          for (const child of node.querySelectorAll("*")) {
            if (child.tagName === "IMG" || child.tagName === "VIDEO") scheduleMedia(child);
            else if (backgrounds && (child.hasAttribute("style") || child.hasAttribute("class"))) scheduleBackgroundRecheck(child);
            if (child.shadowRoot && child !== uiHost()) observeRoot(child.shadowRoot);
          }
        }
      }
    });
    observer.observe(root === document ? document.documentElement : root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "src", "srcset", "poster", "style", "alt", "title", "aria-label"]
    });
    if (root.host) discoverShadowRoots(root);
  }

  function discoverShadowRoots(root) {
    if (!root || !root.querySelectorAll) return;
    let hosts = [];
    try {
      hosts = root.querySelectorAll("*");
    } catch {
      return;
    }
    let count = 0;
    for (const el of hosts) {
      if (count > 60) break;
      if (el === uiHost()) continue;
      if (el.shadowRoot) {
        count++;
        observeRoot(el.shadowRoot);
      }
    }
  }

  function scheduleBackgroundRecheck(el) {
    if (!state.eff || !state.eff.enabled || !state.eff.filters.backgrounds) return;
    if (!el.isConnected || /^(IMG|VIDEO|SVG|SCRIPT|STYLE|LINK|META)$/.test(el.tagName)) return;
    state.bgPending.add(el);
    if (!state.bgFrame) state.bgFrame = requestAnimationFrame(flushBackgrounds);
  }

  function flushBackgrounds() {
    state.bgFrame = 0;
    const stop = performance.now() + 4;
    for (const el of state.bgPending) {
      state.bgPending.delete(el);
      if (el.isConnected) backgroundRecheck(el);
      if (performance.now() >= stop) break;
    }
    if (state.bgPending.size) state.bgFrame = requestAnimationFrame(flushBackgrounds);
  }

  function backgroundRecheck(el) {
    if (!state.eff || !state.eff.enabled || !state.eff.filters.backgrounds) return;
    if (/^(IMG|VIDEO|SVG)$/.test(el.tagName)) return;
    if (el === uiHost() || el.closest("[data-np-ui]")) return;
    let bg = "";
    try {
      bg = getComputedStyle(el).backgroundImage;
    } catch {
      return;
    }
    if (!bg || bg === "none" || !bg.includes("url(")) {
      if (state.tracked.get(el)?.kind === "background") resetEntry(el);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < state.eff.minSize || rect.height < state.eff.minSize) return;
    const url = extractBackgroundUrl(bg);
    if (url) processElement(el, { backgroundUrl: url });
  }

  function resetEntry(el) {
    const entry = state.tracked.get(el);
    if (!entry) return;
    removeCover(el, { keepEntry: true });
    state.tracked.delete(el);
    state.aiQueued.delete(el);
    entry.key = "";
    entry.state = "clean";
    entry.reason = null;
    entry.manual = false;
    entry.counted = false;
    entry.aiFailed = 0;
  }

  function mediaSize(el, kind) {
    const rect = el.getBoundingClientRect();
    let width = rect.width;
    let height = rect.height;
    if (kind === "image" && el.naturalWidth) {
      width = width || el.naturalWidth;
      height = height || el.naturalHeight;
    }
    return { width, height };
  }

  function isExtensionUI(el) {
    return !!(el && (el === uiHost() || el.closest("[data-np-ui]")));
  }

  function processElement(el, options = {}) {
    if (el && /^(IMG|VIDEO)$/.test(el.tagName) && !el.hasAttribute("data-np-seen")) el.setAttribute("data-np-seen","1");
    if (!state.eff || !state.eff.enabled || state.revealedAll) return;
    if (!el || el.nodeType !== 1) return;
    if (isExtensionUI(el)) return;
    const tag = el.tagName;
    const isImage = tag === "IMG";
    const isVideo = tag === "VIDEO";
    const isBackground = options.backgroundUrl !== undefined;
    if (!isImage && !isVideo && !isBackground) return;
    if (isImage && !state.eff.filters.images) return;
    if (isVideo && !state.eff.filters.videos) return;
    if (isBackground && !state.eff.filters.backgrounds) return;
    if (isImage && el.closest("[contenteditable=''], [contenteditable='true']")) return;
    if (isImage && el.complete && el.naturalWidth <= 1 && el.naturalHeight <= 1) return;
    if (state.eff.profile === "reading" && el.closest("nav,header,[role=navigation]")) return;
    if (isVideo && !el.paused && !el.ended) return;

    const kind = isImage ? "image" : isVideo ? "video" : "background";
    const { width, height } = options.size || mediaSize(el, kind);
    const min = state.eff.minSize;
    if (width < min || height < min) return;

    const bgUrl = isBackground ? options.backgroundUrl : "";
    const frame = isVideo && el.currentTime > 0 && el.readyState >= 2;
    const key = `${kind}|${bgUrl || (isImage ? el.currentSrc || el.src || el.getAttribute("data-src") || "" : el.poster || el.currentSrc || "")}|${Math.round(width)}x${Math.round(height)}`;
    let entry = state.tracked.get(el);
    if (entry && entry.key === key && !options.force) return;
    if (entry && entry.key !== key) {
      resetEntry(el);
      return processElement(el,options);
    }
    if (!entry) {
      entry = {
        key,
        kind,
        state: "clean",
        reason: null,
        manual: false,
        counted: false,
        aiFailed: 0,
        bgUrl: bgUrl || "",
        aiUrl: isImage ? el.currentSrc || el.src || "" : isVideo ? (frame ? "frame:"+el.currentSrc+"#"+el.currentTime : el.poster) : bgUrl || ""
      };
      state.tracked.set(el, entry);
    } else {
      entry.key = key;
      entry.kind = kind;
      entry.bgUrl = bgUrl || "";
      entry.aiUrl = isImage ? el.currentSrc || el.src || "" : isVideo ? (frame ? "frame:"+el.currentSrc+"#"+el.currentTime : el.poster) : bgUrl || "";
    }

    state.counters.scanned += 1;
    state.pendingStats.scanned += 1;
    scheduleStats();

    if (state.revealedAll) return;

    if (!state.eff.safe && state.eff.reveal && !state.eff.hideAll && corrections.has(entry.aiUrl)) {
      if (corrections.get(entry.aiUrl)) applyCover(el,entry,{type:"manual"},"correction");
      return;
    }
    const keywordHit = state.matcher ? matchElement(el, kind, bgUrl) : null;
    if (state.eff.hideAll) {
      applyCover(el, entry, { type: "all" }, "hide-all");
      return;
    }
    if (keywordHit) {
      applyCover(el, entry, { type: "word", term: keywordHit.term, preset: keywordHit.preset }, "keyword");
      return;
    }
    if (entry.manual) return;

    if (width >= state.eff.aiMinSize && height >= state.eff.aiMinSize && needsAI(entry)) {
      if (state.eff.shieldFirst) {
        applyCover(el, entry, { type: "checking" }, "checking");
      }
      scheduleAI(el, entry);
    }
  }

  function needsAI(entry) {
    if (state.aiDown) return false;
    if (entry.kind === "video" && !state.eff.posters) return false;
    if (!state.eff.nsfw.enabled && !state.eff.people.enabled) return false;
    const url = entry.aiUrl;
    if (!url) return false;
    if (/^data:image\/svg|\.svg(\?|$)/i.test(url)) return false;
    if (!/^(https?:|data:image\/|blob:|frame:)/i.test(url)) return false;
    return true;
  }

  function scheduleAI(el, entry) {
    if (!entry.aiUrl) return;
    const cached = state.aiCache.get(entry.aiUrl);
    if (cached) {
      applyAIResult(el, entry, cached);
      return;
    }

    if (state.aiQueued.has(el) || state.aiScheduled.has(el)) return;
    state.aiScheduled.add(el);
    const observer = aiObserver();
    try {
      observer.observe(el);
    } catch {
      enqueueAI(el, entry);
    }
  }

  let cachedObserver = null;
  function aiObserver() {
    if (cachedObserver) return cachedObserver;
    cachedObserver = new IntersectionObserver(
      (entries) => {
        for (const item of entries) {
          if (!item.isIntersecting) continue;
          cachedObserver.unobserve(item.target);
          state.aiScheduled.delete(item.target);
          const entry = state.tracked.get(item.target);
          if (entry) enqueueAI(item.target, entry);
        }
      },
      { rootMargin: "360px 0px", threshold: 0.01 }
    );
    return cachedObserver;
  }

  function enqueueAI(el, entry) {
    if (!state.eff || state.revealedAll || state.aiDown) return;
    if (entry.state === "covered" && entry.reason && entry.reason.type !== "checking") return;
    if (state.aiQueued.has(el)) return;
    state.aiQueued.add(el);
    state.aiQueue.push({ el, entry });
    pumpAIQueue();
  }

  async function pumpAIQueue() {
    if (state.aiRunning || state.revealedAll || state.aiDown) return;
    if (document.hidden) return;
    while (state.aiQueue.length) {
      const item = state.aiQueue.shift();
      const entry = state.tracked.get(item.el);
      if (!entry || !item.el.isConnected || entry !== item.entry) {
        state.aiQueued.delete(item.el);
        continue;
      }
      state.aiRunning = true;
      state.aiQueued.delete(item.el);
      try {
        await analyzeElement(item.el, entry);
      } catch {}
      state.aiRunning = false;
      if (state.revealedAll) break;
    }
  }

  async function analyzeElement(el, entry) {
    if (state.aiDown || !state.eff.enabled) return;
    state.aiSent += 1;
    const cached = state.aiCache.get(entry.aiUrl);
    if (cached) {
      applyAIResult(el, entry, cached);
      return;
    }
    const current = () => state.eff.enabled && !state.revealedAll && el.isConnected && state.tracked.get(el) === entry && !entry.manual;
    const dataUrl = await extractDataUrl(el, entry);
    if (!current()) return;
    const payload = {
      url: dataUrl ? undefined : entry.kind === "video" ? el.poster : entry.aiUrl,
      dataUrl: dataUrl || undefined,
      maximum: state.eff.performance === "maximum",
      wantNsfw: !!state.eff.nsfw.enabled,
      wantPeople: !!state.eff.people.enabled
    };
    if (!payload.url && !payload.dataUrl) return onAIFailure(el,entry);
    let response;
    try {
      response = await (globalThis.browser || chrome).runtime.sendMessage({ type: "nopeek:classify", payload });
    } catch {
      if (current()) onAIFailure(el, entry);
      return;
    }
    if (!current()) return;
    if (!response || !response.ok) {
      onAIFailure(el, entry);
      return;
    }
    state.aiFailStreak = 0;
    state.counters.ai += 1;
    state.pendingStats.ai += 1;
    scheduleStats();
    state.aiCache.set(entry.aiUrl, response);
    if (state.aiCache.size > CACHE_LIMIT) {
      const first = state.aiCache.keys().next().value;
      if (first) state.aiCache.delete(first);
    }
    applyAIResult(el, entry, response);
  }

  async function extractDataUrl(el, entry) {
    if (entry.kind === "video" && el.readyState >= 2 && el.currentTime > 0) {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 320;
        canvas.height = Math.max(1,Math.min(640,Math.round(320*el.videoHeight/el.videoWidth)));
        canvas.getContext("2d").drawImage(el,0,0,canvas.width,canvas.height);
        return canvas.toDataURL("image/jpeg",0.85);
      } catch { return null; }
    }
    if (entry.kind !== "image") return null;
    if (state.eff.performance === "maximum" && /\.(gif|webp|apng)([?#]|$)/i.test(entry.aiUrl) && /^https?:/i.test(entry.aiUrl)) return null;
    if (/\.svg(\?|$)/i.test(entry.aiUrl)) return null;
    try {
      if (!el.complete || !el.naturalWidth) return null;
      if (/^data:image\//i.test(entry.aiUrl) && entry.aiUrl.length < 180000) return entry.aiUrl;
      const scale = Math.min(1, 320 / Math.max(el.naturalWidth, el.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(el.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(el.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) return null;
      context.drawImage(el, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.85);
    } catch {
      return null;
    }
  }

  function applyAIResult(el, entry, result) {
    if (!state.eff?.enabled || state.revealedAll || state.tracked.get(el) !== entry || entry.manual) return;
    if (result.nsfw) {
      const thresholds = state.eff.nsfw.thresholds;
      const categories = state.eff.nsfw.categories;
      const mapping = [
        ["Porn", "porn", thresholds.porn],
        ["Hentai", "hentai", thresholds.hentai],
        ["Sexy", "sexy", thresholds.sexy],
        ["Drawing", "drawing", thresholds.drawing]
      ];
      let best = null;
      for (const [label, category, threshold] of mapping) {
        if (!categories[category]) continue;
        const probability = Number(result.nsfw[label]) || 0;
        if (probability >= threshold && (!best || probability > best.probability)) {
          best = { label, category, probability };
        }
      }
      if (best) {
        state.aiFailStreak = 0;
        applyCover(el, entry, {
          type: "nsfw",
          label: best.category,
          percent: Math.round(best.probability * 100)
        }, "ai");
        return;
      }
    }
    if (result.nsfw && state.eff.skin.enabled) {
      const ratio = Number(result.skin) || 0;
      const sexy = Number(result.nsfw.Sexy) || 0;
      const drawing = Number(result.nsfw.Drawing) || 0;
      const neutral = Number(result.nsfw.Neutral) || 0;
      const softSignal = sexy >= 0.2 || drawing >= 0.28;
      if (ratio >= state.eff.skin.ratio && softSignal && neutral < 0.8) {
        state.aiFailStreak = 0;
        applyCover(el, entry, { type: "skin", percent: Math.round(ratio * 100) }, "ai");
        return;
      }
    }
    if (result.people && state.eff.people.enabled) {
      const score = Number(result.people.score) || 0;
      if (result.people.count > 0 && score >= state.eff.people.threshold) {
        if (entry.manual) return;
        applyCover(el, entry, { type: "people", percent: Math.round(score * 100) }, "ai");
        return;
      }
    }
    if (entry.state === "checking" && !entry.manual) {
      removeCover(el, { keepEntry: true });
      entry.state = "clean";
      entry.reason = null;
    }
  }

  function onAIFailure(el, entry) {
    entry.aiFailed = (entry.aiFailed || 0) + 1;
    if (entry.aiFailed <= 2) {
      setTimeout(() => {
        if (el.isConnected && state.tracked.get(el) === entry && !entry.manual) scheduleAI(el, entry);
      }, entry.aiFailed * 1500);
    } else if (state.eff.strictFailure) {
      applyCover(el,entry,{type:"unavailable"},"fallback");
    } else clearChecking(el,entry);
  }

  function clearChecking(el, entry) {
    if (entry.state !== "checking") return;
    removeCover(el, { keepEntry: true });
    entry.state = "clean";
    entry.reason = null;
  }

  function noteOwnPaint(el) {
    try {
      state.painted.set(el, el.getAttribute("style") || "");
    } catch {}
  }

  function isOwnPaint(el) {
    const written = state.painted.get(el);
    if (written === undefined) return false;
    if (written === (el.getAttribute("style") || "")) return true;
    state.painted.delete(el);
    return false;
  }

  function applyPaint(el, style) {
    const custom = state.eff.cover.custom;
    const size = Math.min(52,Math.round(Math.min(el.clientWidth,el.clientHeight)*0.4)) || 32;
    el.style.setProperty("--np-fill", core.coverFill(style,custom));
    el.style.setProperty("--np-fit",core.coverFit(style,custom,size+"px"));
    el.style.setProperty("--np-repeat",style==="dots" ? "repeat, no-repeat":"no-repeat");
    el.style.removeProperty("--np-render");
    noteOwnPaint(el);
  }

  async function pixelate(el,entry) {
    const paint = source => {
      const canvas = document.createElement("canvas");
      canvas.width = 14;
      canvas.height = Math.max(4, Math.min(30,Math.round(14*el.clientHeight/(el.clientWidth||1))));
      const ctx = canvas.getContext("2d",{alpha:false});
      ctx.drawImage(source,0,0,canvas.width,canvas.height);
      const fill = 'url("'+canvas.toDataURL()+'")';
      if (state.tracked.get(el)!==entry || !state.covered.has(el) || state.eff.cover.style!=="pixelate") return;
      el.style.setProperty("--np-fill",fill);
      el.style.setProperty("--np-fit","100% 100%");
      el.style.setProperty("--np-render","pixelated");
      noteOwnPaint(el);
    };
    if (entry.kind==="image") {
      if (!el.complete) return;
      try { paint(el); return; } catch { /* Image origin prevents canvas reads. */ }
    }
    try {
      const src=entry.aiUrl;
      if (!/^https?:/i.test(src)) return;
      const result=await (globalThis.browser || chrome).runtime.sendMessage({type:"nopeek:pixelate",src});
      if (!result?.url || state.tracked.get(el)!==entry) return;
      const img=new Image();
      img.src=result.url;
      await img.decode();
      paint(img);
    } catch { /* The opaque default remains visible. */ }
  }

  function clearPaint(el) {
    for (const name of ["--np-fill", "--np-fit", "--np-repeat", "--np-render"]) {
      el.style.removeProperty(name);
    }
    noteOwnPaint(el);
  }

  function applyCover(el, entry, reason, source) {
    if (!state.eff) return;
    if (entry.manual) return;
    if (state.revealedAll) return;
    const kind = entry.kind;
    clearCoverClasses(el);
    const checking = reason.type === "checking";
    const blur = state.eff.cover.style === "blur";
    const className = checking ? (kind === "background" ? "np-bg-blur" : "np-check") :
      blur ? (kind === "background" ? "np-bg-blur" : "np-blur") :
      (kind === "background" ? "np-bg-cover" : "np-mask");
    if (!checking && !blur && kind !== "video") applyPaint(el,state.eff.cover.style);
    if (kind === "background") {
      try {
        if (getComputedStyle(el).position === "static") el.classList.add("np-bg-host");
      } catch {}
    }
    el.classList.add(className);
    el.setAttribute("data-np", reason.type);
    el.setAttribute("data-np-kind", kind);
    const wasCovered = entry.state === "covered";
    entry.state = checking ? "checking" : "covered";
    entry.reason = reason;
    entry.source = source;
    state.covered.add(el);
    if (!checking && kind!=="video" && state.eff.cover.style==="pixelate") pixelate(el,entry);
    if (!checking && !wasCovered && !entry.counted) {
      entry.counted = true;
      state.counters.blocked += 1;
      state.pendingStats.blocked += 1;
      scheduleStats();
    }
    if (state.badgeTarget === el) updateBadgeFor(el, entry);
    if (state.hideTarget === el) hideHideButton();
  }

  function removeCover(el, options = {}) {
    clearCoverClasses(el);
    clearPaint(el);
    el.removeAttribute("data-np");
    el.removeAttribute("data-np-kind");
    el.classList.remove("np-bg-host");
    state.covered.delete(el);
    if (state.badgeTarget === el) hideBadge();
    if (state.hideTarget === el) hideHideButton();
    if (!options.keepEntry) state.tracked.delete(el);
  }

  function clearCoverClasses(el) {
    el.classList.remove(
      "np-blur",
      "np-check",
      "np-mask",
      "np-bg-blur",
      "np-bg-cover"
    );
  }

  function revealElement(el, options = {}) {
    refreshPolicy();
    if (!state.eff) return false;
    if (!state.eff.reveal) {
      if (options.notify !== false) showToast(t("toastSafeLocked"));
      return false;
    }
    const entry = state.tracked.get(el);
    if (!entry) return false;
    const reason = entry.reason;
    entry.previous = reason;
    clearTimeout(revealed.get(el));
    if (state.eff.hideOnLeave) {
      el.addEventListener("pointerleave", () => {
        if (revealed.has(el) && state.tracked.get(el) === entry) restore(el);
      }, { once:true });
    }
    revealed.set(el,state.eff.seconds ? setTimeout(()=>restore(el),state.eff.seconds*1000) : null);
    removeCover(el, { keepEntry: true });
    entry.state = "revealed";
    entry.manual = true;
    entry.reason = null;
    hideBadge();
    if (reason && reason.type === "checking") {
      entry.state = "clean";
    }
    if (!state.eff.hideOnLeave) showHideButton(el);
    return true;
  }

  function coverAgain(el) {
    if (!state.eff || state.revealedAll) return false;
    if (!el || el.tagName !== "IMG") return false;
    const entry = state.tracked.get(el);
    if (!entry) return false;
    entry.manual = false;
    applyCover(el, entry, { type: "manual" }, "manual");
    hideHideButton();
    return true;
  }

  function revealPlayback(video) {
    const entry = state.tracked.get(video);
    if (!entry) return;
    removeCover(video, { keepEntry: true });
    entry.state = "revealed";
    entry.manual = true;
    entry.reason = null;
    hideBadge();
  }

  function revealAll() {
    if (state.eff?.safe) return false;
    if (!state.eff) return false;
    if (!state.eff.reveal) {
      showToast(t("toastSafeLocked"));
      return false;
    }
    state.revealedAll = true;
    document.documentElement.dataset.npPolicy = "pass";
    clearTimeout(state.pageTimer);
    if (state.eff.seconds) state.pageTimer = setTimeout(()=>{if(state.revealedAll) resumeProtection()},state.eff.seconds*1000);
    for (const el of [...state.covered]) {
      const entry = state.tracked.get(el);
      removeCover(el, { keepEntry: true });
      if (entry) {
        entry.state = "revealed";
        entry.manual = true;
        entry.reason = null;
      }
    }
    hideBadge();
    hideHideButton();
    showToast(t("toastRevealedAll"));
    return true;
  }

  function resumeProtection() {
    applySettings();
    showToast(t("toastResumed"));
  }

  function hideManually(srcUrl) {
    const elements = document.querySelectorAll("img, video");
    for (const el of elements) {
      const current = el.tagName === "IMG" ? el.currentSrc || el.src : el.currentSrc || el.poster;
      if (!current || !srcUrl || current !== srcUrl) continue;
      const entry = state.tracked.get(el) || {
        key: "",
        kind: el.tagName === "IMG" ? "image" : "video",
        state: "clean",
        reason: null,
        manual: false,
        counted: false,
        aiFailed: 0,
        bgUrl: "",
        aiUrl: current
      };
      state.tracked.set(el, entry);
      entry.manual = false;
      applyCover(el, entry, { type: "manual" }, "manual");
      return true;
    }
    return false;
  }

  function onDocumentClick(event) {
    const target = findCovered(event.composedPath()[0]);
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    if (state.eff.gesture === "hold" || (state.eff.gesture === "double" && event.detail < 2)) return;
    revealElement(target);
  }

  function findCovered(node) {
    let el = node && node.nodeType === 1 ? node : node && node.parentElement;
    let depth = 0;
    while (el && depth < 18) {
      if (state.tracked.has(el) && state.covered.has(el)) return el;
      if (el.classList && (el.classList.contains("np-bg-blur") || el.classList.contains("np-bg-cover"))) return el;
      el = el.parentElement;
      depth++;
    }
    return null;
  }

  function onPointerOver(event) {
    // Changing hover UI during a touch can consume the first tap in WebKit.
    if (event.pointerType === "touch") return;
    const el = findCovered(event.target);
    if (el) {
      showBadge(el);
      return;
    }
    const revealed = findRevealed(event.target);
    if (revealed) showHideButton(revealed);
  }

  function onPointerOut(event) {
    const el = findCovered(event.target);
    if (!el) return;
    const related = event.relatedTarget;
    if (related && el.contains(related)) return;
    hideBadge();
  }

  function findRevealed(node) {
    let el = node && node.nodeType === 1 ? node : node && node.parentElement;
    let depth = 0;
    while (el && depth < 18) {
      if (el.tagName === "IMG" && state.tracked.has(el)) {
        const entry = state.tracked.get(el);
        if (entry && entry.manual && !state.covered.has(el)) return el;
      }
      el = el.parentElement;
      depth++;
    }
    return null;
  }

  function scheduleHideButton() {
    if (!state.hideTarget || state.hideFrame) return;
    state.hideFrame = requestAnimationFrame(positionHideButton);
  }

  function showHideButton(el) {
    if (state.eff.hideOnLeave || !el || el.tagName !== "IMG" || state.revealedAll) return;
    const entry = state.tracked.get(el);
    if (!entry || !entry.manual || state.covered.has(el)) return;
    const ui = ensureUI();
    state.hideTarget = el;
    positionHideButton();
    ui.hidebtn.classList.add("visible");
  }

  function positionHideButton() {
    state.hideFrame = 0;
    const el = state.hideTarget;
    const ui = state.ui;
    if (!el || !ui) return;
    const entry = state.tracked.get(el);
    if (!entry || !entry.manual || state.covered.has(el) || !el.isConnected) {
      hideHideButton();
      return;
    }
    const rect = el.getBoundingClientRect();
    const width = ui.hidebtn.offsetWidth || 74;
    const height = ui.hidebtn.offsetHeight || 26;
    const onScreen =
      rect.bottom > 8 && rect.top < window.innerHeight - 8 &&
      rect.right > 8 && rect.left < window.innerWidth - 8;
    if (!onScreen || rect.width < 40 || rect.height < 40) {
      ui.hidebtn.classList.remove("visible");
      return;
    }
    const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.left + 10));
    const top = Math.max(8, Math.min(window.innerHeight - height - 8, rect.bottom - height - 10));
    ui.hidebtn.style.left = `${Math.round(left)}px`;
    ui.hidebtn.style.top = `${Math.round(top)}px`;
    ui.hidebtn.classList.add("visible");
  }

  function hideHideButton() {
    state.hideTarget = null;
    if (state.hideFrame) {
      cancelAnimationFrame(state.hideFrame);
      state.hideFrame = 0;
    }
    if (state.ui) state.ui.hidebtn.classList.remove("visible");
  }

  function uiHost() {
    return state.ui && state.ui.host;
  }

  function ensureUI() {
    if (state.ui) return state.ui;
    const host = document.createElement("div");
    host.id = "np-ui-root";
    host.setAttribute("data-np-ui", "1");
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      :host { all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none; }
      .badge, .toast {
        position: fixed; pointer-events: none; direction: ${rtl ? "rtl" : "ltr"};
        font-family: "Segoe UI Variable Text", "Segoe UI", "Noto Sans", system-ui, sans-serif;
        background: #292a2d; color: #e8eaed;
        border-radius: 13px; padding: 10px 14px;
        display: flex; align-items: center; gap: 10px;
        max-width: min(340px, calc(100vw - 24px));
        box-sizing: border-box;
        box-shadow: 0 14px 34px -14px rgba(0,0,0,.85);
        opacity: 0; transform: translateY(4px);
        transition: opacity 140ms ease, transform 140ms ease;
        font-size: 12px; line-height: 1.35;
      }
      .badge.visible, .toast.visible { opacity: 1; transform: translateY(0); }
      .badge .mark {
        width: 26px; height: 26px; flex: 0 0 26px; border-radius: 9px;
        background: #1bef85;
        box-shadow: 0 4px 10px -4px rgba(27, 239, 133,.85);
        display: grid; place-items: center;
      }
      .badge .mark svg { width: 19px; height: 19px; display: block; }
      .badge .copy { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
      .badge strong { font-weight: 600; font-size: 12.5px; letter-spacing: .01em; }
      .badge span { color: #bdc1c6; font-size: 11px; }
      .toast {
        left: 50%; bottom: 28px; transform: translate(-50%, 6px);
        border-radius: 999px; padding: 11px 18px; font-size: 12.5px; font-weight: 500;
        background: #35363a; color: #e8eaed;
      }
      .toast.visible { transform: translate(-50%, 0); }
      .hidebtn {
        position: fixed; pointer-events: auto; direction: ${rtl ? "rtl" : "ltr"};
        display: inline-flex; align-items: center; gap: 5px;
        height: 26px; padding: 0 10px; border: 0; border-radius: 999px;
        background-color: #b3283a; color: #fff;
        font-family: "Segoe UI Variable Text", "Segoe UI", "Noto Sans", system-ui, sans-serif;
        font-size: 11px; font-weight: 600; line-height: 1; letter-spacing: .015em;
        box-sizing: border-box; cursor: pointer; appearance: none;
        box-shadow: 0 4px 12px -4px rgba(226,80,95,.7);
        opacity: 0; transform: translateY(4px);
        transition: opacity 140ms ease, transform 140ms ease, filter 140ms ease;
      }
      .hidebtn.visible { opacity: 1; transform: translateY(0); }
      .hidebtn:hover { filter: brightness(1.08); }
      .hidebtn:active { filter: brightness(.92); box-shadow: inset 0 2px 5px rgba(80,0,10,.45); }
      .hidebtn:focus-visible { outline: 2px solid #1bef85; outline-offset: 2px; }
      .hidebtn svg { width: 13px; height: 13px; flex: 0 0 13px; display: block; }
      @media (prefers-reduced-motion: reduce) {
        .badge, .toast, .hidebtn { transition: none; }
      }
    `;
    const badge = document.createElement("div");
    badge.className = "badge";
    badge.innerHTML = `
      <span class="mark">
        ${core.mark}
      </span>
      <span class="copy"><strong></strong><span></span></span>
    `;
    const toast = document.createElement("div");
    toast.className = "toast";
    const hidebtn = document.createElement("button");
    hidebtn.type = "button";
    hidebtn.className = "hidebtn";
    hidebtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19"/>
        <path d="M6.61 6.61A13.5 13.5 0 0 0 2 12s3 8 10 8a9.74 9.74 0 0 0 5.39-1.61"/>
        <path d="m2 2 20 20"/>
        <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/>
      </svg>
      <span></span>
    `;
    const hideLabel = t("badgeHide");
    hidebtn.querySelector("span").textContent = hideLabel;
    hidebtn.setAttribute("aria-label", hideLabel);
    hidebtn.setAttribute("title", hideLabel);
    hidebtn.addEventListener("pointerdown", (event) => event.stopPropagation());
    hidebtn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (state.hideTarget) coverAgain(state.hideTarget);
    });
    shadow.append(style, badge, toast, hidebtn);
    document.documentElement.appendChild(host);
    state.ui = { host, badge, toast, hidebtn };
    return state.ui;
  }

  function reasonTitle(reason) {
    if (!reason) return t("reasonHidden");
    if (reason.type === "unavailable") return "Analysis unavailable";
    if (reason.type === "all") return t("reasonAll");
    if (reason.type === "word") return t("reasonWord", [reason.term]);
    if (reason.type === "nsfw") {
      const key = reason.label === "sexy" ? "labelSexy" : reason.label === "hentai" ? "labelHentai" : reason.label === "drawing" ? "labelDrawing" : "labelPorn";
      return t(key);
    }
    if (reason.type === "people") return t("reasonPeople");
    if (reason.type === "skin") return t("reasonSkin");
    if (reason.type === "checking") return t("reasonChecking");
    if (reason.type === "manual") return t("reasonManual");
    return t("reasonHidden");
  }

  function reasonAction(reason, entry) {
    if (!state.eff) return "";
    if (!state.eff.reveal) return t("badgeLocked");
    if (reason && reason.type === "checking") return t("badgeChecking");
    if (entry && entry.manual) return "";
    if (state.eff.gesture === "hold") return "Hold to reveal";
    if (state.eff.gesture === "double") return "Double-click to reveal";
    return state.eff.seconds ? "Reveal for "+state.eff.seconds+"s" : t("badgeReveal");
  }

  function updateBadgeFor(el, entry) {
    if (!state.ui) return;
    const title = state.ui.badge.querySelector("strong");
    const sub = state.ui.badge.querySelector(".copy span");
    const percent = entry.reason && entry.reason.percent ? ` · ${entry.reason.percent}%` : "";
    title.textContent = `${reasonTitle(entry.reason)}${percent}`;
    sub.textContent = reasonAction(entry.reason, entry);
  }

  function showBadge(el) {
    const entry = state.tracked.get(el);
    if (!entry || (entry.state !== "covered" && entry.state !== "checking")) return;
    const ui = ensureUI();
    state.badgeTarget = el;
    updateBadgeFor(el, entry);
    const rect = el.getBoundingClientRect();
    const width = Math.min(320, Math.max(180, rect.width - 8));
    let left = rect.left + rect.width / 2;
    left = Math.max(width / 2 + 12, Math.min(window.innerWidth - width / 2 - 12, left));
    let top = rect.top - 8;
    const badgeHeight = 52;
    if (top - badgeHeight < 8) top = rect.top + badgeHeight + 8;
    ui.badge.style.left = `${left}px`;
    ui.badge.style.top = `${top}px`;
    ui.badge.style.transform = "translate(-50%, -100%)";
    ui.badge.classList.add("visible");
  }

  function hideBadge() {
    state.badgeTarget = null;
    if (state.ui) state.ui.badge.classList.remove("visible");
  }

  function showToast(message) {
    if (!message) return;
    const ui = ensureUI();
    ui.toast.textContent = message;
    ui.toast.classList.add("visible");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => ui.toast.classList.remove("visible"), 3200);
  }

  function scheduleStats() {
    if (state.statsTimer) return;
    state.statsTimer = setTimeout(flushStats, 1200);
  }

  function flushStats() {
    state.statsTimer = null;
    if (state.contextInvalid) return;
    const delta = state.pendingStats;
    if (!delta.scanned && !delta.blocked && !delta.ai) return;
    state.pendingStats = { scanned: 0, blocked: 0, ai: 0 };
    try {
      chrome.runtime.sendMessage(
        { type: "nopeek:stats", scanned: delta.scanned, blocked: delta.blocked, ai: delta.ai },
        () => void chrome.runtime.lastError
      );
    } catch {
      state.contextInvalid = true;
    }
  }


  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message !== "object") return;
    if (message.type === "nopeek:get-page-stats") {
      sendResponse({
        host: hostName,
        enabled: !!(state.eff && state.eff.enabled),
        safe: !!(state.eff && state.eff.safe),
        level: state.eff ? state.eff.level : "suggestive",
        cover: state.eff ? state.eff.cover.style : core.DEFAULT_COVER,
        revealedAll: state.revealedAll,
        aiDown: state.aiDown,
        stats: state.counters
      });
      return false;
    }
    if (message.type === "nopeek:reveal-all") {
      sendResponse({ ok: revealAll() });
      return false;
    }
    if (message.type === "nopeek:resume") {
      resumeProtection();
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === "nopeek:rescan") {
      corrections.clear();
      applySettings();
      sendResponse({ ok: true });
      return false;
    }
    if (message.type === "nopeek:context") {
      if (message.action === "correct" || message.action === "block") {
        if (!message.srcUrl || !state.eff?.enabled || state.eff.safe || !state.eff.reveal || state.eff.hideAll) {
          showToast("Corrections are unavailable at this protection level");
          sendResponse({ok:false});
          return false;
        }
        corrections.set(message.srcUrl,message.action === "block");
        if (corrections.size > 100) corrections.delete(corrections.keys().next().value);
        for (const el of document.querySelectorAll("img")) {
          if ((el.currentSrc || el.src) !== message.srcUrl) continue;
          resetEntry(el);
          processElement(el);
        }
        showToast("Correction saved until you reload this page");
        sendResponse({ok:true});
      } else if (message.action === "hide") {
        sendResponse({ ok: hideManually(message.srcUrl || "") });
      } else {
        const target = [...document.querySelectorAll("img, video")].find((el) => {
          const current = el.tagName === "IMG" ? el.currentSrc || el.src : el.currentSrc || el.poster;
          return current && current === message.srcUrl;
        });
        sendResponse({ ok: target ? revealElement(target) : false });
      }
      return false;
    }
    if (message.type === "nopeek:ping") {
      sendResponse({ ok: true, host: hostName });
      return false;
    }
    return false;
  });

  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes.settings) return;
      const next = core.normalizeSettings(changes.settings.newValue);
      state.raw = next;
      applySettings();
    });
  } catch {}

  window.addEventListener("pagehide", flushStats, { capture: true });

  getSettings().then((settings) => {
    if (!settings) return;
    state.raw = settings;
    if (!document.documentElement) {
      const ready = new MutationObserver(() => {
        if (!document.documentElement) return;
        ready.disconnect();
        applySettings();
      });
      ready.observe(document, { childList: true });
    } else {
      applySettings();
    }
  });
})();
