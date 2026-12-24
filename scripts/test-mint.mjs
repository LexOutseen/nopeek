import { chromium } from "playwright";
import path from "node:path";
import { mkdir } from "node:fs/promises";
await mkdir("test/review",{recursive:true});
import assert from "node:assert/strict";
const root=path.resolve(process.env.NP_EXTENSION || "extension");
const ctx=await chromium.launchPersistentContext("",{headless:true,channel:"chromium", executablePath:process.env.NP_BROWSER,viewport:{width:384,height:600},args:["--disable-extensions-except="+root,"--load-extension="+root]});
try {
 const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent("serviceworker");
 const page=await ctx.newPage();
 const errors=[];
 page.on("pageerror",e=>errors.push(e.stack || e.message));
 await page.goto(new URL("ui/popup.html",worker.url()).href);
 await page.waitForSelector("#levelGrid .level-btn.active");
 await page.evaluate(()=>document.fonts.ready);
 assert.match(await page.locator(".scene").evaluate(el=>getComputedStyle(el).backgroundImage),/woodland\.svg/);
 const support=page.locator("#popSupport");
 assert.equal(await support.getAttribute("href"),"https://buymeacoffee.com/outseendigital");
 assert.equal(await support.getAttribute("target"),"_blank");
 assert.match(await support.getAttribute("rel"),/noopener/);
 assert.ok(await support.evaluate(el=>el.matches(".pop-body > .site-card + #popSupport")));
 assert.equal(await page.locator(".foot-row #popSupport").count(),0);
 await page.waitForTimeout(350);
 await page.waitForSelector("#enabled:checked",{state:"attached"});
 assert.equal(await page.locator("#aiState svg").count(),0);
 const checkContrast=async()=>{for(const selector of ["#editProfile","#openOptions","#aiState"]){
 const ratio=await page.locator(selector).evaluate(el=>{
 const lum=color=>color.match(/[0-9]+/g).slice(0,3).reduce((sum,v,i)=>{const c=v/255;return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)},.05);
 const style=getComputedStyle(el),r=lum(style.color)/lum(style.backgroundColor==="rgba(0, 0, 0, 0)"?getComputedStyle(document.body).backgroundColor:style.backgroundColor);
 return Math.max(r,1/r)});
 assert.ok(ratio>=4.5,selector+" contrast "+ratio)
 }};
 await checkContrast();
 await page.screenshot({path:"test/review/small.png",animations:"disabled"});
 console.log(await page.evaluate(()=>({scroll:document.querySelector(".pop-body").scrollHeight-document.querySelector(".pop-body").clientHeight,footer:document.querySelector(".pop-foot").getBoundingClientRect().top,support:document.querySelector("#popSupport").getBoundingClientRect().bottom})));
 await page.click("#toggleTheme");await page.waitForTimeout(250);await page.screenshot({path:"test/review/popup-dark.png",animations:"disabled"});await checkContrast();await page.click("#toggleTheme");
 assert.ok(await page.evaluate(()=>document.querySelector("#popSupport").getBoundingClientRect().bottom<=document.querySelector(".pop-foot").getBoundingClientRect().top));
 await page.click("#coverHead");
 await page.waitForTimeout(500);
 await page.screenshot({path:"test/review/drawer.png"});
 assert.deepEqual(errors,[]);

 await page.click("#coverHead");
 await page.click('[data-level="explicit"]');
 await page.waitForSelector('[data-level="explicit"].active');
 await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished.catch(()=>{}))));
 assert.equal(await page.locator(".level-btn.active").evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(255, 202, 114)");
 await page.screenshot({path:"test/review/mint-explicit.png",animations:"disabled"});
 await page.setViewportSize({width:310,height:780});
 await page.goto(new URL("ui/popup.html?panel=1",worker.url()).href);
 await page.waitForSelector("#editProfile svg");
 await page.screenshot({path:"test/review/mint-panel.png",animations:"disabled"});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);
}finally{await ctx.close()}