import {chromium} from "playwright";
import path from "node:path";
import assert from "node:assert/strict";
const root=path.resolve("extension"),ctx=await chromium.launchPersistentContext("",{headless:true,channel:"chromium",executablePath:process.env.NP_BROWSER,args:["--disable-extensions-except="+root,"--load-extension="+root]});
try{
 const w=ctx.serviceWorkers()[0]||await ctx.waitForEvent("serviceworker"),p=await ctx.newPage(),errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 p.setDefaultTimeout(6000);
 await p.goto(new URL("ui/options.html#tools",w.url()).href);
 await p.waitForSelector("[data-profile][aria-pressed=true]");
 await p.evaluate(()=>document.fonts.ready);
 for(const [width,name] of [[1440,"profiles"],[390,"profiles-mobile"],[1150,"profiles-dark"]]){
 await p.setViewportSize({width,height:860});
 if(width===1150) await p.click("#toggleTheme");
 await p.screenshot({path:"test/review/"+name+".png",fullPage:true,animations:"disabled"});
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width));
 }
 await p.click('[data-profile=reading]');
 await p.waitForSelector('[data-profile=reading][aria-pressed=true]');
 await p.reload();
 await p.waitForSelector('[data-profile=reading][aria-pressed=true]');
 await p.click('[data-profile=custom]');
 await p.fill("#rule input","example.org");
 await p.click("#rule button");
 await p.click("#rules button");
 await p.selectOption("[data-pref=scheduled]","family");
 await p.waitForSelector("[data-pref=start]:enabled");
 await p.selectOption("[data-pref=scheduled]","none");
 await p.click('[data-min="25"]');
 await p.click('[data-min="0"]');
 await p.waitForSelector('[data-min="25"]');
 await p.check("[data-pref=hideOnLeave]");
 assert.deepEqual(errors,[]);
 console.log("Profiles passed");
}finally{await ctx.close()}
