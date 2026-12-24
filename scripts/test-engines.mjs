import { firefox, webkit } from "playwright";
import { readFileSync } from "node:fs";
import { resolve, sep } from "node:path";
import assert from "node:assert/strict";

// UI/engine checks with stub WebExtension services. Native installation is tested separately.
for (const engine of [firefox, webkit]) {
  const target = engine === firefox ? "firefox" : "safari";
  if (process.env.NP_TARGET && process.env.NP_TARGET !== target) continue;
  const dir = resolve("dist",target);
  const manifest = JSON.parse(readFileSync(dir+"/manifest.json"));
  const messages = JSON.parse(readFileSync(dir+"/_locales/en/messages.json"));
  const browser = await engine.launch({executablePath:process.env["NP_"+engine.name().toUpperCase()]});
  try {
    const page = await browser.newPage({hasTouch:true, viewport:{width:360,height:740}});
    const errors=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
    page.setDefaultTimeout(9000);
    await page.route("**/*",route=>{
      const url = new URL(route.request().url());
      if (url.origin !== "https://local.test") return route.abort();
      if (url.pathname === "/gallery") return route.fulfill({contentType:"text/html",
        body:'<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/content.css"><img width="220" height="160" src="/assets/brand.webp" alt="A spoiler"><script src="/lib/core.js"></script><script src="/content.js"></script>'});
      if (url.pathname === "/background.html") return route.fulfill({contentType:"text/html",
        body:'<!doctype html><body>'+manifest.background.scripts.map(s=>'<script src="/'+s+'"></script>').join("")});
      const path = resolve(dir,"."+url.pathname);
      if(!path.startsWith(dir+sep)) return route.abort();
      return route.fulfill({path});
    });
    await page.addInitScript(({manifest,messages})=>{
      const event={addListener(){}};
      const data=location.pathname==="/gallery"?{settings:{enabled:true,hideAll:true,gesture:"click",hideOnLeave:false}}:{};
      const local={get(key,cb){cb?.(data);return Promise.resolve(data)},async set(v){Object.assign(data,v)}};
      window.browser=window.chrome={
        storage:{local,onChanged:event},
        tabs:{onActivated:event,onUpdated:event,onRemoved:event,query(q,cb){cb?.([]);return Promise.resolve([])}},
        i18n:{getMessage:key=>messages[key]?.message||""},
        runtime:{getManifest:()=>manifest,getURL:p=>location.origin+"/"+p,
          onInstalled:event,onMessage:{addListener(fn){window.receive=fn}},
          sendMessage(...args){const cb=args.at(-1);if(typeof cb==="function")cb({});return Promise.resolve({})}}
      };
    },{manifest,messages});
    await page.goto("https://local.test/ui/popup.html");
    await page.locator('#levelGrid [data-level="everything"]').tap();
    await page.waitForSelector('#levelGrid .active[data-level="everything"]');
    await page.locator("#coverHead").tap();
    await page.waitForSelector("#coverGrid .cover-btn");
    for (const width of [320,360,390,430]) {
      await page.setViewportSize({width,height:740});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),target+" popup "+width);
    }
    await page.goto("https://local.test/ui/options.html#words");
    await page.waitForSelector("#testerInput");
    await page.fill("#customInput","spoiler");
    await page.locator("#addWord").tap();
    await page.fill("#testerInput","finale spoiler");
    await page.waitForSelector("#testerOut.hit");
    for (const width of [320,360,390,430]) {
      await page.setViewportSize({width,height:740});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),target+" settings "+width);
    }
    console.log(target,"touch controls, covers and phrase test passed");
    await page.goto("https://local.test/gallery");
    await page.waitForSelector('img[data-np="all"]');
    await page.locator("img").evaluate(img=>{
      for (const [type,y] of [["touchstart",50],["touchmove",130],["touchend",50]]) {
        const e=new Event(type,{bubbles:true,cancelable:true});
        const point={clientX:60,clientY:y,identifier:7};
        Object.assign(e,{touches:type==="touchend"?[]:[point],changedTouches:[point]});
        img.dispatchEvent(e);
      }
    });
    assert.equal(await page.locator("img").getAttribute("data-np"),"all");
    await page.locator('img').tap();
    await page.waitForSelector('img:not([data-np])');
    console.log(target,"tap-to-reveal passed");
    await page.goto("https://local.test/background.html");
    const jpeg=readFileSync("test/fixtures/portrait.jpg").toString("base64");
    const result=await page.evaluate(dataUrl=>new Promise(resolve=>window.receive({
      type:"nopeek:classify",payload:{dataUrl,wantNsfw:true}
    },{},resolve)),"data:image/jpeg;base64,"+jpeg);
    assert(result?.ok && result.nsfw.Neutral>0,JSON.stringify(result));
    assert.deepEqual(errors,[]);
    console.log(target,"local image classification passed",result.ms+"ms");
  } finally {await browser.close()}
}
