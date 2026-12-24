(() => {
  "use strict";

  const DEFAULT_COVER = "default";

  const DEFAULT_SETTINGS = {
    version: 2,
    profile: "custom", profiles: {}, performance: "balanced", gesture: "click",
    seconds: 0, hideOnLeave: false, autoHide: false, focusUntil: 0, hideFeeds: false, hideShorts: false,
    start: "09:00", end: "17:00", scheduled: "none",
    posters: true, minAI: 96, strictFailure: false, skipAnimation: false,
    enabled: true,
    reveal: true,
    shieldFirst: true,
    hideAll: false,
    level: "suggestive",
    cover: {
      style: DEFAULT_COVER,
      custom: null
    },
    filters: {
      images: true,
      backgrounds: true,
      videos: true,
      small: false
    },
    nsfw: {
      enabled: true,
      sensitivity: "strict",
      categories: { porn: true, sexy: true, hentai: true, drawing: true }
    },
    skin: { enabled: true, ratio: 0.42 },
    people: { enabled: false, sensitivity: 0.55 },
    keywords: {
      enabled: true,
      presets: ["adult", "intimate", "suggestive", "gore", "violence", "drugs", "gambling"],
      custom: [],
      sources: {
        alt: true,
        url: true,
        context: true
      }
    },
    safe: { enabled: false, pin: null, salt: null, iterations: 150000 },
    sites: {}
  };

  const LEVELS = {
    off: { label: "levelOff", apply: () => ({ "people.enabled": false, "nsfw.enabled": false, "skin.enabled": false, "keywords.enabled": false, hideAll: false, shieldFirst: false }) },
    explicit: {
      label: "levelExplicit",
      apply: () => ({
        "nsfw.enabled": true,
        "nsfw.sensitivity": "strict",
        "nsfw.categories.porn": true,
        "nsfw.categories.hentai": true,
        "nsfw.categories.sexy": false,
        "nsfw.categories.drawing": false,
        "skin.enabled": false,
        "keywords.enabled": true,
        "keywords.presets": ["adult", "gore", "violence"],
        hideAll: false,
        shieldFirst: false
      })
    },
    suggestive: {
      label: "levelSuggestive",
      apply: () => ({
        "nsfw.enabled": true,
        "nsfw.sensitivity": "strict",
        "nsfw.categories.porn": true,
        "nsfw.categories.hentai": true,
        "nsfw.categories.sexy": true,
        "nsfw.categories.drawing": true,
        "skin.enabled": true,
        "skin.ratio": 0.42,
        "keywords.enabled": true,
        "keywords.presets": ["adult", "intimate", "suggestive", "gore", "violence", "drugs", "gambling"],
        hideAll: false,
        shieldFirst: true
      })
    },
    everything: { label: "levelEverything", apply: () => ({ hideAll: true, "nsfw.enabled": true, "skin.enabled": true, "keywords.enabled": true, shieldFirst: true }) }
  };

  const SENSITIVITY = {
    strict: { porn: 0.35, hentai: 0.4, sexy: 0.35, drawing: 0.5, people: 0.35 },
    balanced: { porn: 0.55, hentai: 0.6, sexy: 0.7, drawing: 0.75, people: 0.55 },
    relaxed: { porn: 0.75, hentai: 0.85, sexy: 0.9, drawing: 0.88, people: 0.72 }
  };

  // Opaque backgrounds shared by the picker and the page renderer.
  const COVER_PATTERNS = {
    midnight: "linear-gradient(#151618,#151618)",
    aurora: "radial-gradient(ellipse at 12% 95%,#14b87e,transparent 62%),radial-gradient(ellipse at 95% 0%,#a2f4ac,transparent 56%),linear-gradient(125deg,#0b332d,#11694d)",
    ripples: "repeating-radial-gradient(circle at 76% 120%,#152d27 0 12px,#417565 13px 14px,#152d27 15px 20px)",
    stripes: "repeating-linear-gradient(135deg,#23272b 0 10px,#363c41 10px 20px)"
  };
  const COVER_STYLES = ["default","blur","pixelate","dots",...Object.keys(COVER_PATTERNS),"custom"];
  // Transparent NoPeek mascot shared by the overlay, previews and reveal badge.
  const mark = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" aria-hidden="true"><path fill="#002d22" d="M2 62C2 45 13 17 25 24C31 27 28 37 34 36C40 35 40 4 57 5C75 6 62 31 72 32C79 33 80 16 92 20C103 24 98 45 90 50C101 79 69 94 37 95C15 96 2 80 2 62Z"/><g fill="#fff"><ellipse cx="70" cy="54" rx="6.5" ry="11" transform="rotate(-5 70 54)"/><path d="M27 64Q35 52 45 60M52 69Q57 74 62 68" fill="none" stroke="white" stroke-width="5" stroke-linecap="round"/></g></svg>';
  const logo = 'url("data:image/svg+xml,' + encodeURIComponent(mark) + '")';
  function coverFill(style,custom) {
    if (Object.hasOwn(COVER_PATTERNS,style)) return COVER_PATTERNS[style];
    if (style === "dots") return "radial-gradient(circle, #53665f 1px, transparent 1.35px), linear-gradient(#16221e,#16221e)";
    if (style === "custom" && custom) return 'url("'+custom+'")';
    return logo + ", linear-gradient(135deg,#adffdd,#1bef85 54%,#059669)";
  }
  function coverFit(style,custom,size="44px") {
    if (Object.hasOwn(COVER_PATTERNS,style)) return "cover";
    if (style === "dots") return "10px 10px, cover";
    if (style === "custom" && custom) return "cover";
    return size+" "+size+", cover";
  }

  const PRESETS = {
    adult: [
      "porn", "porno", "pornography", "xxx", "nsfw", "nude", "nudes", "nudity",
      "naked", "erotic", "erotica", "hentai", "milf", "onlyfans", "camgirl",
      "escort", "sex", "sexy", "boobs", "breasts", "tits", "nipples", "vagina",
      "vulva", "penis", "pussy", "cock", "dick", "cum", "orgasm", "anal",
      "blowjob", "handjob", "fetish", "bdsm", "lingerie", "thong", "underwear",
      "topless", "nudist", "naturist", "stripper", "adult video", "sex tape",
      "only fans", "ass", "booty", "butt", "chudai", "chudayi", "nangi", "nanga",
      "nangay", "lund", "phudi", "chut", "gand", "chuchi", "mummay", "bhabhi",
      "blue film", "فحش", "عریاں", "برہنہ", "جنسی", "عریانیت"
    ],
    gore: [
      "gore", "gory", "blood", "bloody", "corpse", "dead body", "mutilation",
      "mutilated", "beheading", "beheaded", "decapitation", "dismembered",
      "massacre", "execution", "suicide", "self harm", "selfharm", "cutting",
      "wound", "wounds", "graphic violence", "لاش", "خون", "گلا کٹا"
    ],
    violence: [
      "violence", "violent", "murder", "murdered", "kill", "killing", "stabbed",
      "shooting", "gunshot", "torture", "abuse", "rape", "war crime", "قتل",
      "جنگ", "تشدد"
    ],
    drugs: [
      "cocaine", "heroin", "meth", "methamphetamine", "drugs", "drug", "weed",
      "cannabis", "marijuana", "opium", "ecstasy", "fentanyl", "syringe",
      "منشیات", "نشہ"
    ],
    gambling: [
      "casino", "betting", "bet", "poker", "slots", "slot machine", "roulette",
      "lottery", "jackpot", "bookmaker", "جوا", "سٹہ"
    ],
    weapons: [
      "gun", "guns", "pistol", "rifle", "shotgun", "ammo", "ammunition",
      "firearm", "weapon", "weapons", "grenade", "bomb", "explosive", "اسلحہ",
      "بندوق"
    ],
    scary: [
      "horror", "scary", "creepy", "demon", "demonic", "ghost", "monster",
      "nightmare", "possessed", "exorcism", "zombie", "bhoot", "jinn", "بھوت",
      "جن"
    ],
    suggestive: [
      "bikini", "swimsuit", "cleavage", "seductive", "sensual", "boudoir",
      "intimate", "undressed", "revealing", "provocative", "striptease",
      "wet look", "oiled", "sheer", "see through", "cutout dress", "backless",
      "try on", "try-on", "haul", "wardrobe", "closet tour", "حجاب"
    ],
    intimate: [
      "bra", "bras", "bralette", "wire bra", "panty", "panties", "thong", "g-string",
      "lingerie", "innerwear", "intimate wear", "underwear", "boxers", "briefs",
      "nightwear", "nightdress", "babydoll", "teddy", "negligee", "chemise",
      "corset", "bustier", "garter", "stockings", "fishnets", "bodystocking",
      "swimwear", "monokini", "tankini", "micro bikini", "topless", "shirtless",
      "half naked", "halfnaked", "scantily", "undressing", "changing room",
      "fitting room", "lingerie model", "adult store", "sex toy", "sextoys",
      "vibrator", "dildo", "condom", "family planning clinic",
      "چولی", "براع", "پینٹی", "لنجری", "انڈر ویئر", "اندرونی لباس", "نائٹ ویئر",
      "کوریج", "سوتيان", "ملابس داخلية", "لانجيري", "سوتین", "لباس زیر"
    ]
  };

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  function isPlainObject(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }

  function clone(value) {
    return typeof structuredClone === "function"
      ? structuredClone(value)
      : JSON.parse(JSON.stringify(value));
  }

  function deepMerge(base, patch) {
    const out = clone(base);
    if (!isPlainObject(patch)) return out;
    for (const [key, value] of Object.entries(patch)) {
      if (["__proto__", "prototype", "constructor"].includes(key)) continue;
      if (isPlainObject(value) && isPlainObject(out[key])) {
        out[key] = deepMerge(out[key], value);
      } else if (value !== undefined) {
        out[key] = value;
      }
    }
    return out;
  }

  function normalizeSettings(input) {
    const raw = isPlainObject(input) ? input : {};
    const s = deepMerge(DEFAULT_SETTINGS, raw);

    s.enabled = !!s.enabled;
    s.reveal = !!s.reveal;
    s.shieldFirst = !!s.shieldFirst;
    s.hideAll = !!s.hideAll;
    s.level = LEVELS[s.level] ? s.level : "suggestive";
    const requestedStyle = s.cover?.style;
    const customCover = s.cover && typeof s.cover.custom === "string" ? s.cover.custom : null;
    s.cover = {
      style: COVER_STYLES.includes(requestedStyle) ? requestedStyle : DEFAULT_COVER,
      custom: customCover && /^data:image\/(png|jpeg|webp|gif);/i.test(customCover) && customCover.length <= 2000000 ? customCover : null
    };
    s.skin = {
      enabled: !!s.skin.enabled,
      ratio: clamp(Number(s.skin.ratio) || 0.42, 0.15, 0.9)
    };
    s.filters = {
      images: !!s.filters.images,
      backgrounds: !!s.filters.backgrounds,
      videos: !!s.filters.videos,
      small: !!s.filters.small
    };
    s.nsfw = {
      enabled: !!s.nsfw.enabled,
      sensitivity: SENSITIVITY[s.nsfw.sensitivity] ? s.nsfw.sensitivity : "strict",
      categories: {
        porn: !!s.nsfw.categories.porn,
        sexy: !!s.nsfw.categories.sexy,
        hentai: !!s.nsfw.categories.hentai,
        drawing: !!s.nsfw.categories.drawing
      }
    };
    s.people = {
      enabled: !!s.people.enabled,
      sensitivity: clamp(Number(s.people.sensitivity) || 0.55, 0.2, 0.95)
    };
    const sources = isPlainObject(s.keywords.sources) ? s.keywords.sources : {};
    const presets = Array.isArray(s.keywords.presets)
      ? s.keywords.presets.filter((key) => typeof key === "string" && PRESETS[key])
      : [];
    const custom = (Array.isArray(s.keywords.custom) ? s.keywords.custom : [])
      .filter((word) => typeof word === "string")
      .map((word) => word.trim().toLowerCase())
      .filter((word) => word.length > 0 && word.length <= 64)
      .slice(0, 200);
    s.keywords = {
      enabled: !!s.keywords.enabled,
      presets: [...new Set(presets)],
      custom: [...new Set(custom)],
      sources: {
        alt: sources.alt !== false,
        url: sources.url !== false,
        context: sources.context !== false
      }
    };
    s.safe = {
      enabled: !!s.safe.enabled,
      pin: typeof s.safe.pin === "string" ? s.safe.pin : null,
      salt: typeof s.safe.salt === "string" ? s.safe.salt : null,
      revealUntil: Number(s.safe.revealUntil) || 0,
      iterations: Number(s.safe.iterations) || 150000
    };
    if (!isPlainObject(s.profiles)) s.profiles = {};
    for (const key of ["minAI","seconds","focusUntil"]) {
      if (!Number.isFinite(s[key])) s[key] = DEFAULT_SETTINGS[key];
    }
    s.sites = {};
    if (isPlainObject(raw.sites)) {
      for (const [host, rule] of Object.entries(raw.sites)) {
        if (!host || host.length > 253 || !isPlainObject(rule)) continue;
        s.sites[host.toLowerCase()] = { enabled: rule.enabled !== false };
      }
    }
    return s;
  }

  function resolve(input, host, now = new Date()) {
    let s = normalizeSettings(input);
    const time = now.toTimeString().slice(0,5);
    const scheduled = s.start < s.end ? time >= s.start && time < s.end :
      s.start !== s.end && (time >= s.start || time < s.end);
    let profile = Object.hasOwn(s.profiles,host) ? s.profiles[host] : s.profile;
    if (scheduled && s.scheduled !== "none") profile = s.scheduled;
    if (s.focusUntil > now.getTime()) profile = "focus";
    if (s.safe.enabled) profile = "family";
    if (profile !== "custom" && !s.safe.enabled) {
      s = applyLevel(s, ["focus","reading"].includes(profile) ? "everything" : "suggestive");
      if (["family","strict"].includes(profile)) {
        s.shieldFirst = s.strictFailure = s.filters.small = true;
        s.minAI = 48;
        s.nsfw.sensitivity = "strict";
        if (profile === "family") s.keywords.presets = Object.keys(PRESETS);
        s.skin.ratio = 0.35;
        s.reveal = false;
      }
      if (profile === "focus") s.hideShorts = s.hideFeeds = true;
      if (profile === "reading") s.filters.small = false;
    }
    if (s.performance === "keywords" && !s.safe.enabled && !["strict","family"].includes(profile)) {
      s.nsfw.enabled = s.people.enabled = s.skin.enabled = false;
    }
    if (s.safe.enabled) {
      s.strictFailure = s.posters = true;
      s.level = "suggestive";
      s.nsfw.enabled = true;
      s.nsfw.sensitivity = "strict";
      s.nsfw.categories = { porn: true, sexy: true, hentai: true, drawing: true };
      s.skin = { enabled: true, ratio: Math.min(s.skin.ratio, 0.38) };
      s.keywords.enabled = true;
      s.keywords.presets = Object.keys(PRESETS);
      s.keywords.sources = { alt: true, url: true, context: true };
      s.reveal = false;
      s.filters = { images: true, backgrounds: true, videos: true, small: true };
      s.shieldFirst = true;
    }

    const safe = s.safe.enabled;
    const siteRule = host ? s.sites[String(host).toLowerCase()] : null;
    const siteEnabled = !siteRule || siteRule.enabled !== false;
    const enabled = safe ? true : s.enabled && siteEnabled;
    const thresholds = SENSITIVITY[s.nsfw.sensitivity];
    return {
      enabled,
      safe,
      reveal: safe ? s.safe.revealUntil > now.getTime() : s.reveal,
      level: s.level,
      cover: {
        style: safe ? DEFAULT_COVER : s.cover.style,
        custom: s.cover.custom
      },
      hideAll: s.hideAll,
      shieldFirst: s.shieldFirst && (s.nsfw.enabled || s.people.enabled || s.skin.enabled),
      profile, gesture:s.gesture, seconds:safe ? 10 : s.seconds, hideOnLeave:!!s.hideOnLeave, autoHide:safe || s.autoHide,
      hideFeeds:s.hideFeeds, hideShorts:s.hideShorts, posters:s.posters,
      strictFailure:s.strictFailure || safe, performance:s.performance,
      siteEnabled,
      filters: s.filters,
      minSize: s.filters.small ? 24 : 48,
      aiMinSize: safe ? 24 : s.performance === "eco" ? 180 : s.performance === "maximum" ? 24 : Math.max(24,s.minAI),
      nsfw: {
        enabled: s.nsfw.enabled,
        categories: s.nsfw.categories,
        thresholds
      },
      skin: {
        enabled: s.skin.enabled && s.nsfw.enabled,
        ratio: s.skin.ratio
      },
      people: {
        enabled: safe ? false : s.people.enabled,
        threshold: safe ? thresholds.people : s.people.sensitivity
      },
      keywords: {
        enabled: s.keywords.enabled,
        presets: s.keywords.presets,
        custom: s.keywords.custom,
        sources: s.keywords.sources
      }
    };
  }

  function applyLevel(settings, level) {
    const plan = LEVELS[level];
    if (!plan) return settings;
    const next = clone(settings);
    for (const [path, value] of Object.entries(plan.apply())) {
      const keys = path.split(".");
      let cursor = next;
      for (const key of keys.slice(0, -1)) cursor = cursor[key];
      cursor[keys[keys.length - 1]] = value;
    }
    next.level = level;
    next.profile = "custom";
    return normalizeSettings(next);
  }

  function deriveLevel(s) {
    if (s.hideAll) return "everything";
    if (!s.enabled && !s.safe.enabled) return "off";
    const suggestive = s.nsfw.enabled && s.nsfw.categories.sexy;
    if (!s.nsfw.enabled && !s.keywords.enabled && !s.skin.enabled) return "off";
    return suggestive ? "suggestive" : "explicit";
  }

  function presetTerms(presets) {
    const out = [];
    for (const key of presets) {
      for (const term of PRESETS[key] || []) out.push({ term, preset: key });
    }
    return out;
  }

  function siteHost(url) {
    try {
      const { hostname, protocol } = new URL(url);
      if (!/^https?:$/.test(protocol)) return "";
      return hostname.toLowerCase();
    } catch {
      return "";
    }
  }

  async function hashPin(pin, saltB64, iterations) {
    const enc = new TextEncoder();
    const salt = Uint8Array.from(atob(saltB64), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("raw", enc.encode(pin), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", hash: "SHA-256", salt, iterations: iterations || 150000 },
      key,
      256
    );
    return btoa(String.fromCharCode(...new Uint8Array(bits)));
  }

  function makeSalt() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    return btoa(String.fromCharCode(...bytes));
  }

  globalThis.NoPeekCore = {
    DEFAULT_SETTINGS,
    DEFAULT_COVER,
    LEVELS,
    SENSITIVITY,
    COVER_STYLES, coverFill, coverFit, mark,
    PRESETS,
    normalizeSettings,
    deepMerge,
    resolve,
    applyLevel,
    deriveLevel,
    presetTerms,
    siteHost,
    hashPin,
    makeSalt,
    clone
  };
})();
