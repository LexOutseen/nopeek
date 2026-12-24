import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const files = [
  "extension/background.js",
  "extension/content.js",
  "extension/ui/ui.js",
  "extension/ui/popup.js",
  "extension/ui/options.js",
  "extension/ui/popup.html",
  "extension/ui/options.html"
];

const coreSource = fs.readFileSync(path.join(root, "extension/lib/core.js"), "utf8");
const scoped = {};
new Function("globalThis", coreSource)(scoped);
const core = scoped.NoPeekCore;
if (!core) throw new Error("could not load NoPeekCore for key derivation");

const cap = (value) => value.charAt(0).toUpperCase() + value.slice(1);

// Keys built at runtime from core tables: msg(`cover${Cap(style)}`), msg(plan.label + "Hint"), msg(`popPreset${Cap(key)}`).
const dynamic = [
  ...Object.keys(core.PRESETS).map((key) => `popPreset${cap(key)}`),
  ...core.COVER_STYLES.map((style) => `cover${cap(style)}`),
  ...Object.values(core.LEVELS).flatMap((plan) => [
    plan.label,
    `${plan.label}Hint`,
    `${plan.label}Body`,
    `${plan.label}Short`
  ]),
  "labelPorn",
  "labelSexy",
  "labelHentai",
  "labelDrawing",
  "aiStrictHint",
  "aiBalancedHint",
  "aiRelaxedHint",
  "aiCatNeutral",
  "optGeneralLede",
  "optAILede",
  "optCoverLede",
  "optWordsLede",
  "optSafeLede",
  "optSitesLede",
  "optAboutLede",
  "coverNotImage",
  "coverTooLarge",
  "coverFailed"
];

const keys = new Set(dynamic);
const literal = [
  /(?:^|[^A-Za-z0-9_$])(?:msg|t)\("([A-Za-z0-9]+)"/g,
  /chrome\.i18n\.getMessage\("([A-Za-z0-9]+)"/g,
  /data-i18n(?:-placeholder|-title|-aria)?="([A-Za-z0-9]+)"/g
];

const allowed = /^(app|cmd|menu|reason|label|badge|toast|pop|opt|general|level|cover|ai|words|safe|sites|site|about|welcome|common|side)/;
for (const file of files) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  for (const pattern of literal) {
    for (const match of source.matchAll(pattern)) {
      if (allowed.test(match[1]) && match[1].length > 2) keys.add(match[1]);
    }
  }
}

const manifest = fs.readFileSync(path.join(root, "extension/manifest.json"), "utf8");
for (const match of manifest.matchAll(/__MSG_([A-Za-z0-9]+)__/g)) keys.add(match[1]);

const localeDir = path.join(root, "extension/_locales");
const locales = fs.readdirSync(localeDir).filter((name) => {
  return fs.statSync(path.join(localeDir, name)).isDirectory();
});

let failures = 0;
for (const locale of locales) {
  const file = path.join(localeDir, locale, "messages.json");
  if (!fs.existsSync(file)) {
    console.log(`MISSING FILE ${locale}`);
    failures++;
    continue;
  }
  const catalog = JSON.parse(fs.readFileSync(file, "utf8"));
  const missing = [...keys].filter((key) => !catalog[key]);
  const extra = Object.keys(catalog).filter((key) => !keys.has(key));
  console.log(`${locale}: ${Object.keys(catalog).length} keys, ${missing.length} missing, ${extra.length} extra`);
  if (missing.length) {
    console.log(`  missing: ${missing.join(", ")}`);
    failures++;
  }
  if (extra.length) console.log(`  extra: ${extra.join(", ")}`);
}
console.log(`\nrequired keys: ${keys.size}`);
process.exitCode = failures ? 1 : 0;
