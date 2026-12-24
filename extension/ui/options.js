(() => {
  "use strict";

  const UI = window.NoPeekUI;
  const core = UI.core;
  const { $, $$, msg, coverName } = UI;

  const PRESETS = [
    ["adult", "popPresetAdult"],
    ["intimate", "popPresetIntimate"],
    ["suggestive", "popPresetSuggestive"],
    ["gore", "popPresetGore"],
    ["violence", "popPresetViolence"],
    ["drugs", "popPresetDrugs"],
    ["gambling", "popPresetGambling"],
    ["weapons", "popPresetWeapons"],
    ["scary", "popPresetScary"]
  ];

  const LEVEL_ORDER = ["off", "explicit", "suggestive", "everything"];


  const SECTIONS = {
    tools:{title:"optTools",lede:"optToolsLede"},
    activity:{title:"optActivity",lede:"optActivityLede"},
    general: { title: "optGeneral", lede: "optGeneralLede" },
    cover: { title: "optCover", lede: "optCoverLede" },
    ai: { title: "optAI", lede: "optAILede" },
    words: { title: "optWords", lede: "optWordsLede" },
    sites: { title: "optSites", lede: "optSitesLede" },
    safe: { title: "optSafe", lede: "optSafeLede" },
    privacy: {title:"optPrivacy",lede:"optPrivacyLede"},
    about: { title: "optAbout", lede: "optAboutLede" }
  };

  const state = {
    settings: null,
    safeUnlocked: false,
    section: "general",
    tab: null,
    host: "",
    statusTimer: null,
    writing: false,
    saveTimer: null,
    testBusy: false
  };

  function brandMarks() {
    $("#sideBrand").innerHTML = `${UI.brandMark("small")}<span class="brand-copy"><span class="brand-name">NoPeek</span><span class="brand-sub">${msg("popBrandSub")}</span></span>`;
    $("#sideProofMark").innerHTML = npIcons["lock-keyhole"];
    $("#proofMark").innerHTML = npIcons["shield-check"];
    $("#aiProofMark").innerHTML = npIcons.scan;

    $("#aboutMark").innerHTML = UI.brandMark();
    $("#welcomeMark").innerHTML = UI.brandMark();
  }

  function setDisabled(el, disabled) {
    if (el) el.disabled = !!disabled;
  }

  /* Paint the filled portion of a slider so the track matches the thumb. */
  function paintRange(input) {
    if (!input) return;
    const min = Number(input.min) || 0;
    const max = Number(input.max) || 100;
    const value = Number(input.value) || 0;
    const span = max - min;
    const pct = span > 0 ? ((value - min) / span) * 100 : 0;
    input.style.setProperty("--p", `${Math.min(100, Math.max(0, pct))}%`);
  }

  function flashSaved() {
    const el = $("#saveState");
    el.classList.add("visible");
    clearTimeout(state.saveTimer);
    state.saveTimer = setTimeout(() => el.classList.remove("visible"), 1400);
  }

  async function commit(mutator) {
    if (!state.settings || state.settings.safe.enabled) return;
    state.writing = true;
    mutator(state.settings);
    state.settings.level = core.deriveLevel(state.settings);
    state.settings = await UI.writeSettings(state.settings);
    state.writing = false;
    render();
    flashSaved();
  }

  function navigate(name) {
    if (!Object.hasOwn(SECTIONS,name)) name = "general";
    state.section = name;
    document.body.dataset.section = name;
    for (const link of $$(".side-link")) {
      const active = link.dataset.target === name;
      link.classList.toggle("active", active);
      link.setAttribute("aria-current", active ? "page" : "false");
    }
    for (const section of $$(".section")) {
      section.classList.toggle("active", section.id === `section-${name}`);
    }
    $("#sectionTitle").textContent = msg(SECTIONS[name].title);
    $("#sectionLede").textContent = msg(SECTIONS[name].lede);
    document.title = $("#sectionTitle").textContent + " · NoPeek";
    document.body.classList.remove("nav-visible");
    $("#navOpen").setAttribute("aria-expanded","false");
    $("#lockBanner").hidden = !(state.settings && state.settings.safe.enabled) || name === "safe";
    try {
      if (location.hash !== "#"+name) history.pushState(null, "", "#"+name);
    } catch {}
    window.scrollTo({ top: 0, behavior: "auto" });
    if (name === "activity") window.npTools.stats();
    if (name === "ai") refreshModelStatus();
  }

  async function pickLevel(level) {
    if (state.settings.safe.enabled) return;
    state.writing = true;
    state.settings = await UI.writeSettings(core.applyLevel(state.settings, level));
    state.writing = false;
    render();
    flashSaved();
  }

  function renderLevels() {
    const root = $("#levelGrid");
    if (root.childElementCount !== LEVEL_ORDER.length) {
      root.innerHTML = LEVEL_ORDER.map((level) => {
        const plan = core.LEVELS[level];
        return UI.levelButton(level, msg(plan.label), msg(`${plan.label}Hint`));
      }).join("");
      for (const button of $$("button", root)) {
        button.insertAdjacentHTML("beforeend", '<span class="level-check" aria-hidden="true">'+npIcons.check+'</span>');
        button.addEventListener("click", () => pickLevel(button.dataset.level));
      }
    }
    for (const button of $$("button", root)) {
      const on = button.dataset.level === state.settings.level;
      button.classList.toggle("active", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    }
    const plan = core.LEVELS[state.settings.level];
    $("#levelHelp").textContent = plan ? msg(`${plan.label}Body`) : "";
  }

  function renderGeneral() {
    const settings = state.settings;
    const safe = settings.safe.enabled;
    UI.setSwitch($("#master"), safe ? true : settings.enabled);
    UI.setSwitch($("#reveal"), safe ? false : settings.reveal);
    UI.setSwitch($("#shieldFirst"), safe ? true : settings.shieldFirst);
    UI.setSwitch($("#hideAll"), settings.hideAll);
    renderLevels();

    const filters = settings.filters;
    if (safe) {
      UI.setSwitch($("#fImages"), true);
      UI.setSwitch($("#fBackgrounds"), true);
      UI.setSwitch($("#fVideos"), true);
      UI.setSwitch($("#fSmall"), true);
    } else {
      UI.setSwitch($("#fImages"), filters.images);
      UI.setSwitch($("#fBackgrounds"), filters.backgrounds);
      UI.setSwitch($("#fVideos"), filters.videos);
      UI.setSwitch($("#fSmall"), filters.small);
    }

    setDisabled($("#master"), false);
    setDisabled($("#reveal"), false);
    setDisabled($("#shieldFirst"), false);
    setDisabled($("#hideAll"), false);
    for (const input of [$("#fImages"), $("#fBackgrounds"), $("#fVideos"), $("#fSmall")]) setDisabled(input, false);
  }

  function previewStyle(style) {
    const { custom } = state.settings.cover;
    if (style === "custom" && !custom) style = state.settings.cover.style;
    UI.paintCoverPreview($("#coverSampleWide"), style, custom, coverName(style));
  }

  function renderCover() {
    const settings = state.settings;
    const root = $("#coverGrid");
    if (root.childElementCount !== core.COVER_STYLES.length) {
      root.innerHTML = core.COVER_STYLES.map((style) => UI.coverSwatch(style, coverName(style))).join("");
      for (const button of $$("button", root)) {
        const preview = () => previewStyle(button.dataset.style);
        const restore = () => previewStyle(state.settings.cover.style);
        button.addEventListener("mouseenter", preview);
        button.addEventListener("focus", preview);
        button.addEventListener("mouseleave", restore);
        button.addEventListener("blur", restore);
        button.addEventListener("click", () => {
          const style = button.dataset.style;
          if (style === "custom" && !state.settings.cover.custom) {
            $("#coverFile").click();
            return;
          }
          commit((next) => {
            next.cover.style = style;
          });
        });
      }
    }
    const custom = settings.cover.custom;
    for (const button of $$("button", root)) {
      const swatch = $(".cover-swatch", button);
      if (button.dataset.style !== "custom") UI.paintSurface(swatch,button.dataset.style,custom,true);
      if (button.dataset.style === "custom") {
        swatch.classList.toggle("has-custom", !!custom);
        swatch.style.backgroundImage = custom ? `url("${custom}")` : "";
      }
      const on = button.dataset.style === settings.cover.style;
      button.classList.toggle("active", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    }

    previewStyle(settings.cover.style);

    const preview = $("#coverPreview");
    if (custom) {
      preview.src = custom;
      preview.hidden = false;
    } else {
      preview.removeAttribute("src");
      preview.hidden = true;
    }
    $("#coverCustomState").textContent = custom ? msg("coverCustomLoaded") : msg("coverCustomEmpty");
    setDisabled($("#coverUse"), !custom || settings.safe.enabled);
    setDisabled($("#coverRemove"), !custom || settings.safe.enabled);
  }

  function sensitivityHint() {
    const key =
      state.settings.nsfw.sensitivity === "strict"
        ? "aiStrictHint"
        : state.settings.nsfw.sensitivity === "relaxed"
          ? "aiRelaxedHint"
          : "aiBalancedHint";
    $("#sensitivityHint").textContent = msg(key);
  }

  function renderAI() {
    const settings = state.settings;
    const safe = settings.safe.enabled;
    UI.setSwitch($("#nsfw"), settings.nsfw.enabled);
    UI.setSwitch($("#people"), safe ? false : settings.people.enabled);
    UI.setSwitch($("#skin"), safe ? true : settings.skin.enabled);
    UI.setSegmented($('[data-seg="nsfwSensitivity"]'), settings.nsfw.sensitivity);
    sensitivityHint();

    const nsfwOff = !settings.nsfw.enabled || safe;
    for (const button of $$('[data-seg="nsfwSensitivity"] button')) setDisabled(button, nsfwOff);
    for (const chip of $$("#catGrid .chip")) {
      const on = !!settings.nsfw.categories[chip.dataset.cat];
      chip.classList.toggle("active", on);
      chip.setAttribute("aria-pressed", on ? "true" : "false");
      setDisabled(chip, nsfwOff);
    }

    const skinRatio = safe ? Math.min(settings.skin.ratio, 0.38) : settings.skin.ratio;
    $("#skinRange").value = skinRatio;
    $("#skinValue").textContent = `${Math.round(skinRatio * 100)}%`;
    paintRange($("#skinRange"));
    setDisabled($("#skin"), safe);
    setDisabled($("#skinRange"), nsfwOff || !settings.skin.enabled);

    const peopleOff = !settings.people.enabled || safe;
    $("#peopleRange").value = safe ? 0.35 : settings.people.sensitivity;
    $("#peopleValue").textContent = `${Math.round((safe ? 0.35 : settings.people.sensitivity) * 100)}%`;
    paintRange($("#peopleRange"));
    setDisabled($("#peopleRange"), peopleOff);
    setDisabled($("#warmup"), false);
    setDisabled($("#testPick"), state.testBusy);
    setDisabled($("#testFile"), state.testBusy);
  }

  function renderWords() {
    const settings = state.settings;
    const keywordsOn = settings.keywords.enabled;
    UI.setSwitch($("#keywords"), keywordsOn);

    const grid = $("#presetGrid");
    if (!grid.childElementCount) {
      for (const [key,label] of PRESETS) {
        const button = document.createElement("button");
        button.dataset.preset = key;
        button.innerHTML = '<span></span><small></small><i aria-hidden="true">'+npIcons.check+'</i>';
        button.querySelector("span").textContent = msg(label);
        button.querySelector("small").textContent = core.PRESETS[key].length + " terms";
        grid.append(button);
      }
    }
    const active = new Set(settings.keywords.presets);
    for (const button of grid.children) {
      button.setAttribute("aria-pressed",String(active.has(button.dataset.preset)));
      button.disabled = !keywordsOn;
    }
    $("#wfCount").textContent = settings.keywords.custom.length + " / 200";
    $("#wfActive").textContent = active.size + " of " + PRESETS.length + " selected";
    $("#wfStatus").textContent = settings.safe.enabled ? "Locked by Safe Mode" :
      !keywordsOn ? "Off · Your lists are saved" : !settings.enabled ? "Protection is off" :
      !active.size && !settings.keywords.custom.length ? "Add words or choose a list" : "On";
    $("#wfWarning").hidden = !keywordsOn || Object.values(settings.keywords.sources).some(Boolean);
    updateTester();

    const list = $("#customWords");
    list.innerHTML = "";
    const custom = settings.keywords.custom;
    if (!custom.length) {
      const empty = document.createElement("div");
      empty.className = "wf-empty";
      empty.textContent = msg("wordsCustomEmpty");
      list.appendChild(empty);
    } else {
      for (const word of custom) {
        const item = document.createElement("div");
        item.className = "wf-word";
        const text = document.createElement("span");
        text.textContent = word;
        const remove = document.createElement("button");
        remove.type = "button";
        remove.setAttribute("aria-label", msg("commonRemove")+" "+word);
        remove.innerHTML = UI.icon("x", 13);
        remove.disabled = !keywordsOn;
        remove.addEventListener("click", () => {
          commit((next) => {
            next.keywords.custom = next.keywords.custom.filter((item) => item !== word);
          });
        });
        item.append(text, remove);
        list.appendChild(item);
      }
    }

    setDisabled($("#customInput"), !keywordsOn);
    setDisabled($("#addWord"), !keywordsOn);
    setDisabled($("#srcAlt"), !keywordsOn);
    setDisabled($("#srcUrl"), !keywordsOn);
    setDisabled($("#srcContext"), !keywordsOn);
    UI.setSwitch($("#srcAlt"), settings.keywords.sources.alt);
    UI.setSwitch($("#srcUrl"), settings.keywords.sources.url);
    UI.setSwitch($("#srcContext"), settings.keywords.sources.context);
    setDisabled($("#testerInput"), false);
  }

  function renderSafe() {
    const settings = state.settings;
    const safe = settings.safe.enabled;
    const unlocked = state.safeUnlocked;
    $("#safeHero").classList.toggle("enabled", safe);
    $("#safeMark").innerHTML = npIcons[safe ? "lock-keyhole" : "shield"];
    $("#safeStateTitle").textContent = safe
      ? unlocked
        ? msg("safeOnUnlocked")
        : msg("safeOnLocked")
      : msg("safeOffTitle");
    $("#safeStateText").textContent = safe
      ? unlocked
        ? msg("safeOnUnlockedText")
        : msg("safeOnLockedText")
      : msg("safeOffText");

    $("#safeSetup").hidden = safe;
    $("#safeLocked").hidden = !safe || unlocked;
    $("#safeManage").hidden = !safe || !unlocked;
    for (const field of document.querySelectorAll(".pin-form[hidden] input")) field.value="";
    for (const alert of document.querySelectorAll(".pin-form[hidden] [role=alert]")) alert.textContent="";
  }

  function renderSites() {
    const settings = state.settings;
    const host = state.host;
    $("#currentSiteHost").textContent = host || msg("sitesNoSite");
    $("#currentSiteAvatar").textContent = UI.siteInitial(host);
    const paused = !!(host && settings.sites[host] && settings.sites[host].enabled === false);
    const stateEl = $("#currentSiteState");
    stateEl.textContent = host ? (paused ? msg("sitesPausedBadge") : msg("siteActive")) : msg("sitesNoSiteHint");
    stateEl.classList.toggle("paused", paused);
    const toggle = $("#currentToggle");
    toggle.textContent = paused ? msg("sitesResume") : msg("sitesPause");
    setDisabled(toggle, !host || settings.safe.enabled);
    setDisabled($("#siteInput"), false);
    setDisabled($("#addSite"), false);

    const list = $("#pausedList");
    list.innerHTML = "";
    const pausedHosts = Object.entries(settings.sites)
      .filter(([, rule]) => rule && rule.enabled === false)
      .map(([name]) => name)
      .sort();
    if (!pausedHosts.length) {
      const empty = document.createElement("div");
      empty.className = "empty";
      empty.textContent = msg("sitesEmpty");
      list.appendChild(empty);
      return;
    }
    for (const name of pausedHosts) {
      const row = document.createElement("div");
      row.className = "site-row";
      const avatar = document.createElement("span");
      avatar.className = "site-avatar";
      avatar.textContent = UI.siteInitial(name);
      const copy = document.createElement("span");
      copy.className = "site-copy";
      const title = document.createElement("strong");
      title.textContent = name;
      const badge = document.createElement("small");
      badge.className = "paused";
      badge.textContent = msg("sitesPausedBadge");
      copy.append(title, badge);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn soft";
      button.textContent = msg("sitesResume");
      button.addEventListener("click", () => {
        commit((next) => {
          delete next.sites[name];
        });
      });
      row.append(avatar, copy, button);
      list.appendChild(row);
    }
  }

  const SECTION_SCOPES = [
    "#section-tools",
    "#section-general",
    "#section-cover",
    "#section-ai",
    "#section-words",
    "#section-sites",
    ".reset-card"
  ];

  function resetControls() {
    for (const scope of SECTION_SCOPES) {
      for (const el of $$(`${scope} input, ${scope} button, ${scope} select, ${scope} textarea`)) {
        el.disabled = false;
      }
    }
  }

  function applyLock() {
    if (!state.settings.safe.enabled) return;
    for (const scope of SECTION_SCOPES) {
      for (const el of $$(`${scope} input, ${scope} button, ${scope} select, ${scope} textarea`)) {
        el.disabled = true;
      }
    }
  }

  function render() {
    resetControls();
    window.npTools.render();
    renderGeneral();
    renderCover();
    renderAI();
    renderWords();
    renderSafe();
    renderSites();
    applyLock();
    $("#lockBanner").hidden = !state.settings.safe.enabled || state.section === "safe";
    updateOverview();
  }

  function renderModelStatus(status) {
    const aiEnabled = state.settings.nsfw.enabled || state.settings.people.enabled;
    const el = $("#modelStatus");
    const dot = el.querySelector(".dot");
    const label = el.querySelector("span:last-child");
    dot.classList.remove("on", "warn", "off");
    if (!aiEnabled) {
      label.textContent = msg("aiStatusOff");
    } else if (status && status.ready) {
      label.textContent = status.backend ? `${msg("aiStatusReady")} · ${status.backend.toUpperCase()}` : msg("aiStatusReady");
      dot.classList.add("on");
    } else if (status && (status.status === "loading" || status.status === "warmup")) {
      label.textContent = msg("aiStatusLoading");
      dot.classList.add("warn");
    } else {
      label.textContent = msg("aiStatusIdle");
    }
  }

  async function refreshModelStatus() {
    const status = await UI.send({ type: "nopeek:get-ai-status" });
    if (state.settings) renderModelStatus(status);
  }

  async function loadActiveSite() {
    try {
      const tabs = await new Promise((resolve) => {
        chrome.tabs.query({}, (items) => {
          void chrome.runtime.lastError;
          resolve(items || []);
        });
      });
      const web = tabs
        .filter((tab) => /^https?:/i.test(tab.url || ""))
        .sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
      state.tab = web[0] || null;
      state.host = core.siteHost((state.tab && state.tab.url) || "");
    } catch {
      state.host = "";
    }
  }

  function normalizeWord(value) {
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
      .replace(/[^\p{L}\p{N}]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function activeTerms() {
    const terms = core.presetTerms(state.settings.keywords.presets).map((item) => item.term);
    return [...terms, ...state.settings.keywords.custom];
  }

  function testWords(text) {
    const normalized = normalizeWord(text);
    if (!normalized) return [];
    const hits = [];
    const tokens = new Set(normalized.split(" ").filter(Boolean));
    for (const term of activeTerms()) {
      const normalizedTerm = normalizeWord(term);
      if (!normalizedTerm) continue;
      const parts = normalizedTerm.split(" ").filter(Boolean);
      const hit = parts.length === 1 ? tokens.has(parts[0]) : ` ${normalized} `.includes(` ${normalizedTerm} `);
      if (hit && !hits.includes(term)) hits.push(term);
    }
    return hits;
  }

  function updateTester() {
    const value = $("#testerInput").value;
    const out = $("#testerOut");
    out.classList.remove("hit");
    if (!value.trim()) {
      out.textContent = msg("wordsTesterEmpty");
      return;
    }
    const hits = testWords(value);
    if (hits.length) {
      out.classList.add("hit");
      out.textContent = msg("wordsTesterHit", hits.slice(0, 8).join(", "));
    } else {
      out.textContent = msg("wordsTesterClean");
    }
  }

  function meterRow(name, probability, flagged) {
    const row = document.createElement("div");
    row.className = "meter";
    const label = document.createElement("span");
    label.className = "meter-name";
    label.textContent = name;
    const bar = document.createElement("div");
    bar.className = "meter-bar";
    const fill = document.createElement("i");
    fill.style.width = `${Math.max(1, Math.round(probability * 100))}%`;
    if (flagged) fill.classList.add("hot");
    bar.appendChild(fill);
    const value = document.createElement("b");
    value.textContent = `${Math.round(probability * 100)}%`;
    if (flagged) row.classList.add("flagged");
    row.append(label, bar, value);
    return row;
  }

  function renderTestResult(result) {
    if (!result || !result.ok) {
      $("#testResult").hidden = true;
      $("#testHint").textContent = msg("aiTestFailed");
      return;
    }
    const settings = core.resolve(state.settings,state.host);
    const safe = settings.safe;
    const sensitivity = settings.nsfw.thresholds;
    const categories = settings.nsfw.categories;
    const entries = [
      ["Porn", "aiCatPorn", "porn"],
      ["Sexy", "aiCatSexy", "sexy"],
      ["Hentai", "aiCatHentai", "hentai"],
      ["Drawing", "aiCatDrawing", "drawing"],
      ["Neutral", "aiCatNeutral", null]
    ];
    const grid = $("#testGrid");
    grid.innerHTML = "";
    let flagged = null;
    for (const [label, key, category] of entries) {
      const probability = Number(result.nsfw && result.nsfw[label]) || 0;
      const on = settings.nsfw.enabled && category && categories[category] && probability >= sensitivity[category];
      if (on && (!flagged || probability > flagged.probability)) {
        flagged = { key, probability, label };
      }
      grid.appendChild(meterRow(msg(key), probability, on));
    }

    const skinOn =
      settings.skin.enabled &&
      settings.nsfw.enabled &&
      Number(result.skin) >= settings.skin.ratio &&
      (result.nsfw?.Sexy >= 0.2 || result.nsfw?.Drawing >= 0.28) && result.nsfw?.Neutral < 0.8;
    if (skinOn && !flagged) flagged = {key:"aiSkinRatio", probability:result.skin};
    grid.appendChild(meterRow(msg("aiSkinRatio"), Number(result.skin) || 0, skinOn));

    if (settings.people.enabled && result.people) {
      const score = Number(result.people.score) || 0;
      grid.appendChild(
        meterRow(`${msg("aiPeopleTitle")} · ${result.people.count}`, score, result.people.count > 0 && score >= settings.people.threshold)
      );
      if (result.people.count > 0 && score >= settings.people.threshold && !flagged) {
        flagged = { key: "aiPeopleTitle", probability: score };
      }
    }

    const verdict = $("#testVerdict");
    verdict.classList.toggle("flagged", !!flagged);
    verdict.textContent = flagged
      ? msg("aiTestFlagged", [msg(flagged.key), `${Math.round(flagged.probability * 100)}%`])
      : msg("aiTestClean");
    $("#testResult").hidden = false;
    $("#testHint").textContent = msg("aiTestHint2");
  }

  async function prepareImage(file) {
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, 640 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d");
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL("image/jpeg", 0.84);
    } finally {
      bitmap.close();
    }
  }

  async function runTest(file) {
    if (!file || state.testBusy) return;
    if (!/^image\//i.test(file.type)) {
      $("#testHint").textContent = msg("aiTestNotImage");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      $("#testHint").textContent = msg("aiTestTooLarge");
      return;
    }
    state.testBusy = true;
    setDisabled($("#testPick"), true);
    $("#testResult").hidden = true;
    $("#testHint").textContent = msg("aiTestAnalyzing");
    let dataUrl = "";
    try {
      dataUrl = await prepareImage(file);
      $("#testPreview").src = dataUrl;
      $("#testPreview").hidden = false;
      $("#testPrompt").textContent = msg("aiTestPreviewTitle");
      const response = await UI.send({
        type: "nopeek:classify",
        payload: {
          dataUrl,
          maximum: state.settings.performance === "maximum",
          wantNsfw: true,
          wantPeople: !!state.settings.people.enabled
        }
      });
      renderTestResult(response);
    } catch (error) {
      $("#testHint").textContent = msg("aiTestFailed");
    } finally {
      state.testBusy = false;
      setDisabled($("#testPick"), false);
    }
  }

  async function verifyPin(pin) {
    const {pinFailures = {count:0,until:0}} = await (globalThis.browser || chrome).storage.local.get("pinFailures");
    if (Date.now() < pinFailures.until) { UI.toast("Please wait before trying again"); return false; }
    const salt = state.settings.safe.salt;
    if (!salt || !state.settings.safe.pin) return false;
    const hash = await core.hashPin(pin, salt, state.settings.safe.iterations);
    const ok = hash === state.settings.safe.pin;
    const count = ok ? 0 : pinFailures.count + 1;
    await (globalThis.browser || chrome).storage.local.set({pinFailures:{count:count%5,until: count>=5 ? Date.now()+30000 : 0}});
    return ok;
  }

  function bindGeneral() {
    UI.bindSwitch($("#master"), (checked) => commit((settings) => (settings.enabled = checked)));
    UI.bindSwitch($("#reveal"), (checked) => commit((settings) => (settings.reveal = checked)));
    UI.bindSwitch($("#shieldFirst"), (checked) => commit((settings) => (settings.shieldFirst = checked)));
    UI.bindSwitch($("#hideAll"), (checked) => commit((settings) => (settings.hideAll = checked)));
    for (const [id, key] of [
      ["#fImages", "images"],
      ["#fBackgrounds", "backgrounds"],
      ["#fVideos", "videos"],
      ["#fSmall", "small"]
    ]) {
      UI.bindSwitch($(id), (checked) => commit((settings) => (settings.filters[key] = checked)));
    }
  }

  function bindAI() {
    UI.bindSwitch($("#nsfw"), (checked) => commit((settings) => (settings.nsfw.enabled = checked)));
    UI.bindSwitch($("#people"), (checked) => commit((settings) => (settings.people.enabled = checked)));
    UI.bindSwitch($("#skin"), (checked) => commit((settings) => (settings.skin.enabled = checked)));
    UI.bindSegmented($('[data-seg="nsfwSensitivity"]'), (value) =>
      commit((settings) => {
        settings.nsfw.sensitivity = value;
      })
    );
    for (const chip of $$("#catGrid .chip")) {
      chip.insertAdjacentHTML("afterbegin", npIcons.check);
      chip.addEventListener("click", () => {
        const key = chip.dataset.cat;
        commit((settings) => {
          settings.nsfw.categories[key] = !settings.nsfw.categories[key];
        });
      });
    }
    $("#peopleRange").addEventListener("input", () => {
      const value = Number($("#peopleRange").value) || 0.55;
      $("#peopleValue").textContent = `${Math.round(value * 100)}%`;
      paintRange($("#peopleRange"));
    });
    $("#peopleRange").addEventListener("change", () => {
      const value = Number($("#peopleRange").value) || 0.55;
      commit((settings) => {
        settings.people.sensitivity = value;
      });
    });
    $("#skinRange").addEventListener("input", () => {
      const value = Number($("#skinRange").value) || 0.42;
      $("#skinValue").textContent = `${Math.round(value * 100)}%`;
      paintRange($("#skinRange"));
    });
    $("#skinRange").addEventListener("change", () => {
      const value = Number($("#skinRange").value) || 0.42;
      commit((settings) => {
        settings.skin.ratio = value;
      });
    });
    $("#warmup").addEventListener("click", async () => {
      const button = $("#warmup");
      button.disabled = true;
      button.textContent = msg("aiWarmLoading");
      const response = await UI.send({ type: "nopeek:warmup", wantPeople: !!state.settings.people.enabled });
      button.textContent = msg("aiWarmButton");
      button.disabled = false;
      UI.toast(response && response.ok ? msg("aiWarmDone") : msg("aiWarmFailed"));
      refreshModelStatus();
    });
    $("#testPick").insertAdjacentHTML("afterbegin", npIcons.upload);
    $("#testPick").addEventListener("click", () => $("#testFile").click());
    $("#testFile").addEventListener("change", (event) => {
      const file = event.target.files && event.target.files[0];
      if (file) runTest(file);
      event.target.value = "";
    });
    const zone = $("#dropZone");
    zone.addEventListener("dragover", (event) => {
      event.preventDefault();
      zone.classList.add("drop");
    });
    zone.addEventListener("dragleave", () => zone.classList.remove("drop"));
    zone.addEventListener("drop", (event) => {
      event.preventDefault();
      zone.classList.remove("drop");
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      if (file) runTest(file);
    });
  }

  async function applyCoverImage(file) {
    if (!file || state.settings.safe.enabled) return;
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

  function bindCover() {
    const zone = $("#coverZone");
    const pick = () => $("#coverFile").click();
    zone.addEventListener("click", () => {
      if (!state.settings.safe.enabled) pick();
    });
    zone.addEventListener("keydown", (event) => {
      if ((event.key === "Enter" || event.key === " ") && !state.settings.safe.enabled) {
        event.preventDefault();
        pick();
      }
    });
    $("#coverFile").addEventListener("change", (event) => {
      const file = event.target.files && event.target.files[0];
      event.target.value = "";
      applyCoverImage(file);
    });
    $("#coverUse").addEventListener("click", () =>
      commit((settings) => {
        settings.cover.style = "custom";
      })
    );
    $("#coverRemove").addEventListener("click", () =>
      commit((settings) => {
        settings.cover.custom = null;
        if (settings.cover.style === "custom") settings.cover.style = core.DEFAULT_COVER;
      })
    );
    zone.addEventListener("dragover", (event) => {
      event.preventDefault();
      zone.classList.add("drop");
    });
    zone.addEventListener("dragleave", () => zone.classList.remove("drop"));
    zone.addEventListener("drop", (event) => {
      event.preventDefault();
      zone.classList.remove("drop");
      const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
      applyCoverImage(file);
    });
  }

  function bindWords() {
    UI.bindSwitch($("#keywords"), (checked) => commit((settings) => (settings.keywords.enabled = checked)));
    for (const heading of $$("[data-wf-icon]")) {
      heading.insertAdjacentHTML("afterbegin", npIcons[heading.dataset.wfIcon]);
    }
    $("#presetGrid").addEventListener("click", (event) => {
      const chip = event.target.closest("button[data-preset]");
      if (!chip || chip.disabled) return;
      const key = chip.dataset.preset;
      commit((settings) => {
        const set = new Set(settings.keywords.presets);
        if (set.has(key)) set.delete(key);
        else set.add(key);
        settings.keywords.presets = [...set];
      });
    });
    const add = () => {
      const input = $("#customInput");
      const words = new Set(input.value.split(/\r?\n/).map(line=>line.trim().toLowerCase()).filter(Boolean));
      if (!words.size) return;
      const saved = state.settings.keywords.custom;
      const additions = Array.from(words).filter(word=>!saved.includes(word));
      if (!additions.length) return UI.toast(msg("wordsDuplicate"));
      if (additions.some(word=>word.length>64)) return UI.toast(msg("wordsTooLong"));
      if (saved.length+additions.length>200) return UI.toast("Up to 200 phrases. Space left: "+(200-saved.length));
      commit(settings=>settings.keywords.custom = saved.concat(additions));
      input.style.height="";
      input.value = "";
      input.focus();
    };
    $("#addWord").addEventListener("click", add);
    $("#customInput").addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
        event.preventDefault();
        add();
      }
    });
    for (const [id, key] of [
      ["#srcAlt", "alt"],
      ["#srcUrl", "url"],
      ["#srcContext", "context"]
    ]) {
      UI.bindSwitch($(id), (checked) => commit((settings) => (settings.keywords.sources[key] = checked)));
    }
    $("#testerInput").addEventListener("input", updateTester);
    for(const input of [$("#customInput"),$("#testerInput")]){
      input.addEventListener("input",()=>{
        input.style.height="auto";
        input.style.height=Math.min(164,input.scrollHeight+2)+"px";
      });
    }
  }

  function bindSafe() {
    const allow = $("#allowReveal");
    allow.onclick = async () => {
      if (!state.safeUnlocked || !state.settings.safe.enabled) return;
      state.settings.safe.revealUntil = Date.now()+300000;
      state.settings = await UI.writeSettings(state.settings);
      state.safeUnlocked = false;
      render();
      UI.toast(msg("safeRevealToast"));
    };
    let lockTimer;
    function relock() {
      state.safeUnlocked = false;
      $("#disablePin").value = "";
      renderSafe();
    }
    function resetLock() {
      if (!state.safeUnlocked) return;
      clearTimeout(lockTimer);
      lockTimer = setTimeout(relock,120000);
    }
    document.addEventListener("pointerdown", resetLock);
    document.addEventListener("keydown", resetLock);
    document.addEventListener("visibilitychange",()=>{ if(document.hidden && state.safeUnlocked) relock(); });
    $("#pinNew").addEventListener("keydown",event=>{
      if(event.key==="Enter") $("#pinConfirm").focus();
    });
    for(const field of document.querySelectorAll(".pin-form input")){
      field.addEventListener("input",()=>field.closest(".pin-form").querySelector("[role=alert]").textContent="");
    }
    $("#enableSafe").addEventListener("click", async () => {
      const pin = $("#pinNew").value.trim();
      const confirm = $("#pinConfirm").value.trim();
      const error = $("#pinError");
      error.textContent = "";
      if (!/^\d{4,12}$/.test(pin)) {
        error.textContent = msg("safePinInvalid");
        return;
      }
      if (pin !== confirm) {
        error.textContent = msg("safePinMismatch");
        return;
      }
      const salt = core.makeSalt();
      const iterations = 150000;
      const hash = await core.hashPin(pin, salt, iterations);
      state.writing = true;
      state.settings.safe = { enabled: true, pin: hash, salt, iterations };
      state.settings = await UI.writeSettings(state.settings);
      state.writing = false;
      state.safeUnlocked = false;
      render();
      UI.toast(msg("safeEnabledToast"));
    });

    $("#unlockBtn").addEventListener("click", async () => {
      const pin = $("#unlockPin").value.trim();
      const error = $("#unlockError");
      error.textContent = "";
      if (!pin) { error.textContent=msg("safePinInvalid"); return; }
      if (await verifyPin(pin)) {
        state.safeUnlocked = true;
        resetLock();
        $("#unlockPin").value = "";
        render();
        UI.toast(msg("safeUnlockedToast"));
      } else {
        error.textContent = msg("safeIncorrect");
      }
    });

    $("#disableSafe").addEventListener("click", async () => {
      const pin = $("#disablePin").value.trim();
      const error = $("#disableError");
      error.textContent = "";
      if (!pin) { error.textContent=msg("safePinInvalid"); return; }
      if (await verifyPin(pin)) {
        state.writing = true;
        state.settings.safe = { enabled: false, pin: null, salt: null, iterations: 150000 };
        state.settings = await UI.writeSettings(state.settings);
        state.writing = false;
        state.safeUnlocked = false;
        render();
        UI.toast(msg("safeDisabledToast"));
      } else {
        error.textContent = msg("safeIncorrect");
      }
    });

    for (const [input, button] of [
      ["#pinConfirm", "#enableSafe"],
      ["#unlockPin", "#unlockBtn"],
      ["#disablePin", "#disableSafe"]
    ]) {
      $(input).addEventListener("keydown", (event) => {
        if (event.key === "Enter") $(button).click();
      });
    }
  }

  function bindSites() {
    $("#currentToggle").addEventListener("click", () => {
      if (!state.host) return;
      commit((settings) => {
        const rule = settings.sites[state.host];
        if (rule && rule.enabled === false) delete settings.sites[state.host];
        else settings.sites[state.host] = { enabled: false };
      });
    });
    $("#addSite").addEventListener("click", () => {
      const input = $("#siteInput");
      const error = $("#siteError");
      const host = UI.hostFromInput(input.value);
      error.textContent = "";
      if (!host) {
        error.textContent = msg("sitesInvalid");
        return;
      }
      commit((settings) => {
        settings.sites[host] = { enabled: false };
      });
      input.value = "";
    });
    $("#siteInput").addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        $("#addSite").click();
      }
    });
  }

  function bindAbout() {
    for (const card of $$("#section-about .studio-grid article")) {
      const icon = card.classList.contains("studio") ? "layers" : "heart";
      card.querySelector(".studio-label").insertAdjacentHTML("beforebegin",
        '<span class="studio-icon" aria-hidden="true">' + npIcons[icon] + '</span>');
      card.querySelector("a").insertAdjacentHTML("beforeend", npIcons["arrow-up-right"]);
    }
    $("#privacySites").onclick=()=>navigate("sites");
    $("#donateButton").addEventListener("click", () => {
      UI.toast(msg("aboutDonateOpened"));
    });

    const panelButton = $("#openSidePanel");
    if (chrome.sidePanel && chrome.sidePanel.open) {
      panelButton.hidden = false;
      panelButton.addEventListener("click", async () => {
        const windowId = state.tab && state.tab.windowId;
        try {
          await chrome.sidePanel.open(windowId ? { windowId } : {});
        } catch {
          UI.toast(msg("popPanelFailed"));
        }
      });
    }

    $("#resetSettings").addEventListener("click", async () => {
      if (state.settings.safe.enabled) return;
      if (!await window.npTools.ask("Reset settings?",msg("aboutResetConfirm"),"Reset settings")) return;
      state.writing = true;
      state.settings = await UI.writeSettings(core.DEFAULT_SETTINGS);
      state.writing = false;
      render();
      flashSaved();
      UI.toast(msg("aboutResetDone"));
    });
  }

  const destinations = [
    ["cover","Choose a cover","#coverGrid","image","blur dots pixelate gradient midnight aurora ripples stripes"],
    ["words","Block a word","#customInput","text-search","keyword custom phrase text"],
    ["sites","Pause a website","#siteInput","globe","allow domain exception resume"],
    ["tools","Change peek behavior",'[data-pref="gesture"]',"mouse-pointer-2","reveal hold double click temporary mouse hover timer hide leave"],
    ["ai","Test an image","#testPick","scan","photo upload score"],
    ["safe","Set up a PIN","#safeHero","lock-keyhole","lock family safe mode unlock"],
    ["general","Choose a protection level","#levelGrid","shield-check","off suggestive explicit everything"],
    ["general","Choose media types","#fImages","image","small backgrounds thumbnail videos"],
    ["general","Keyboard shortcuts","#mediaControls summary","keyboard","toggle reveal shortcut hotkey"],
    ["general","Hide while checking","#shieldFirst","shield-check","shield loading"],
    ["tools","Choose a default profile","[data-profile]","shield","custom strict family reading standard"],
    ["tools","Start a focus session",".pf-banner","timer","shorts reels feed distractions"],
    ["tools","Schedule a profile",'[data-pref="scheduled"]',"clock","daily start end time"],
    ["tools","Assign a website profile","#rule input","globe","override domain site specific"],
    ["tools","Back up or restore settings","#export","download","export import json file"],
    ["tools","Change scan performance",'[data-pref="performance"]',"sliders-horizontal","eco speed maximum minimum processing failed scans"],
    ["cover","Upload a custom cover","#coverZone","image","your own picture"],
    ["ai","Change sensitivity","#nsfw","scan","strict relaxed balanced category adult NSFW"],
    ["ai","Detect people","#people","scan-face","person threshold"],
    ["ai","Adjust skin detection","#skin","scan","skin percentage"],
    ["ai","Check AI status","#warmup","activity","engine warm up load models"],
    ["words","Test a phrase","#testerInput","text-search","match keyword"],
    ["activity","View weekly activity","#section-activity","chart-column","stats counters history"],
    ["privacy","Review privacy and storage","#section-privacy","lock","data local processing"],
    ["about","Support NoPeek","#donateButton","heart","outseen digital credits donate"],
    ["about","Reset settings","#resetSettings","refresh-cw","defaults reset"]
  ];

  function jump(page,selector) {
    navigate(page);
    const target=selector && $(selector);
    if(!target) { $("#sectionTitle").focus({preventScroll:true}); return; }
    const details=target.closest("details");
    if(details) details.open=true;
    const where=target.closest(".row,.card-head,.pf-row,.level-grid,.cover-grid") || target;
    where.scrollIntoView({block:"center"});
    const focus=target.matches("input,select,button,a,summary,[tabindex]")?target:target.querySelector("button:not(:disabled)") || target;
    if(focus.tabIndex<0) focus.tabIndex=-1;
    focus.focus({preventScroll:true});
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches)
      where.animate([{backgroundColor:"var(--wash)"},{backgroundColor:"transparent"}],{duration:900});
  }

  function updateOverview(){
    const s=state.settings;
    const eff=core.resolve(s,"");
    const active=eff.enabled && (eff.hideAll || eff.nsfw.enabled || eff.people.enabled || eff.keywords.enabled);
    const badge = $("#protectionBadge");
    const icon = eff.safe ? "lock-keyhole" : active ? "shield-check" : "shield-off";
    if (badge.dataset.icon !== icon) {
      badge.dataset.icon = icon;
      badge.innerHTML = npIcons[icon];
    }
    $("#protectionPanel .card-title").textContent=eff.safe?"Safe Mode is on":!eff.enabled?"Protection is off":active?"Protection is on":"No filters selected";
    $("#protectionPanel .card-hint").textContent=eff.safe?"Unlock Safe Mode to change these settings.":!eff.enabled?"Turn on the switch to use your chosen filters.":eff.profile!=="custom"?"Current profile: "+eff.profile+". A schedule or site rule can override your choices.":active?"Use the switch to pause filtering across all websites.":"Choose a level below to start filtering.";
    $("#levelHelp").hidden=true;
    $("#master").setAttribute("aria-label","Enable protection");
    $("#levelGrid").setAttribute("aria-label","Protection level");
    $("#levelGrid").setAttribute("role","group");
    for(const button of document.querySelectorAll("#levelGrid .level-btn")){
      if(button.dataset.level==="suggestive" && !button.querySelector(".recommended")) button.insertAdjacentHTML("beforeend",'<span class="recommended">Recommended</span>');
    }
  }

  // Use the distribution channel, since Edge can also install Chrome Web Store builds.
  let installInfo;
  function storeListingUrl() {
    if (installInfo?.installType === "development") return null;
    const update = installInfo?.updateUrl || chrome.runtime.getManifest().update_url;
    if (!update) return null;
    let endpoint;
    try {
      const parsed = new URL(update);
      endpoint = parsed.origin + parsed.pathname.replace(/\/$/, "");
    } catch { return null; }
    const id = chrome.runtime.id;
    if (endpoint === "https://clients2.google.com/service/update2/crx")
      return "https://chromewebstore.google.com/detail/" + id;
    if (endpoint === "https://edge.microsoft.com/extensionwebstorebase/v1/crx")
      return "https://microsoftedge.microsoft.com/addons/detail/" + id;
    return null;
  }

  async function shareNoPeek() {
    const url = storeListingUrl();
    if (!url) {
      UI.toast("No store link available for this installation.");
      return;
    }
    const data = { title: "NoPeek", text: "Browse safely with NoPeek. Hide sensitive images as you browse.", url };
    try {
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
        await navigator.share(data);
        return;
      }
    } catch (error) {
      if (error.name === "AbortError") return;
    }
    try {
      await navigator.clipboard.writeText(url);
      UI.toast("NoPeek link copied");
    } catch {
      const link = $("#shareLink");
      link.value = url;
      link.hidden = false;
      link.focus();
      link.select();
      link.onblur = () => { link.hidden = true; };
      link.onkeydown = event => {
        if (event.key === "Escape") $("#shareNoPeek").focus();
      };
    }
  }

  function bindFinder(){
    // Resolve metadata before the click so native sharing retains user activation.
    (globalThis.browser || chrome).management?.getSelf?.()?.then(info => { installInfo = info; }).catch(() => {});
    $("#shareNoPeek").addEventListener("click", shareNoPeek);
    const finder=$("#finder"), input=$("#searchSettings"), results=$("#matches");
    $("#findSetting").insertAdjacentHTML("afterbegin",npIcons.search);
    $("#navOpen").insertAdjacentHTML("afterbegin",npIcons.menu);
    $("#saveState").insertAdjacentHTML("afterbegin",npIcons["circle-check"]);
    $("#closeSearch").innerHTML=npIcons.x;
    $("#localStatus").onclick=()=>jump("privacy");
    $("#navOpen").onclick=()=>{
      const open=document.body.classList.toggle("nav-visible");
      $("#navOpen").setAttribute("aria-expanded",String(open));
      if(open) $(".side-link.active").focus();
    };
    document.addEventListener("pointerdown",event=>{
      if(!document.body.classList.contains("nav-visible")||event.target.closest(".side"))return;
      document.body.classList.remove("nav-visible");
      $("#navOpen").setAttribute("aria-expanded","false");
    });
    const makeLink=([page,title,selector,icon],search)=>{
      const button=document.createElement("button");
      button.className="task-link";
      button.innerHTML=npIcons[icon]+'<span></span>'+npIcons["chevron-right"];
      button.querySelector("span").textContent=title;
      if(search){
        const group=document.createElement("small");
        group.textContent=msg(SECTIONS[page].title);
        button.querySelector("span").append(group);
      }
      button.onclick=()=>{closeFinder();jump(page,selector)};
      return button;
    };
    $("#taskLinks").replaceChildren(...destinations.slice(0,6).map(d=>makeLink(d,false)));
    function filter(){
      const terms=input.value.toLowerCase().trim().split(/\s+/);
      const hits=destinations.filter(([page,title,selector,icon,keywords])=>{
        const text=[msg(SECTIONS[page].title),title,keywords].join(" ").toLowerCase();
        return terms.every(term=>text.includes(term));
      });
      results.replaceChildren(...hits.map(d=>makeLink(d,true)));
      if(!hits.length) results.textContent="No settings found. Try a shorter word.";
      results.scrollTop=0;
    }
    const closeButton=$("#closeSearch");
    function closeFinder(){
      results.hidden=true;
      closeButton.hidden=true;
      input.value="";
    }
    function openFinder(){
      results.hidden=false;
      closeButton.hidden=false;
      filter();
    }
    $("#findSetting").onclick=event=>{
      if(event.target.closest("button"))return;
      input.focus();
      if(results.hidden)openFinder();
    };
    closeButton.onclick=()=>{input.focus();closeFinder()};
    input.onfocus=openFinder;
    input.oninput=openFinder;
    finder.addEventListener("focusout",event=>{
      if(!finder.contains(event.relatedTarget))closeFinder();
    });
    finder.addEventListener("keydown",event=>{
      if(event.key==="Escape"){
        event.preventDefault();
        input.focus();
        closeFinder();
        return;
      }
      const links=Array.from(results.querySelectorAll("button"));
      if(event.key==="Enter" && event.target===input){event.preventDefault();links[0]?.click()}
      if(["ArrowDown","ArrowUp"].includes(event.key)){
        event.preventDefault();
        const index=links.indexOf(event.target)+(event.key==="ArrowDown"?1:-1);
        (index<0?input:links[Math.min(index,links.length-1)])?.focus();
      }
    });
    document.addEventListener("keydown",event=>{
      if(event.key==="Escape" && document.body.classList.contains("nav-visible") && results.hidden){
        $("#navOpen").click();$("#navOpen").focus();
      }
      if(event.key!=="/" || !results.hidden || !$("#welcome").hidden || event.target.matches("input,select,textarea,[contenteditable]"))return;
      event.preventDefault();input.focus();
    });
    for(const control of document.querySelectorAll("input:not([aria-label]),select:not([aria-label])")){
      if(control.labels?.length && Array.from(control.labels).some(l=>l.textContent.trim()))continue;
      const row=control.closest(".row,.card-head,.card");
      const label=row?.querySelector("strong,.card-title")?.textContent || control.placeholder;
      if(label) control.setAttribute("aria-label",control.placeholder||label);
    }
  }

  function bindNav() {
    for (const link of $$(".side-link")) {
      link.addEventListener("click", () => jump(link.dataset.target));
    }
    $("#lockUnlock").addEventListener("click", () => navigate("safe"));
  }

  function showWelcome(show) {
    $(".shell").inert = show;
    $("#welcome").hidden = !show;
    if (show) {
      $("#welcomeStart").focus({preventScroll:true});
    }
  }

  function bindWelcome() {
    for (const el of $$("[data-step-icon]")) el.innerHTML = npIcons[el.dataset.stepIcon];
    $("#welcomeStart").insertAdjacentHTML("beforeend", npIcons["arrow-right"]);
    const close = () => {
      showWelcome(false);
      try {
        history.replaceState(null, "", `#${state.section}`);
      } catch {}
    };
    $("#welcomeStart").addEventListener("click", close);
    $("#welcomeSkip").addEventListener("click", close);
    $("#welcome").addEventListener("keydown", (event) => {
      if (event.key === "Escape") close();
    });
    if (new URLSearchParams(location.search).get("welcome") === "1") showWelcome(true);
  }

  async function loadMeta() {
    try {
      const manifest = chrome.runtime.getManifest();
      $("#version").textContent = manifest.version_name || manifest.version;
    } catch {}
    try {
      chrome.storage.local.getBytesInUse(null, (bytes) => {
        void chrome.runtime.lastError;
        if (!bytes) {
          $("#storageUsed").textContent = "0 KB";
          return;
        }
        const kb = bytes / 1024;
        $("#storageUsed").textContent = kb < 1024 ? `${kb.toFixed(1)} KB` : `${(kb / 1024).toFixed(2)} MB`;
      });
    } catch {}
  }

  async function init() {
    brandMarks();
    UI.applyI18n();
    for(const [index,el] of Array.from(document.querySelectorAll(".proof-ico")).entries()){
      el.innerHTML=npIcons[["cpu","cloud-off","database","play"][index]];
    }

    bindWelcome();
    state.settings = await UI.readSettings();
    await loadActiveSite();
    window.npTools.init(state,commit,render);
    bindNav();
    $("#coverZone .upload-mark").innerHTML = npIcons.upload;
    bindFinder();
    bindGeneral();
    bindCover();
    bindAI();
    bindWords();
    bindSafe();
    bindSites();
    bindAbout();
    const hash = (location.hash || "").replace("#", "");
    navigate(SECTIONS[hash] ? hash : "general");
    window.addEventListener("hashchange",()=>navigate(location.hash.slice(1)));
    render();
    updateTester();
    refreshModelStatus();
    loadMeta();
    state.statusTimer = setInterval(() => {
      if (state.section === "ai") refreshModelStatus();
    }, 3000);
    window.addEventListener("pagehide", () => clearInterval(state.statusTimer));

    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes.settings || state.writing) return;
      const next = core.normalizeSettings(changes.settings.newValue);
      if (JSON.stringify(next) === JSON.stringify(state.settings)) return;
      state.settings = next;
      state.safeUnlocked = false;
      render();
      updateTester();
    });
  }

  init();
})();
