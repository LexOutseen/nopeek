import {chromium} from "playwright";
import path from "node:path";
import assert from "node:assert/strict";
const root=path.resolve("extension"),ctx=await chromium.launchPersistentContext("",{headless:true,channel:"chromium",executablePath:process.env.NP_BROWSER,args:["--disable-extensions-except="+root,"--load-extension="+root]});
try{
 const w=ctx.serviceWorkers()[0]||await ctx.waitForEvent("serviceworker"),p=await ctx.newPage(),errors=[];
 p.on("pageerror",e=>errors.push(e.message));
 p.setDefaultTimeout(6000);
 await p.goto(new URL("ui/options.html#general",w.url()).href);
 await p.waitForSelector("#taskLinks button");
 await p.evaluate(()=>document.fonts.ready);
 const failures=[];
 await p.setViewportSize({width:1440,height:900});
 await p.addStyleTag({content:"*{animation:none!important;transition:none!important;scroll-behavior:auto!important}"});
 for(const theme of ["light","dark"]){
 if(theme==="dark")await p.click("#toggleTheme");
 for(const name of ["general","cover","ai","words","sites","safe","tools","activity","privacy","about"]){
 await p.locator('.side-link[data-target="'+name+'"]').click();
 if(name==="activity")await p.waitForSelector(".week");
 const bad=await p.evaluate(()=>{
 const rgb=s=>s.match(/[\d.]+/g).map(Number);
 const lum=c=>c.slice(0,3).reduce((n,x,i)=>{const v=x/255;return n+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)},.05);
 const failures=[];
 for(const el of document.querySelectorAll(".section.active *, .side *, .page-head *, .topline *")){
 if(!el.offsetWidth||!Array.from(el.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))continue;
 let bg=null;
 for(let a=el;a;a=a.parentElement){
 const s=getComputedStyle(a);
 if(s.backgroundImage!=="none")break;
 const c=rgb(s.backgroundColor);
 if(c.length===3){bg=c;break}
 }
 if(!bg)continue;
 const st=getComputedStyle(el),r=lum(rgb(st.color))/lum(bg),ratio=Math.max(r,1/r);
 if(ratio<(parseFloat(st.fontSize)>=24?3:4.5))failures.push([el.className||el.tagName,el.textContent.trim().slice(0,19),ratio.toFixed(2)]);
 }
 return failures;
 });
 if(bad.length)failures.push([theme,name,bad]);
 await p.screenshot({path:"test/review/"+name+"-"+theme+".png",fullPage:true,animations:"disabled"});
 }
 }
 await p.click("#resetSettings");
 await p.waitForSelector("#decision[open]");
 await p.keyboard.press("Escape");
 await p.waitForSelector("#decision",{state:"hidden"});
 for(const width of [390,980]){
 await p.setViewportSize({width,height:800});
 for(const name of ["general","cover","ai","words","sites","safe","tools","activity","privacy","about"]){
 await p.locator('.side-link[data-target="'+name+'"]').evaluate(el=>el.click());
 const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
 if(overflow>0)failures.push([width,name,"overflow",overflow]);
 }
 }
 console.log(JSON.stringify(failures));assert.deepEqual(errors,[]);assert.equal(failures.length,0);
}finally{await ctx.close()}
