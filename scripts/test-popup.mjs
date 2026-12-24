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
 for(const suffix of ["","?panel=1"]){
   if(suffix) await page.goto(new URL("ui/popup.html"+suffix,worker.url()).href);
   await page.waitForSelector("#editProfile svg");
   await page.click("#coverHead");
   const covers=page.locator(".cover-btn");
   assert.equal(await covers.count(),9);
   for(const cover of await covers.all()) await cover.hover();
   await page.click("#coverHead");
   assert.deepEqual(errors,[]);
 }
 await page.setViewportSize({width:1440,height:860});
 await page.goto(new URL("ui/options.html",worker.url()).href);
 page.setDefaultTimeout(5000);
 await page.waitForSelector("#levelGrid button");
 await page.waitForSelector("#rules",{state:"attached"});
 await page.waitForSelector("#taskLinks button");
 await page.reload();
 await page.waitForSelector("#taskLinks button");
 assert.deepEqual(errors,[]);
 assert.equal(await page.locator("#design,#useDesign").count(),0);
 for(const name of ["general","cover","ai","words","sites","safe","tools","activity","privacy","about"]){
   await page.click('[data-target="'+name+'"]');await page.mouse.move(0,0);await page.waitForTimeout(310);
   await page.screenshot({path:"test/review/"+name+".png",fullPage:true});
 }
 await page.click("#toggleTheme");
 await page.click('[data-target="tools"]'); await page.waitForTimeout(300); await page.screenshot({path:"test/review/tools-dark.png",fullPage:true});
 for (const link of await page.locator(".side-link").all()) {
   await link.click();
   const boxes=await page.evaluate(()=>Array.from(document.querySelectorAll(".section.active .card,.section.active .credit,.section.active .proof-card,.section.active .level-btn")).filter(el=>el.offsetWidth).map(el=>[getComputedStyle(el).borderTopWidth,getComputedStyle(el).boxShadow,el.matches("#protectionPanel .level-btn.active")]));
   for(const [border,shadow,selected] of boxes) {
     assert.equal(border,"0px");
     if(selected) assert.match(shadow,/2px inset$/);
     else assert.equal(shadow,"none");
   }
 }
 await page.click('[data-target="general"]');await page.waitForTimeout(350);await page.screenshot({path:"test/review/dark.png",fullPage:true});
 await page.click("#toggleTheme");
 assert.equal(await page.locator(".side-footer #localStatus + .side-share #shareNoPeek").count(),1);
 await page.click("#findSetting");
 await page.fill("#searchSettings","mouse");
 await page.screenshot({path:"test/review/search.png",animations:"disabled"});
 await page.keyboard.press("Enter");
 await page.waitForSelector("#section-tools.active");
 await page.setViewportSize({width:390,height:800});
 for(const name of ["general","cover","ai","words","sites","safe","tools","activity","privacy","about"]){
   await page.click("#navOpen");
   await page.click('.side-link[data-target="'+name+'"]');
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name+" overflow");
 }
 await page.setViewportSize({width:384,height:600});
 await page.goto(new URL("ui/popup.html",worker.url()).href);
 await page.waitForSelector("#levelGrid .level-btn.active");
 assert.match(await page.locator(".scene").evaluate(el=>getComputedStyle(el).backgroundImage),/woodland\.svg/);
 const support=page.locator("#popSupport");
 assert.equal(await support.getAttribute("href"),"https://buymeacoffee.com/outseendigital");
 assert.equal(await support.getAttribute("target"),"_blank");
 assert.match(await support.getAttribute("rel"),/noopener/);
 assert.ok(await support.evaluate(el=>el.matches(".pop-body > .site-card + #popSupport") && el.getBoundingClientRect().top > el.previousElementSibling.getBoundingClientRect().bottom));
 assert.equal(await page.locator(".foot-row #popSupport").count(),0);
 await page.waitForTimeout(350);
 await page.waitForSelector("#enabled:checked",{state:"attached"});
 assert.equal(await page.locator(".head-actions #openOptions .lucide-settings").count(),1);
 assert.equal(await page.locator(".pop-foot #aiState[role=status]").count(),1);
 assert.equal(await page.locator("#shareNoPeek").count(),0);
 assert.equal(await page.locator(".head-actions button").first().getAttribute("id"),"openOptions");
 const checkContrast=async()=>{for(const selector of ["#editProfile","#openOptions","#aiState"]){
 const ratio=await page.locator(selector).evaluate(el=>{
 const lum=color=>color.match(/[0-9]+/g).slice(0,3).reduce((sum,v,i)=>{const c=v/255;return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4)},.05);
 const style=getComputedStyle(el);let parent=el;while(getComputedStyle(parent).backgroundColor==="rgba(0, 0, 0, 0)" && parent.parentElement)parent=parent.parentElement;const r=lum(style.color)/lum(getComputedStyle(parent).backgroundColor);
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
 console.log("Popup footer, artwork and drawer verified");
} finally {await ctx.close()}
