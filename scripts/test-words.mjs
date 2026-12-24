import {chromium} from "playwright";
import path from "node:path";
import assert from "node:assert/strict";
const root=path.resolve("extension"),ctx=await chromium.launchPersistentContext("",{headless:true,channel:"chromium",executablePath:process.env.NP_BROWSER,args:["--disable-extensions-except="+root,"--load-extension="+root]});
try{
 const w=ctx.serviceWorkers()[0]||await ctx.waitForEvent("serviceworker"),p=await ctx.newPage(),errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 p.setDefaultTimeout(6000);
 await p.goto(new URL("ui/options.html#words",w.url()).href);
 await p.waitForSelector("[data-preset][aria-pressed=true]");
 await p.evaluate(()=>document.fonts.ready);
 for(const [width,name] of [[1440,"words"],[390,"words-mobile"],[1150,"words-dark"]]){
 await p.setViewportSize({width,height:860});
 if(width===1150) await p.click("#toggleTheme");
 await p.screenshot({path:"test/review/"+name+".png",fullPage:true,animations:"disabled"});
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),String(width));
 }
 await p.fill("#testerInput","movie spoilers");
 await p.fill("#customInput","Movie spoilers\ntravel\nTravel");
 await p.click("#addWord");
 await p.waitForSelector("#testerOut.hit");
 assert.equal(await p.locator(".wf-word").count(),2);
 await p.click("[data-preset=adult]");
 await p.waitForSelector('[data-preset=adult][aria-pressed=false]');
 await p.reload();
 await p.waitForSelector(".wf-word");
 await p.fill("#testerInput","Movie spoilers");
 await p.click(".wf-word button");
 await p.waitForSelector("#testerOut:not(.hit)");
 await p.uncheck("#srcAlt");
 await p.uncheck("#srcContext");
 await p.uncheck("#srcUrl");
 await p.waitForSelector("#wfWarning");
 await p.uncheck("#keywords");
 await p.waitForSelector("#addWord:disabled");
 await p.check("#keywords");
 await p.waitForSelector("#customInput:enabled");
 assert.deepEqual(errors,[]);
 console.log("Word filters passed");
}finally{await ctx.close()}
