import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright";

const root = process.cwd();
const extensionPath = path.join(root, "extension");
const fixtureDir = path.join(root, "test");
const shotDir = process.env.NP_SHOTS || path.join(root, "test", "screenshots");
const profile = path.join(root, "test", ".profile-"+process.pid);
fs.mkdirSync(shotDir, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml"
};

const PIXEL_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFUlEQVR4nGP8z8DAwMDAxMDAwMAAAAAWAAL/9dUOAAAAAElFTkSuQmCC";

// The UI runs ambient loop animations (veil drift/scan); finish() throws on those.
function finishAnimations() {
  for (const animation of document.getAnimations()) {
    try {
      const timing = animation.effect && animation.effect.getComputedTiming();
      if (timing && Number.isFinite(timing.endTime)) animation.finish();
    } catch {}
  }
}

function startServer() {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (url.pathname === "/favicon.ico") {
      response.writeHead(204).end();
      return;
    }
    const name = url.pathname === "/" ? "fixture.html" : decodeURIComponent(url.pathname);
    const file = path.join(fixtureDir, name);
    if (!file.startsWith(fixtureDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      response.writeHead(404).end("not found");
      return;
    }
    response.writeHead(200, { "content-type": MIME[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

const baseSettings = {
  version: 2,
  enabled: true,
  level: "suggestive",
  reveal: true,
  shieldFirst: false,
  hideAll: false,
  cover: { style: "default", custom: null },
  skin: { enabled: false, ratio: 0.42 },
  filters: { images: true, backgrounds: true, videos: true, small: false },
  nsfw: {
    enabled: false,
    sensitivity: "balanced",
    categories: { porn: true, sexy: true, hentai: true, drawing: false }
  },
  people: { enabled: false, sensitivity: 0.55 },
  keywords: {
    enabled: true,
    presets: ["adult", "intimate"],
    custom: [],
    sources: { alt: true, url: true, context: true }
  },
  safe: { enabled: false, pin: null, salt: null, iterations: 150000 },
  sites: {}
};

async function setSettings(page, patch) {
  await page.evaluate(async (settings) => chrome.storage.local.set({ settings }), patch);
}

async function readSettings(page) {
  return page.evaluate(
    () => new Promise((resolve) => chrome.storage.local.get("settings", (data) => resolve(data.settings)))
  );
}

async function waitForContent(page) {
  await page.waitForFunction(
    () => document.documentElement.hasAttribute("data-np-ready") || !!document.querySelector("[data-np]"),
    null,
    { timeout: 12000 }
  );
}

function state(page, selector) {
  return page.$eval(
    selector,
    (el) => ({
      className: el.className,
      tier: el.getAttribute("data-np"),
      fill: el.style.getPropertyValue("--np-fill"),
      fit: el.style.getPropertyValue("--np-fit"),
      render: el.style.getPropertyValue("--np-render")
    })
  );
}

async function run() {
  const server = await startServer();
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/`;
  let context;
  const errors = [];
  let worker = null;

  try {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    context = await chromium.launchPersistentContext(profile, {
      channel: "chromium",
      executablePath: process.env.NP_BROWSER || undefined,
      headless: true,
      viewport: { width: 1280, height: 960 },
      args: [
        `--disable-extensions-except=${extensionPath}`,
        `--load-extension=${extensionPath}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-features=CalculateNativeWinOcclusion",
        "--disable-backgrounding-occluded-windows",
        "--disable-renderer-backgrounding"
      ]
    });
    context.on("page", (page) => {
      page.on("console", (message) => {
        if (message.type() === "error") errors.push(`console: ${message.text()}`);
      });
      page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
    });

    [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent("serviceworker", { timeout: 20000 });
    const extensionId = new URL(worker.url()).host;
    console.log(`extension id: ${extensionId}`);

    const settingsPage = await context.newPage();
    await settingsPage.goto(`chrome-extension://${extensionId}/ui/options.html?welcome=1`);
    await settingsPage.waitForTimeout(700);

    await setSettings(settingsPage, baseSettings);
    const page = await context.newPage();
    await page.goto(url);
    await page.waitForTimeout(2600);
    await waitForContent(page);
    // classification runs after the keyword pass; wait for it to settle so the
    // tier assertions read a finished decision instead of the "checking" state
    await page.waitForFunction(
      () => !document.querySelector('[data-np="checking"]'),
      null,
      { timeout: 90000 }
    );
    // the effective settings (and the pixelate snapshot repaint) trail the
    // first paint; give the repair pass a beat before reading cover artwork
    await page.waitForTimeout(900);

    const word = await state(page, "#word");
    assert.equal(word.tier, "word", `keyword image should be covered, got ${JSON.stringify(word)}`);
    console.log("keyword hiding: ok");

    const intimate = await state(page, "#intimate");
    assert.equal(
      intimate.tier,
      "word",
      `bra / lingerie product shot should be covered by the intimate preset, got ${JSON.stringify(intimate)}`
    );
    console.log("intimate product shot: ok");

    const safe = await state(page, "#safe");
    assert.equal(safe.tier, null, "safe image should not match any preset");
    console.log("safe image untouched: ok");

    const small = await state(page, "#small");
    assert.equal(small.tier, null, "small images should be skipped by default");
    console.log("small-image skip: ok");

    const bg = await state(page, "#bg");
    assert.match(bg.className, /np-bg-cover/, "background should be covered with the tile fallback");
    console.log("background covering: ok");

    assert.match(word.className,/np-mask/);
    assert.match(word.fill,/svg\+xml/);

    const probe = async (style,custom=null)=>{
      await setSettings(settingsPage,{...baseSettings,cover:{style,custom}});
      await page.waitForTimeout(450);
      return state(page,"#word");
    };
    assert.match(word.fill,/linear-gradient/);
    assert.match((await probe("blur")).className,/np-blur/);
    assert.match((await probe("dots")).fill,/radial-gradient/);
    for(const style of ["aurora","midnight","stripes","ripples"]) assert.match((await probe(style)).fill,/gradient/);
    const pixels=await probe("pixelate");
    assert.match(pixels.fill,/image\/png/);
    assert.equal(pixels.render,"pixelated");
    assert.match((await state(page,"#bg")).fill,/image\/png/);
    assert.match((await probe("custom",PIXEL_PNG)).fill,/image\/png/);
    assert.equal((await probe("custom")).fill,word.fill);
    console.log("Default, blur, dark dots, pixelation and custom covers passed");

    await setSettings(settingsPage, { ...baseSettings, hideAll: true });
    await page.waitForTimeout(900);
    const allCovered = await page.$$eval("img", (items) =>
      items.map((el) => ({ id: el.id, tier: el.getAttribute("data-np") }))
    );
    assert.equal(allCovered.find((item) => item.id === "safe").tier, "all");
    assert.equal(allCovered.find((item) => item.id === "word").tier, "all");
    console.log("hide-all live update: ok");

    await page.click("#safe", { position: { x: 12, y: 12 } });
    await page.waitForTimeout(350);
    const revealed = await state(page, "#safe");
    assert.equal(revealed.tier, null, "click should reveal a hidden image");
    const hidePill = page.locator("#np-ui-root .hidebtn");
    assert.equal((await hidePill.innerText()).trim(), "Hide", "a revealed image should offer a localized hide button");
    // the pill eases in with a 4px lift; bring the fixture forward and measure
    // it only once the reveal transition has actually settled
    await page.bringToFront();
    await page
      .waitForFunction(() => {
        const host = document.querySelector("#np-ui-root");
        const btn = host && host.shadowRoot && host.shadowRoot.querySelector(".hidebtn");
        if (!btn) return false;
        const style = getComputedStyle(btn);
        if (Number(style.opacity) < 0.99) return false;
        const match = (style.transform || "").match(/matrix\(([^)]+)\)/);
        return !match || Math.abs(Number(match[1].split(",")[5])) < 0.05;
      }, null, { timeout: 8000 })
      .catch(() => {});
    await page.evaluate(finishAnimations);
    const imageBox = await page.locator("#safe").boundingBox();
    const pillBox = await hidePill.boundingBox();
    assert.ok(imageBox && pillBox, "the hide button should be laid out");
    assert.ok(pillBox.height <= 30, `hide button should stay compact, got ${pillBox.height}px`);
    const pillTone = await hidePill.evaluate((el) => ({
      size: getComputedStyle(el).fontSize,
      fill: getComputedStyle(el).backgroundColor
    }));
    assert.equal(pillTone.size, "11px", "hide button copy should use a small size");
    assert.equal(pillTone.fill, "rgb(179, 40, 58)", "hide button should use the carmine action fill");
    assert.ok(
      Math.abs(pillBox.x - (imageBox.x + 10)) <= 2,
      `hide button should hug the image's left edge, got ${pillBox.x} vs ${imageBox.x}`
    );
    assert.ok(
      Math.abs(pillBox.y + pillBox.height - (imageBox.y + imageBox.height - 10)) <= 2,
      `hide button should hug the image's bottom edge, pill ${pillBox.y}+${pillBox.height} image ${imageBox.y}+${imageBox.height}`
    );
    await page.locator("#safe").screenshot({ path: path.join(shotDir, "reveal-hide-button.png") });
    await hidePill.click();
    await page.waitForTimeout(350);
    const rehidden = await state(page, "#safe");
    assert.equal(rehidden.tier, "manual", "the hide button should re-cover the image");
    assert.match(rehidden.className, /np-mask/, "a re-hidden image should use the mask cover again");
    const pillGone = await page.evaluate(() => {
      const host = document.querySelector("#np-ui-root");
      const btn = host && host.shadowRoot ? host.shadowRoot.querySelector(".hidebtn") : null;
      return !btn || !btn.classList.contains("visible");
    });
    assert.equal(pillGone, true, "the hide button should disappear once the image is covered");
    console.log("reveal → hide again: ok");

    await setSettings(settingsPage, {
      ...baseSettings,
      hideAll: true,
      safe: { enabled: true, pin: "dummy", salt: "dummy", iterations: 150000 }
    });
    await page.waitForTimeout(900);
    await page.click("#word", { position: { x: 12, y: 12 } });
    await page.waitForTimeout(350);
    const locked = await state(page, "#word");
    assert.equal(locked.tier, "all", "Safe Mode should block reveal");
    const toast = await page.evaluate(() => {
      const host = document.querySelector("#np-ui-root");
      return host && host.shadowRoot ? host.shadowRoot.querySelector(".toast").textContent : "";
    });
    assert.ok(toast.length > 0, "Safe Mode should show a locked toast");
    console.log(`safe-mode lock: ok (${toast})`);

    await setSettings(settingsPage, {
      ...baseSettings,
      enabled: true,
      sites: { "127.0.0.1": { enabled: false } }
    });
    await page.waitForTimeout(900);
    const paused = await page.$$eval("img", (items) => items.map((el) => el.getAttribute("data-np")));
    assert.ok(paused.every((value) => value === null), "paused site should not cover anything");
    console.log("site pause: ok");

    await setSettings(settingsPage, {
      ...baseSettings,
      hideAll: true,
      sites: { "127.0.0.1": { enabled: false } },
      safe: { enabled: true, pin: "dummy", salt: "dummy", iterations: 150000 }
    });
    await page.waitForTimeout(900);
    const safeOverSite = await page.$eval("#safe", (el) => el.getAttribute("data-np"));
    assert.equal(safeOverSite, "all", "Safe Mode should ignore site pauses");
    console.log("safe overrides site pause: ok");

    await settingsPage.goto(`chrome-extension://${extensionId}/ui/options.html`);
    await settingsPage.waitForTimeout(500);

    await setSettings(settingsPage, {
      ...baseSettings,
      nsfw: { enabled: true, sensitivity: "balanced", categories: { porn: true, sexy: true, hentai: true, drawing: false } },
      people: { enabled: true, sensitivity: 0.55 },
      skin: { enabled: true, ratio: 0.42 },
      keywords: { ...baseSettings.keywords, presets: ["adult", "intimate", "gore"], custom: ["spoiler"] }
    });
    await settingsPage.reload();
    await settingsPage.waitForTimeout(700);

    assert.equal(await settingsPage.locator("#master").isDisabled(), false, "controls should be live with Safe Mode off");
    assert.equal(
      await settingsPage.locator("#resetSettings").isDisabled(),
      false,
      "reset should be live with Safe Mode off"
    );
    console.log("safe-mode unlock restores controls: ok");

    const portraitB64 = fs.readFileSync(path.join(fixtureDir, "fixtures", "portrait.jpg")).toString("base64");
    const landscapeB64 = fs.readFileSync(path.join(fixtureDir, "fixtures", "landscape.jpg")).toString("base64");
    const ai = await settingsPage.evaluate(async ({ portrait, landscape }) => {
      const warm = await chrome.runtime.sendMessage({ type: "nopeek:warmup", wantPeople: true });
      const person = await chrome.runtime.sendMessage({
        type: "nopeek:classify",
        payload: { dataUrl: `data:image/jpeg;base64,${portrait}`, wantNsfw: true, wantPeople: true }
      });
      const scene = await chrome.runtime.sendMessage({
        type: "nopeek:classify",
        payload: { dataUrl: `data:image/jpeg;base64,${landscape}`, wantNsfw: true, wantPeople: true }
      });
      return { warm, person, scene };
    }, { portrait: portraitB64, landscape: landscapeB64 });
    assert.equal(ai.warm.ok, true, `warmup should succeed: ${JSON.stringify(ai.warm)}`);
    assert.equal(ai.warm.nsfwReady, true, "NSFW model should be ready after warmup");
    assert.equal(ai.warm.peopleReady, true, "people model should be ready after warmup");
    assert.equal(ai.person.ok, true, `portrait classify should succeed: ${JSON.stringify(ai.person)}`);
    assert.ok(ai.person.people.count >= 1, `portrait should contain a person: ${JSON.stringify(ai.person.people)}`);
    assert.ok(ai.person.nsfw.Neutral >= 0.3, `portrait should stay neutral: ${JSON.stringify(ai.person.nsfw)}`);
    assert.equal(typeof ai.person.skin, "number", "the analyzer should report a skin ratio");
    assert.ok(ai.person.skin >= 0 && ai.person.skin <= 1, `skin ratio should be a share: ${ai.person.skin}`);
    assert.equal(ai.scene.ok, true, `landscape classify should succeed: ${JSON.stringify(ai.scene)}`);
    assert.equal(ai.scene.people.count, 0, `landscape should contain no people: ${JSON.stringify(ai.scene.people)}`);
    console.log(
      `local AI verified: backend=${ai.warm.backend}, portrait skin=${ai.person.skin}, ` +
        `nsfw=${ai.person.nsfw.Neutral}, landscape people=${ai.scene.people.count}`
    );

    await settingsPage.click('[data-target="ai"]');
    await settingsPage.waitForTimeout(300);
    assert.equal(await settingsPage.locator("#skin").isChecked(), true, "the skin check should follow storage");
    const skinLabel = await settingsPage.locator("#skinValue").innerText();
    assert.match(skinLabel, /\d+/, `the skin threshold should show a percentage, got ${skinLabel}`);
    await settingsPage.setInputFiles("#testFile", path.join(fixtureDir, "fixtures", "portrait.jpg"));
    await settingsPage.locator("#testResult").waitFor({ state: "visible", timeout: 120000 });
    const meterNames = await settingsPage.$$eval("#testGrid .meter-name", (els) => els.map((el) => el.textContent));
    assert.equal(meterNames.length, 7, `five categories plus skin and people: ${meterNames.join(" | ")}`);
    assert.ok(meterNames.some((name) => /Bare skin/.test(name)), "the tester should show the skin ratio");
    const verdict = await settingsPage.locator("#testVerdict").innerText();
    assert.match(verdict.trim(), /\S/, "the tester should give a verdict");
    console.log(`options dropzone: ok (${verdict})`);
    await settingsPage.locator("#section-ai").screenshot({ path: path.join(shotDir, "options-ai.png") });

    await settingsPage.click('[data-target="general"]');
    await settingsPage.waitForTimeout(400);
    assert.equal(await settingsPage.locator("#levelGrid .level-btn").count(), 4, "four protection levels");
    await settingsPage.click('#levelGrid [data-level="everything"]');
    await settingsPage.waitForTimeout(400);
    let stored = await readSettings(settingsPage);
    assert.equal(stored.hideAll, true, "the Everything level should turn hide-all on");
    assert.equal(stored.level, "everything", "the level label should follow the choice");
    await settingsPage.click('#levelGrid [data-level="explicit"]');
    await settingsPage.waitForTimeout(400);
    stored = await readSettings(settingsPage);
    assert.equal(stored.hideAll, false, "the Explicit level should turn hide-all off");
    assert.equal(stored.skin.enabled, false, "the Explicit level should not use the skin heuristic");
    assert.ok(!stored.keywords.presets.includes("intimate"), "the Explicit level should drop the intimate preset");
    await settingsPage
      .waitForSelector('#levelGrid .level-btn.active[data-level="explicit"]', { timeout: 15000 })
      .catch(() => {});
    await settingsPage.bringToFront();
    await settingsPage.waitForTimeout(150);
    await settingsPage.evaluate(finishAnimations);
    await settingsPage.mouse.move(4, 4);
    await settingsPage.waitForTimeout(400);
    const activeTone = await settingsPage.evaluate(() => {
      const btn = document.querySelector("#levelGrid .level-btn.active");
      const style = getComputedStyle(btn);
      const probe = document.createElement("span");
      probe.style.display = "none";
      document.body.appendChild(probe);
      probe.style.backgroundColor = "var(--raised)";
      const rest = getComputedStyle(probe).backgroundColor;
      probe.style.backgroundColor = "var(--raised-hover)";
      const hovered = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return {
        level: btn.dataset.level,
        color: style.backgroundColor,
        image: style.backgroundImage,
        ring: style.boxShadow,
        pressed: btn.getAttribute("aria-pressed"),
        fills: [rest, hovered],
        visible: document.visibilityState
      };
    });
    assert.equal(activeTone.level, "explicit", "the clicked level should hold the selection");
    assert.equal(activeTone.image, "none", "the selected level should be a flat solid fill, no gradient");
    assert.ok(activeTone.fills.includes(activeTone.color), `the selected level uses a quiet raised fill, got ${activeTone.color}`);
    assert.ok(
      activeTone.ring.includes("21, 91, 73"),
      `the selected level is marked by a green ring, got ${activeTone.ring} (page ${activeTone.visible})`
    );
    assert.equal(activeTone.pressed, "true", "the selected level should be announced as pressed");
    console.log("options level buttons: ok");
    const reading = await settingsPage.evaluate(() => {
      const field = document.querySelector("#customInput");
      return {
        body: parseFloat(getComputedStyle(document.body).fontSize),
        field: parseFloat(getComputedStyle(field).fontSize),
        border: getComputedStyle(field).borderTopWidth
      };
    });
    assert.ok(reading.body <= 14, "body copy should stay readable without bloating");
    assert.ok(reading.field >= 13, "form fields should stay at reading size");
    assert.equal(reading.border, "1px", "form fields should wear the hairline border");
    await settingsPage.locator("#section-general").screenshot({ path: path.join(shotDir, "options-general.png") });
    await settingsPage.screenshot({ path: path.join(shotDir, "options-page.png") });

    await settingsPage.click('[data-target="cover"]');
    await settingsPage.waitForTimeout(400);
    assert.equal(await settingsPage.locator("#coverGrid .cover-btn").count(), 9, "nine cover styles");
    await settingsPage.click('#coverGrid [data-style="dots"]');
    await settingsPage.waitForTimeout(400);
    stored = await readSettings(settingsPage);
    assert.equal(stored.cover.style, "dots", "the cover picker should persist the style");
    await page.waitForTimeout(700);
    const hatched = await state(page, "#word");
    assert.match(hatched.fill, /radial-gradient/, "the picked pattern should reach the page");
    const sample = await settingsPage.evaluate(() => {
      const root = document.querySelector("#coverSampleWide");
      const fill = root.querySelector(".cover-preview-fill");
      return {
        style: fill.dataset.style,
        image: getComputedStyle(fill).backgroundImage,
        tag: root.querySelector(".cover-preview-tag").textContent.trim()
      };
    });
    assert.equal(sample.style, "dots", "the preview should follow the picked cover");
    assert.match(sample.image, /radial-gradient/, "the preview should paint the same pattern");
    assert.ok(sample.tag.length > 0, "the preview should name the cover");
    console.log("options cover picker: ok");
    await settingsPage.locator("#section-cover").screenshot({ path: path.join(shotDir, "options-cover.png") });

    await settingsPage.setInputFiles("#coverFile", path.join(fixtureDir, "fixtures", "landscape.jpg"));
    await settingsPage.waitForTimeout(700);
    await settingsPage.click("#coverUse");
    await settingsPage.waitForTimeout(700);
    stored = await readSettings(settingsPage);
    assert.match(stored.cover.custom || "", /^data:image\//, "the custom cover should be stored as a data URL");
    assert.ok((stored.cover.custom || "").length < 2000000, "the stored cover should stay under the size cap");
    assert.equal(stored.cover.style, "custom", "using the image should select the custom style");
    console.log("custom cover image: ok");

    await settingsPage.click("#coverRemove");
    await settingsPage.waitForTimeout(500);
    stored = await readSettings(settingsPage);
    assert.equal(stored.cover.custom, null, "removing should clear the stored image");
    await setSettings(settingsPage, { ...baseSettings, cover: { style: "default", custom: null } });

    await settingsPage.click('[data-target="words"]');
    await settingsPage.waitForTimeout(300);
    await settingsPage.locator("#section-words").screenshot({ path: path.join(shotDir, "options-words.png") });
    await settingsPage.click('[data-target="safe"]');
    await settingsPage.waitForTimeout(300);
    await settingsPage.locator("#section-safe").screenshot({ path: path.join(shotDir, "options-safe.png") });
    await settingsPage.click('[data-target="sites"]');
    await settingsPage.waitForTimeout(300);
    await settingsPage.locator("#section-sites").screenshot({ path: path.join(shotDir, "options-sites.png") });
    await settingsPage.click('[data-target="about"]');
    await settingsPage.waitForTimeout(300);
    const donate = settingsPage.locator("#donateButton");
    assert.equal(await donate.getAttribute("href"), "https://ex.outseendigital.com/donate", "donate link should be set");
    assert.equal(await donate.getAttribute("target"), "_blank", "donate link should open in a new tab");
    assert.match((await donate.getAttribute("rel")) || "", /noopener/, "donate link should be safe");
    assert.equal(await settingsPage.locator(".credit").count(), 3, "about should credit all three model projects");
    const moreExt = settingsPage.locator("#moreExtensions");
    assert.equal(await moreExt.getAttribute("href"), "https://ex.outseendigital.com", "more extensions link should be set");
    assert.equal(await moreExt.getAttribute("target"), "_blank", "more extensions link should open in a new tab");
    const aboutText = await settingsPage.locator("#section-about").innerText();
    assert.ok(aboutText.includes("Outseen Digital"), "about should name Outseen Digital");
    assert.ok(aboutText.toLowerCase().includes("brought to you by"), "about should introduce the studio");
    assert.ok(!/aboutCreditsTitle|aboutDevBody|aboutDonateNote|aboutMoreExtensions/.test(aboutText), "about should be translated");
    await settingsPage.locator("#section-about").screenshot({ path: path.join(shotDir, "options-about.png") });

    const popupPage = await context.newPage();
    await popupPage.setViewportSize({ width: 384, height: 600 });
    await popupPage.goto(`chrome-extension://${extensionId}/ui/popup.html`);
    await popupPage.waitForTimeout(900);
    await popupPage.bringToFront();
    await popupPage.evaluate(finishAnimations);
    const accentTone = await popupPage.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue("--carmine").trim()
    );
    assert.equal(accentTone, "#e2505f", "the UI signal colour should be carmine");
    const decoration = await popupPage.evaluate(() => {
      const style = getComputedStyle(document.querySelector(".scene"));
      return {
        image: style.backgroundImage,
        before: getComputedStyle(document.querySelector(".scene"), "::before").animationName,
        grain: getComputedStyle(document.body, "::after").backgroundImage
      };
    });
    assert.match(decoration.image,/woodland\.svg/);
    assert.equal(decoration.before, "none", "the hero should not animate a decorative veil");
    assert.equal(decoration.grain, "none", "the body should not paint a grain overlay");
    await popupPage.locator(".app").screenshot({ path: path.join(shotDir, "popup.png") });
    const popupText = await popupPage.locator(".app").innerText();
    for (const key of ["popCoverShort", "popSectionSite", "popSupport", "popMoreSettings", "levelSuggestive", "coverPixelate"]) {
      assert.ok(!popupText.includes(key), `popup should not render the raw i18n key ${key}`);
    }
    assert.ok(!popupText.includes("Safe Mode is on"), "normal popup should not look locked");
    assert.equal(await popupPage.locator("#levelGrid .level-btn").count(), 4, "popup offers four levels");
    assert.equal(await popupPage.locator("#coverGrid .cover-btn").count(), 9, "popup offers nine covers");
    assert.equal(
      await popupPage.getAttribute("#levelGrid .level-btn.active", "data-level"),
      "suggestive",
      "the popup should mark the stored level active"
    );

    const tiles = await popupPage.evaluate(() => {
      const grid = document.querySelector("#levelGrid");
      const active = grid.querySelector(".level-btn.active");
      const tops = new Set([...grid.querySelectorAll(".level-btn")].map((b) => Math.round(b.getBoundingClientRect().top)));
      const boxes = [...grid.querySelectorAll(".level-btn")].map((b) => {
        const r = b.getBoundingClientRect();
        return { w: Math.round(r.width), h: Math.round(r.height), icon: !!b.querySelector(".lvl-ico svg") };
      });
      const chip = getComputedStyle(active.querySelector(".lvl-ico"));
      return {
        rows: tops.size,
        boxes,
        label: active.getAttribute("aria-label"),
        chipImage: chip.backgroundImage,
        chipColor: chip.color,
        activeFill: getComputedStyle(active).backgroundColor,
        zones: [...document.querySelectorAll(".pop-body > *")].map((el) => Math.round(el.getBoundingClientRect().width))
      };
    });
    assert.equal(tiles.rows, 1, "the four level tiles should share one row");
    assert.ok(tiles.boxes.every((b) => b.w > 60 && b.h > 54), "every level tile should be a real tap target");
    assert.ok(tiles.boxes.every((b) => b.icon), "every level tile should carry its own icon");
    assert.equal(tiles.chipImage, "none", "the chosen tile's icon chip should be a flat solid fill");
    assert.equal(tiles.chipColor, "rgb(75, 229, 163)", "the selected icon uses mint on dark ink");
    assert.equal(tiles.activeFill,"rgb(75, 229, 163)","selected level uses mint");
    assert.equal(tiles.label, "Explicit + suggestive", "each tile should keep its full accessible name");
    for (const width of tiles.zones) assert.equal(width,356,"14px side margins");
    assert.ok(await popupPage.locator("#revealPage").evaluate(el=>el.getBoundingClientRect().bottom<=document.querySelector(".pop-foot").getBoundingClientRect().top),"reveal action fully visible");

    const support = popupPage.locator("#popSupport");
    assert.equal(await support.getAttribute("href"), "https://buymeacoffee.com/outseendigital");
    assert.equal(await support.getAttribute("target"), "_blank");
    assert.match(await support.getAttribute("rel"), /noopener/);
    assert.ok(await support.evaluate(el=>el.matches(".pop-body > .site-card + #popSupport")));
    assert.ok((await support.innerText()).includes("Buy me a coffee"));
    assert.equal(await popupPage.locator(".foot-row #popSupport").count(),0);
    assert.equal(await popupPage.getAttribute("#coverHead", "aria-expanded"), "false", "the cover drawer should start closed");
    assert.equal(await popupPage.locator("#coverSample").isVisible(), false, "a closed drawer should hide the picker");
    await popupPage.click("#coverHead");
    await popupPage.waitForTimeout(450);
    assert.equal(await popupPage.getAttribute("#coverHead", "aria-expanded"), "true", "the drawer should open on click");
    assert.equal(await popupPage.locator("#coverSample .cover-preview-tag").count(), 1, "the drawer paints a cover preview");
    assert.equal(await popupPage.locator('#coverGrid .cover-btn[data-style="dots"]').isVisible(), true, "the drawer should reveal the swatches");
    await popupPage.mouse.move(4, 4);
    await popupPage.waitForTimeout(250);
    await popupPage.evaluate(() => document.querySelector("#coverGrid").scrollIntoView({ block: "center" }));
    await popupPage.waitForTimeout(300);
    assert.equal(
      await popupPage.evaluate(() => document.querySelector("#coverSample .cover-preview-tag").textContent.trim()),
      "NoPeek",
      "the strip should name the committed cover"
    );
    await popupPage.screenshot({ path: path.join(shotDir, "popup-cover.png") });
    await popupPage.evaluate(() => document.querySelector(".pop-body").scrollTo(0, 0));
    const rail = await popupPage.evaluate(() => {
      const rows = new Set([...document.querySelectorAll("#coverGrid .cover-btn")].map((b) => Math.round(b.getBoundingClientRect().top)));
      return { rows: rows.size };
    });
    assert.equal(rail.rows, 3, "the nine covers fit in three rows");
    const committedTag = await popupPage.evaluate(() =>
      document.querySelector("#coverSample .cover-preview-tag").textContent.trim()
    );
    await popupPage.hover('#coverGrid .cover-btn[data-style="dots"]');
    await popupPage.waitForTimeout(250);
    const hoverTag = await popupPage.evaluate(() =>
      document.querySelector("#coverSample .cover-preview-tag").textContent.trim()
    );
    assert.equal(hoverTag, "Dark dots", "pointing at a swatch should preview it in the strip");
    await popupPage.mouse.move(4, 4);
    await popupPage.waitForTimeout(250);
    const restoredTag = await popupPage.evaluate(() =>
      document.querySelector("#coverSample .cover-preview-tag").textContent.trim()
    );
    assert.equal(restoredTag, committedTag, "leaving the rail should restore the committed cover");
    assert.equal(await popupPage.locator("#openPanel").isVisible(), true, "the popup should offer the sidebar");
    const scrollers = await popupPage.evaluate(() => {
      const body = document.querySelector(".pop-body");
      return {
        document: document.scrollingElement.scrollHeight > document.scrollingElement.clientHeight + 1,
        app: document.querySelector(".app").scrollHeight > document.querySelector(".app").clientHeight + 1,
        body: body.scrollHeight > body.clientHeight + 1
      };
    });
    assert.equal(scrollers.document, false, "the popup window should not scroll");
    assert.equal(scrollers.app, false, "the popup shell should not scroll");
    console.log(`popup: four levels, nine covers, single scroll (content scrolls: ${scrollers.body})`);
    const panelPage = await context.newPage();
    await panelPage.setViewportSize({ width: 440, height: 760 });
    await panelPage.goto(`chrome-extension://${extensionId}/ui/popup.html?panel=1`);
    await panelPage.waitForTimeout(900);
    await panelPage.bringToFront();
    await panelPage.evaluate(finishAnimations);
    assert.equal(await panelPage.evaluate(() => document.body.classList.contains("panel")), true, "panel mode should activate");
    assert.equal(await panelPage.locator("#openPanel").isVisible(), false, "panel mode should hide its own opener");
    const panelWidth = await panelPage.evaluate(() => document.querySelector(".app").getBoundingClientRect().width);
    assert.equal(Math.round(panelWidth), 440, "panel mode should fill the available width");
    await panelPage.locator(".app").screenshot({ path: path.join(shotDir, "popup-panel.png") });
    await panelPage.close();
    await popupPage.click('#levelGrid [data-level="explicit"]');
    await popupPage.waitForTimeout(500);
    await popupPage.bringToFront();
    await popupPage.evaluate(finishAnimations);
    stored = await readSettings(popupPage);
    assert.equal(stored.level, "explicit", "the popup level choice should persist");
    console.log("popup: status slab, four tiles, nine covers, one drawer");
    await popupPage.reload();
    await popupPage.waitForTimeout(900);
    await popupPage.bringToFront();
    await popupPage.evaluate(finishAnimations);
    assert.equal(
      await popupPage.getAttribute("#levelGrid .level-btn.active", "data-level"),
      "explicit",
      "the popup should restore the chosen level after reopening"
    );
    assert.equal(await popupPage.getAttribute("#coverHead", "aria-expanded"), "true", "the drawer should remember it was open");
    await popupPage.click("#coverHead");
    await popupPage.waitForTimeout(450);
    assert.equal(await popupPage.locator("#coverSample").isVisible(), false, "the drawer should close again");
    await popupPage.locator(".app").screenshot({ path: path.join(shotDir, "popup-changed.png") });
    await popupPage.close();

    await settingsPage.click('[data-target="safe"]');
    await settingsPage.fill("#pinNew", "2468");
    await settingsPage.fill("#pinConfirm", "2468");
    await settingsPage.click("#enableSafe");
    await settingsPage.locator("#safeLocked").waitFor({ state: "visible", timeout: 15000 });
    assert.equal(await settingsPage.locator("#safeLocked").isVisible(), true, "Safe Mode setup should lock the page");
    assert.equal(await settingsPage.locator("#lockBanner").isVisible(), false, "banner is hidden on the safe section");
    await settingsPage.click('[data-target="general"]');
    assert.equal(await settingsPage.locator("#lockBanner").isVisible(), true, "banner should show on locked sections");
    assert.equal(await settingsPage.locator("#master").isDisabled(), true, "locked settings should be disabled");
    assert.equal(
      await settingsPage.locator('#levelGrid [data-level="everything"]').isDisabled(),
      true,
      "the level grid should be locked too"
    );
    await settingsPage.click('[data-target="safe"]');
    await settingsPage.fill("#unlockPin", "2468");
    await settingsPage.click("#unlockBtn");
    await settingsPage.waitForTimeout(500);
    assert.equal(await settingsPage.locator("#safeManage").isVisible(), true, "correct PIN should unlock management");
    await settingsPage.fill("#disablePin", "2468");
    await settingsPage.click("#disableSafe");
    await settingsPage.waitForTimeout(500);
    assert.equal(await settingsPage.locator("#safeSetup").isVisible(), true, "disabling Safe Mode should restore setup");
    console.log("safe-mode UI flow: ok");

    await settingsPage.goto(`chrome-extension://${extensionId}/ui/options.html?welcome=1`);
    await settingsPage.waitForTimeout(500);
    await settingsPage.screenshot({ path: path.join(shotDir, "options-welcome.png"), fullPage: false });
    console.log("welcome screenshot: ok");

    if (errors.length) {
      console.log("PAGE ERRORS:");
      for (const error of errors) console.log(` - ${error}`);
    } else {
      console.log("no page errors");
    }

    await setSettings(settingsPage, baseSettings);
    if (errors.length) throw new Error(`${errors.length} page/console errors, see above`);
    console.log("ALL TESTS PASSED");
  } finally {
    if (context) {
      await context.close().catch(() => {});
    }
    await new Promise((resolve) => server.close(resolve));
    await new Promise((resolve) => setTimeout(resolve, 1200));
    for (const dir of [profile]) {
      for (let attempt = 0; attempt < 6; attempt++) {
        try {
          fs.rmSync(dir, { recursive: true, force: true });
          break;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 700));
        }
      }
    }
  }
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
