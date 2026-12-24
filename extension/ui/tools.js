(() => {
  const { $, $$, toast, core } = NoPeekUI;
  const profiles = {custom:"Custom",standard:"Standard",strict:"Strict",family:"Family",focus:"Focus",reading:"Reading"};
  const options = values => Object.entries(values).map(([v,label])=>`<option value="${v}">${label}</option>`).join("");
  const select = (key,title,values)=>`<label>${title}<select data-pref="${key}">${options(values)}</select></label>`;
  const field = (key,title,type,attrs="")=>`<label>${title}<input type="${type}" data-pref="${key}" ${attrs}></label>`;

  const presets={
    custom:["sliders-horizontal","Use your own filters and settings."],
    standard:["shield","Cover explicit and suggestive images."],
    strict:["lock","Block peeking and cover failed scans."],
    family:["shield-check","Use Strict with every word list."],
    focus:["focus","Hide media, feeds and short videos."],
    reading:["book-open","Hide media but keep small images visible."]
  };
  const group=(icon,title,note,body)=>`<section class="pf-row"><header><span class="pf-icon">${npIcons[icon]}</span><div><h3>${title}</h3><p>${note}</p></div></header><div class="pf-fields">${body}</div></section>`;
  let state, commit;
  function ask(title,note,action){
    const dialog=$("#decision");
    $("#decisionTitle").textContent=title;
    $("#decisionNote").textContent=note;
    $("#decisionYes").textContent=action;
    dialog.returnValue="cancel";
    return new Promise(resolve=>{
      dialog.addEventListener("close",()=>resolve(dialog.returnValue==="yes"),{once:true});
      dialog.showModal();
    });
  }
  function init(model,save) {
    state=model; commit=save;
    $("#section-tools").innerHTML=`
    <div class="pf-banner">
      <div class="pf-dial" aria-hidden="true">${npIcons.timer}</div>
      <div><h2>Focus session</h2><p id="remaining" role="timer"></p>
      <p>Hide media and supported feeds, then return to your usual settings.</p></div>
      <div class="pf-times">${[25,45,60].map(n=>'<button data-min="'+n+'" aria-label="Start '+n+' minutes">'+npIcons.play+n+' min</button>').join("")}<button data-min="0">End session</button></div>
    </div>
    <div class="pf-head"><h2>Default profile</h2><p>Choose one for everyday browsing. Website rules, schedules and focus sessions can override it.</p></div>
    <div class="pf-presets" role="group" aria-label="Default profile">${Object.entries(presets).map(([key,[icon,note]])=>`<button data-profile="${key}">${npIcons[icon]}<strong>${profiles[key]}</strong><span>${note}</span><i>${npIcons.check}</i></button>`).join("")}</div>
    <div class="pf-head"><h2>Routines</h2></div>
    <div class="pf-list">
    ${group("globe","Website rules","Choose a different profile for a specific website.",`
      <form id="rule" novalidate><input aria-label="Website" placeholder="example.com" required maxlength="253"><select aria-label="Site profile">${options(profiles)}</select><button>Save rule</button></form>
      <div id="rules"></div>`)}
    ${group("calendar-clock","Daily schedule","Overrides website rules during local hours. An earlier end time means overnight.",
      select("scheduled","Profile",{none:"Off",...profiles})+'<div class="pf-pair">'+field("start","From","time")+field("end","Until","time")+'</div>')}
    ${group("eye-off","Distractions","Hide these on supported sites, even outside focus sessions.",
      field("hideFeeds","Feeds and recommendations","checkbox")+field("hideShorts","Shorts and Reels","checkbox"))}
    </div>
    <div class="pf-head"><h2>Browsing preferences</h2></div>
    <div class="pf-list">
    ${group("mouse-pointer-click","Peeking","With Hold, images stay visible while you press. The timer also applies to Reveal page.",
      select("gesture","Open a cover",{click:"Click",double:"Double-click",hold:"Hold"})+
      select("seconds","Cover again",{0:"Manually",5:"After 5 seconds",10:"After 10 seconds",30:"After 30 seconds"})+
      field("hideOnLeave","Hide when the pointer leaves","checkbox")+field("autoHide","Hide off screen or on tab switch","checkbox"))}
    ${group("scan-eye","Image scanning","Eco skips smaller images. Maximum also samples supported animations. Safe Mode always uses AI.",
      select("performance","Processing",{balanced:"Balanced",eco:"Eco · 180 px",maximum:"Maximum · 24 px",keywords:"Keywords only"})+
      field("minAI","Minimum width or height (px)","number",'min="24" max="600"')+
      field("posters","Check video posters","checkbox")+field("strictFailure","Keep failed scans covered","checkbox"))}
    ${group("database","Backups","Save your cover, filters and rules. PINs, activity and active sessions stay out of the file. Keep it private.",
      '<div class="pf-actions"><button id="export">'+npIcons.download+'Save backup</button><button id="import">'+npIcons.upload+'Restore</button><input hidden type="file" id="backup" accept=".json"></div>')}
    </div>`;
    for(const button of $$("[data-profile]")) button.onclick=()=>commit(s=>s.profile=button.dataset.profile);
    for(const el of $$("[data-pref]")) el.onchange=()=>{
      if (!el.checkValidity() || (!el.value && el.type!=="checkbox")) { toast("Enter a valid value within the allowed range."); return render(); }
      const key=el.dataset.pref;
      const value=el.type==="checkbox"?el.checked:typeof core.DEFAULT_SETTINGS[key]==="number"?Number(el.value):el.value;
      commit(s=>s[key]=value);
    };
    $("#rule").onsubmit=e=>{
      e.preventDefault();
      const [input,select]=e.target.elements;
      const host=core.siteHost(input.value.includes("://")?input.value:"https://"+input.value);
      if(!host || host==="__proto__")return toast("Enter a valid website");
      commit(s=>s.profiles[host]=select.value); input.value="";
    };
    for(const btn of $$("[data-min]"))btn.onclick=()=>commit(s=>{
      s.focusUntil=+btn.dataset.min?Date.now()+Number(btn.dataset.min)*60000:0;
      if(s.focusUntil)s.enabled=true;
    });
    $("#export").onclick=()=>{
      const {safe,focusUntil,...prefs}=state.settings;
      const a=document.createElement("a");
      a.href=URL.createObjectURL(new Blob([JSON.stringify({nopeek:2,prefs})],{type:"application/json"}));
      a.download="nopeek-settings.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    };
    $("#import").onclick=()=>$("#backup").click();
    $("#backup").onchange=async e=>{
      const file=e.target.files[0];e.target.value="";
      if(!file)return;
      try {
        if(file.size>4000000)throw Error();
        const {nopeek,prefs}=JSON.parse(await file.text(),(k,v)=>{
          if(["__proto__","constructor","prototype"].includes(k))throw Error();
          return v;
        });
        if(nopeek!==2 || prefs?.version!==2 || prefs.safe || !prefs.filters || !prefs.nsfw)throw Error();
        const next=core.normalizeSettings(prefs);
        for(const [k,v] of Object.entries(core.DEFAULT_SETTINGS))if(typeof next[k]!==typeof v)throw Error();
        for(const el of $$("select[data-pref]"))if(!Array.from(el.options).some(o=>o.value===String(next[el.dataset.pref])))throw Error();
        if(Object.values(next.profiles).some(v=>!Object.hasOwn(profiles,v)))throw Error();
        if(await ask("Restore backup?","This replaces your current preferences and ends any focus session.","Restore"))await commit(s=>Object.assign(s,next,{safe:s.safe,focusUntil:0}));
      } catch {toast("Unable to restore this backup");}
    };
    setInterval(timer,1000);
    chrome.storage.onChanged.addListener(c=>{if(c.npStats)stats()});
  }
  function timer(){
    const left=Math.ceil((state.settings.focusUntil-Date.now())/1000);
    document.querySelector('[data-min="0"]').disabled=left<=0 || state.settings.safe.enabled;
    for(const btn of document.querySelectorAll("[data-min]")) btn.hidden=(btn.dataset.min==="0") !== (left>0);
    $("#remaining").textContent=left>0?Math.floor(left/60)+":"+String(left%60).padStart(2,"0")+" remaining":"Choose a duration to start";
  }
  function render(){
    timer();
    for(const button of $$("[data-profile]")) button.setAttribute("aria-pressed",String(button.dataset.profile===state.settings.profile));
    for(const el of $$("[data-pref]")) el[el.type==="checkbox"?"checked":"value"]=state.settings[el.dataset.pref];
    for (const key of ["start","end"]) document.querySelector('[data-pref="'+key+'"]').disabled=state.settings.scheduled==="none";
    $('[data-pref="minAI"]').closest("label").hidden=state.settings.performance!=="balanced";
    $("#rules").replaceChildren();
    for(const [host,profile] of Object.entries(state.settings.profiles)){
      const row=document.createElement("label"),btn=document.createElement("button");
      row.textContent=host+" · "+profiles[profile];btn.textContent="Remove";btn.setAttribute("aria-label","Remove "+host);
      btn.onclick=()=>commit(s=>delete s.profiles[host]);row.append(btn);$("#rules").append(row);
    }
  }
  async function stats(){
    const {npStats:{days={}}={}}=await (globalThis.browser || chrome).storage.local.get("npStats");
    const week=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return {label:d.toLocaleDateString("en",{weekday:"short"}),...days[d.toLocaleDateString("sv-SE")]};});
    const max=Math.max(1,...week.map(d=>d.blocked||0));

    const totals=["scanned","blocked","ai"].map((key,index)=>{
      const sum=week.reduce((n,d)=>n+Number(d[key]||0),0);
      return '<div><span>'+["Images scanned","Images covered","Local checks"][index]+'</span><strong>'+sum.toLocaleString()+'</strong></div>';
    });
    const bars=week.map((d,i)=>{
      const count=Number(d.blocked)||0;
      return '<li'+(count?'':' class="zero"')+'><b>'+count.toLocaleString()+'</b><div><i style="height:'+100*count/max+'%"></i></div><span>'+(i===6?"Today":d.label)+'</span></li>';
    });
    $("#section-activity").innerHTML='<div class="summary">'+totals.join("")+'</div><section class="week"><h2>Images covered</h2><p>Last seven days</p><ol>'+bars.join("")+'</ol><p>Counts include rescans. Temporary covers during checks are excluded.</p></section>';
  }
  window.npTools={init,render,stats,ask};
})();
