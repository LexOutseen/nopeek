(() => {
  "use strict";

  const core = globalThis.NoPeekCore;
  const locale = (() => {
    try {
      return chrome.i18n.getMessage("@@ui_locale") || "en";
    } catch {
      return "en";
    }
  })();
  const rtl = /^(ur|ar|fa|he)/i.test(locale);

  function msg(key, substitutions) {
    try {
      return chrome.i18n.getMessage(key, substitutions) || key;
    } catch {
      return key;
    }
  }

  function applyI18n(root) {
    const scope = root || document;
    for (const el of scope.querySelectorAll("[data-i18n]")) {
      el.textContent = msg(el.getAttribute("data-i18n"));
    }
    for (const el of scope.querySelectorAll("[data-i18n-placeholder]")) {
      el.setAttribute("placeholder", msg(el.getAttribute("data-i18n-placeholder")));
    }
    for (const el of scope.querySelectorAll("[data-i18n-title]")) {
      el.setAttribute("title", msg(el.getAttribute("data-i18n-title")));
    }
    for (const el of scope.querySelectorAll("[data-i18n-aria]")) {
      el.setAttribute("aria-label", msg(el.getAttribute("data-i18n-aria")));
    }
    if (scope === document) {
      document.documentElement.lang = locale;
      document.documentElement.dir = rtl ? "rtl" : "ltr";
    }
  }

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return [...(root || document).querySelectorAll(selector)];
  }

  function readSettings() {
    return new Promise((resolve) => {
      chrome.storage.local.get("settings", (data) => {
        resolve(core.normalizeSettings(data && data.settings));
      });
    });
  }

  async function writeSettings(settings) {
    const next = core.normalizeSettings(settings);
    await (globalThis.browser || chrome).storage.local.set({ settings: next });
    return next;
  }

  function syncSwitch(input) {
    const label = input.closest(".switch");
    if (label) label.classList.toggle("on", !!input.checked);
  }

  function setSwitch(input, checked) {
    input.checked = !!checked;
    syncSwitch(input);
  }

  function bindSwitch(input, handler) {
    syncSwitch(input);
    input.addEventListener("change", () => {
      syncSwitch(input);
      handler(!!input.checked);
    });
  }

  function setSegmented(root, value) {
    for (const button of $$("button", root)) {
      const active = button.dataset.value === value;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    }
  }

  function bindSegmented(root, handler) {
    root.addEventListener("click", (event) => {
      const button = event.target.closest("button[data-value]");
      if (!button || button.disabled) return;
      setSegmented(root, button.dataset.value);
      handler(button.dataset.value);
    });
  }

  let toastTimer = null;
  function toast(message) {
    if (!message) return;
    let el = $(".toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "toast";
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("visible"), 2600);
  }

  function debounce(fn, wait) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), wait);
    };
  }

  function formatNumber(value) {
    try {
      return new Intl.NumberFormat(locale).format(Number(value) || 0);
    } catch {
      return String(Number(value) || 0);
    }
  }

  function send(message, options) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(message, options || {}, (response) => {
          void chrome.runtime.lastError;
          resolve(response);
        });
      } catch {
        resolve(null);
      }
    });
  }

  function sendTab(tabId, message) {
    return new Promise((resolve) => {
      if (!tabId) {
        resolve(null);
        return;
      }
      try {
        chrome.tabs.sendMessage(tabId, message, (response) => {
          void chrome.runtime.lastError;
          resolve(response);
        });
      } catch {
        resolve(null);
      }
    });
  }

  function activeTab() {
    return new Promise((resolve) => {
      try {
        chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
          void chrome.runtime.lastError;
          resolve((tabs && tabs[0]) || null);
        });
      } catch {
        resolve(null);
      }
    });
  }

  function hostFromInput(value) {
    let input = String(value || "").trim().toLowerCase();
    if (!input) return "";
    input = input.replace(/^[a-z]+:\/\//, "").split("/")[0].split("?")[0].split("#")[0];
    input = input.replace(/:\d+$/, "").replace(/^\.+|\.+$/g, "");
    if (!input || input.length > 253) return "";
    if (!/^[a-z0-9.-]+$/.test(input)) return "";
    if (input === "localhost") return input;
    if (!input.includes(".")) return "";
    return input;
  }

  function siteInitial(host) {
    if (!host) return "—";
    if (/^\d/.test(host)) return "IP";
    const name = host.replace(/^www\./, "");
    return name.charAt(0).toUpperCase();
  }

  function openOptions(hash) {
    const url = chrome.runtime.getURL(`ui/options.html${hash ? `#${hash}` : ""}`);
    try {
      chrome.tabs.create({ url });
    } catch {
      location.href = url;
    }
  }

  const ICONS = {
    eye: '<path d="M2.8 12s3.3-5.4 9.2-5.4S21.2 12 21.2 12s-3.3 5.4-9.2 5.4S2.8 12 2.8 12Z"/><circle cx="12" cy="12" r="2.7"/>',
    eyeOff: '<path d="M4.2 8.4C3 9.7 2.8 12 2.8 12s3.3 5.4 9.2 5.4c1.4 0 2.6-.3 3.7-.8"/><path d="M9.1 6.9c.9-.2 1.9-.3 2.9-.3 5.9 0 9.2 5.4 9.2 5.4s-.9 1.5-2.5 2.9"/><path d="M4 20 20 4"/><path d="M9.8 14.2a3 3 0 0 1 4.4-4.4"/>',
    shield: '<path d="M12 3.2 19.2 5.9v5.3c0 4.3-3 7.6-7.2 9.1-4.2-1.5-7.2-4.8-7.2-9.1V5.9L12 3.2Z"/><path d="m8.6 12.1 2.3 2.3 4.6-4.6"/>',
    image: '<rect x="3.2" y="4.6" width="17.6" height="14.8" rx="2.8"/><circle cx="8.8" cy="9.4" r="1.5"/><path d="m4.6 17.4 4.9-4.7 3.3 3.1 2.5-2.3 4.1 3.9"/>',
    people: '<circle cx="9" cy="8" r="3.1"/><path d="M3.6 19c.4-3.1 2.5-5.1 5.4-5.1s5 2 5.4 5.1"/><path d="M15.9 5.3a2.7 2.7 0 0 1 0 5.4"/><path d="M17.4 14c1.7.6 2.7 2.3 3 4.2"/>',
    text: '<path d="M4 6.8h16"/><path d="M4 12h10.5"/><path d="M4 17.2h7"/>',
    lock: '<rect x="4.6" y="10" width="14.8" height="10.2" rx="2.8"/><path d="M8.4 10V7.4a3.6 3.6 0 0 1 7.2 0V10"/><circle cx="12" cy="15.1" r="1.1"/>',
    globe: '<circle cx="12" cy="12" r="8.6"/><path d="M3.4 12h17.2"/><path d="M12 3.4c2.3 2.4 3.5 5.3 3.5 8.6s-1.2 6.2-3.5 8.6c-2.3-2.4-3.5-5.3-3.5-8.6S9.7 5.8 12 3.4Z"/>',
    info: '<circle cx="12" cy="12" r="8.6"/><path d="M12 10.8v5.4"/><circle cx="12" cy="7.9" r="1"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.08A1.7 1.7 0 0 0 8.98 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.56-1.03H3v-4h.08A1.7 1.7 0 0 0 4.6 8.94a1.7 1.7 0 0 0-.34-1.87l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 8.96 4.6 1.7 1.7 0 0 0 10 3.04V3h4v.08a1.7 1.7 0 0 0 1.03 1.56 1.7 1.7 0 0 0 1.87-.34l.06-.06 2.83 2.83-.06.06a1.7 1.7 0 0 0-.34 1.87A1.7 1.7 0 0 0 20.96 10H21v4h-.08A1.7 1.7 0 0 0 19.4 15Z"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
    checkCircle: '<circle cx="12" cy="12" r="8.6"/><path d="m8.4 12.2 2.4 2.4 4.8-4.9"/>',
    x: '<path d="m6 6 12 12"/><path d="M18 6 6 18"/>',
    upload: '<path d="M12 15.6V4.2"/><path d="m7.4 8.8 4.6-4.6 4.6 4.6"/><path d="M4.6 15.2v3.2a1.6 1.6 0 0 0 1.6 1.6h11.6a1.6 1.6 0 0 0 1.6-1.6v-3.2"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.3"/><path d="M20 5v6h-6"/>',
    sliders: '<path d="M4 7h8.2"/><path d="M16.6 7H20"/><circle cx="14.4" cy="7" r="2.2"/><path d="M4 17h3.8"/><path d="M12.2 17H20"/><circle cx="10" cy="17" r="2.2"/>',
    key: '<circle cx="8.4" cy="12" r="3.7"/><path d="M12.1 12h8"/><path d="M17.2 12v2.6"/><path d="M19.7 12v1.9"/>',
    chip: '<rect x="7.2" y="7.2" width="9.6" height="9.6" rx="2.4"/><path d="M10 3.6v2.2M14 3.6v2.2M10 18.2v2.2M14 18.2v2.2M3.6 10h2.2M3.6 14h2.2M18.2 10h2.2M18.2 14h2.2"/>',
    arrow: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
    external: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M19 14v4.5A1.5 1.5 0 0 1 17.5 20h-11A1.5 1.5 0 0 1 5 18.5v-11A1.5 1.5 0 0 1 6.5 6H11"/>',
    pin: '<path d="M9 4h6l-1 6 3 3v2H7v-2l3-3-1-6Z"/><path d="M12 15v5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    database: '<ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/>',
    layers: '<path d="M12 3.6 20.4 8 12 12.4 3.6 8 12 3.6Z"/><path d="m3.6 12 8.4 4.4 8.4-4.4"/><path d="m3.6 16 8.4 4.4 8.4-4.4"/>',
    filter: '<path d="M4 5.8h16l-6.2 7.2v5.6l-3.6 1.8v-7.4L4 5.8Z"/>',
    plus: '<path d="M12 5.2v13.6M5.2 12h13.6"/>',
    heart: '<path d="M12 20.3S4.7 15.7 4.7 10.4a3.9 3.9 0 0 1 7.3-2.1 3.9 3.9 0 0 1 7.3 2.1c0 5.3-7.3 9.9-7.3 9.9Z"/>',
    panel: '<rect x="3.2" y="4.4" width="17.6" height="15.2" rx="2.7"/><path d="M14.8 4.4v15.2"/>',
    scan: '<path d="M4 8V5.6A1.6 1.6 0 0 1 5.6 4H8"/><path d="M16 4h2.4A1.6 1.6 0 0 1 20 5.6V8"/><path d="M20 16v2.4a1.6 1.6 0 0 1-1.6 1.6H16"/><path d="M8 20H5.6A1.6 1.6 0 0 1 4 18.4V16"/><path d="M4 12h16"/>'
  };

  function icon(name, size) {
    const body = ICONS[name] || ICONS.eye;
    const px = size || 16;
    return `<svg viewBox="0 0 24 24" width="${px}" height="${px}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
  }

  const brandMark = (cls) =>
    `<span class="mark ${cls || ""}"><img src="../assets/brand.webp" alt="" /></span>`;

  function coverName(style) {
    const title = style.charAt(0).toUpperCase() + style.slice(1);
    const key = "cover" + title;
    const label = msg(key);
    if (label !== key) return label;
    return ({ default: "NoPeek", dots: "Dark dots", custom: "Your image" })[style] || title;
  }

  function coverSwatch(style, label) {
    return `<button type="button" class="cover-btn" data-style="${style}"><span class="cover-swatch" data-style="${style}"></span><span class="name">${label}</span></button>`;
  }


  const LEVEL_ICONS = { off: "eye", explicit: "shield-half", suggestive: "scan-eye", everything: "eye-off" };
  function levelButton(level, title, body) {
    const glyph = npIcons[LEVEL_ICONS[level]];
    return `<button type="button" class="level-btn" data-level="${level}"><span class="lvl-ico" aria-hidden="true">${glyph}</span><span class="lvl-copy"><strong>${title}</strong><small>${body}</small></span></button>`;
  }

  const MAX_CUSTOM_BYTES = 2 * 1024 * 1024;

  function readCoverImage(file) {
    return new Promise((resolve) => {
      if (!file || !/^image\//i.test(file.type || "")) {
        resolve({ ok: false, reason: "coverNotImage" });
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        resolve({ ok: false, reason: "coverTooLarge" });
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => resolve({ ok: false, reason: "coverFailed" });
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => resolve({ ok: false, reason: "coverFailed" });
        img.onload = () => {
          const side = 512;
          const scale = Math.min(1, side / Math.max(img.width || side, img.height || side));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round((img.width || side) * scale));
          canvas.height = Math.max(1, Math.round((img.height || side) * scale));
          const ctx = canvas.getContext("2d");
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const transparent = /png|webp|gif/i.test(file.type || "");
          const dataUrl = canvas.toDataURL(transparent ? "image/png" : "image/jpeg", 0.86);
          if (dataUrl.length > MAX_CUSTOM_BYTES) {
            resolve({ ok: false, reason: "coverTooLarge" });
            return;
          }
          resolve({ ok: true, dataUrl });
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  const sample = new Image();
  sample.src = "../assets/welcome-studio.webp";
  const blocks = document.createElement("canvas");
  blocks.width=16;
  blocks.height=9;
  sample.onload=()=>{
    blocks.getContext("2d").drawImage(sample,0,0,16,9);
    document.documentElement.style.setProperty("--sample-pixels",'url("'+blocks.toDataURL()+'")');
  };
  function paintSurface(el,style,custom,small=false) {
    el.dataset.style=style;
    el.style.backgroundImage=style==="blur" ? 'url("../assets/welcome-studio.webp")' :
      style==="pixelate" ? "var(--sample-pixels)" : core.coverFill(style,custom);
    el.style.backgroundPosition="center";
    el.style.backgroundSize=["blur","pixelate"].includes(style) ? "cover" : core.coverFit(style,custom,small?"24px":"54px");
    el.style.backgroundRepeat=style==="dots"?"repeat, no-repeat":"no-repeat";
    el.style.imageRendering=style==="pixelate"?"pixelated":"auto";
  }

  function paintCoverPreview(root, style, custom, name) {
    if (!root) return;
    root.dataset.style = style;
    root.setAttribute("role","img");
    root.setAttribute("aria-label",name);
    if (!root.firstElementChild) root.innerHTML = '<span class="cover-preview-fill"></span><span class="cover-preview-tag"></span>';
    const fill = root.querySelector(".cover-preview-fill");
    paintSurface(fill,style,custom);
    fill.dataset.style = style;
    root.querySelector(".cover-preview-tag").textContent = name;
  }

  window.NoPeekUI = {
    core,
    locale,
    rtl,
    msg,
    applyI18n,
    $,
    $$,
    readSettings,
    writeSettings,
    syncSwitch,
    setSwitch,
    bindSwitch,
    setSegmented,
    bindSegmented,
    toast,
    debounce,
    formatNumber,
    send,
    sendTab,
    activeTab,
    hostFromInput,
    siteInitial,
    openOptions,
    icon,
    brandMark,
    coverName, coverSwatch,
    levelButton,
    paintCoverPreview, paintSurface,
    readCoverImage
  };
})();

(() => {
  const nav = {general:"shield-check",cover:"image",ai:"scan",words:"text-search",sites:"globe",safe:"lock",privacy:"fingerprint",about:"info",tools:"sliders-horizontal",activity:"chart-column"};
  for (const btn of document.querySelectorAll(".side-link")) {
    btn.title = btn.textContent.trim() || NoPeekUI.msg(btn.querySelector("[data-i18n]")?.dataset.i18n);
    btn.setAttribute("aria-label",btn.title);
    btn.querySelector("svg")?.remove();
    btn.insertAdjacentHTML("afterbegin", npIcons[nav[btn.dataset.target]]);
  }
  const actions = document.querySelector(".head-actions,.side-brand");
  const button = document.createElement("button");
  button.className = "theme-switch";
  button.id="toggleTheme";
  function theme(dark) {
    document.documentElement.classList.toggle("dark",dark);
    button.title = dark ? NoPeekUI.msg("optThemeUseLight") : NoPeekUI.msg("optThemeUseDark");
    button.setAttribute("aria-label",button.title);
    button.innerHTML = npIcons[dark?"sun":"moon"];
  }
  theme(localStorage.theme === "dark");
  button.onclick=()=>{localStorage.theme = document.documentElement.classList.contains("dark")?"light":"dark"; theme(localStorage.theme==="dark")};
  window.addEventListener("storage",()=>theme(localStorage.theme==="dark"));
  if (actions.matches(".side-brand")) actions.after(button);
  else {
    document.querySelector("#openOptions").after(button);
    document.querySelector("#rescan").innerHTML=npIcons["refresh-cw"];
    document.querySelector("#openPanel").innerHTML=npIcons["panel-right-open"];
  }
})();
