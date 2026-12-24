import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dir = resolve("dist/chromium-mobile");
const ctx = await chromium.launchPersistentContext("", {
  channel:"chromium", headless:true, executablePath:process.env.NP_BROWSER,
  hasTouch:true, isMobile:true, viewport:{width:360,height:740},
  args:["--disable-extensions-except="+dir,"--load-extension="+dir]
});
try {
  const worker=ctx.serviceWorkers()[0] || await ctx.waitForEvent("serviceworker");
  const popup=await ctx.newPage();
  const errors=[];
  popup.on("pageerror",e=>errors.push(e.message));
  await popup.goto(new URL("ui/popup.html",worker.url()).href);
  await popup.locator('#levelGrid [data-level="everything"]').tap();
  await popup.waitForSelector('#levelGrid .active[data-level="everything"]');
  assert(await popup.locator("#openPanel").isHidden());
  await popup.locator("#coverHead").tap();
  await popup.waitForSelector("#coverGrid .cover-btn");
  for(const width of [320,360,390,430]){
    await popup.setViewportSize({width,height:740});
    assert(await popup.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width));
  }
  const page=await ctx.newPage();
  await page.route("https://fixture.test/**",route=>route.fulfill({contentType:"text/html",
    body:'<!doctype html><meta name="viewport" content="width=device-width"><img width="250" height="200" src="data:image/jpeg;base64,'+readFileSync("test/fixtures/landscape.jpg","base64")+'">'}));
  await page.goto("https://fixture.test/gallery");
  await page.waitForSelector('img[data-np="all"]');
  await page.locator("img").tap();
  await page.waitForSelector("img:not([data-np])");
  await popup.bringToFront();
  const result=await popup.evaluate(dataUrl=>chrome.runtime.sendMessage({
    type:"nopeek:classify",payload:{dataUrl,wantNsfw:true}
  }),"data:image/jpeg;base64,"+readFileSync("test/fixtures/portrait.jpg","base64"));
  assert(result?.ok && result.nsfw.Neutral>0,JSON.stringify(result));
  assert.deepEqual(errors,[]);
  console.log("Chromium mobile emulation passed: compact popup, cover drawer, page tap and local inference");
} finally {await ctx.close()}
