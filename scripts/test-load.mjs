import {chromium} from 'playwright';
import path from 'node:path';
import assert from 'node:assert/strict';
const root=path.resolve('extension');
const ctx=await chromium.launchPersistentContext('',{channel:'chromium',executablePath:process.env.NP_BROWSER,headless:true,args:['--disable-extensions-except='+root,'--load-extension='+root]});
try{
 const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
 const settings=await ctx.newPage();
 await settings.goto(new URL('ui/options.html',worker.url()).href);
 const page=await ctx.newPage();
 await page.route('https://fixture.test/**',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body><main></main></body></html>'}));
 const results=[], completed=[];
 for(let i=0;i<5;i++){
  await page.goto('https://fixture.test/'+i);
  await page.waitForSelector('html[data-np-ready]',{state:'attached'});
  const [ms,done]=await page.evaluate(async()=>{
   const part='<section class="feed"><div class="line"><span>Text</span><b>Label</b></div><img width="120" height="90" alt="adult" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22120%22 height=%2290%22/%3E"></section>';
   const html=part.repeat(500);
   const done = new Promise(resolve => {
    let seen=0;
    const observer=new MutationObserver(records=>{
      seen += records.length;
      if(seen>=500){observer.disconnect(); resolve(Math.round(performance.now()-start));}
    });
    observer.observe(document.querySelector("main"),{subtree:true,attributes:true,attributeFilter:['data-np-seen']});
   });
   const start=performance.now();
   document.querySelector("main").innerHTML=html;
   await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
   return [Math.round(performance.now()-start),await done];
  });
  await page.waitForFunction(()=>document.querySelectorAll('img[data-np-seen]').length===500);
  completed.push(done);
  results.push(ms);
 }
 console.log('500 media cards, insertion to second animation frame (ms)',results,'median',results.slice().sort((a,b)=>a-b)[2]);
 console.log("All 500 images processed (ms)",completed);
 const active=await settings.evaluate(()=>chrome.offscreen.hasDocument());
 console.log('AI process running without eligible images:',active);
 assert.equal(active,false);
 assert.equal(await page.locator('img').count(),500);
 await page.evaluate(()=>{
   const host=document.createElement('div');
   host.attachShadow({mode:'open'}).innerHTML='<img alt="lingerie" width="140" height="120" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22140%22 height=%22120%22/%3E">';
   document.body.prepend(host);
 });
 await page.locator('img[alt=lingerie][data-np=word]').first().waitFor({state:'attached',timeout:5000});
 await settings.evaluate(()=>chrome.storage.local.set({settings:{enabled:false}}));
 await page.waitForSelector('html[data-np-policy=pass]');
 await settings.evaluate(()=>chrome.storage.local.set({settings:{enabled:true,hideAll:true}}));
 await page.locator('img[alt=lingerie][data-np=all]').waitFor({state:'attached',timeout:5000});
 console.log('Shadow DOM filtering after pause and resume passed');
}finally{await ctx.close()}
