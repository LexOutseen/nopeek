import {cp,readFile,writeFile,mkdir} from "node:fs/promises";
import assert from "node:assert/strict";

const manifest=JSON.parse(await readFile("extension/manifest.json","utf8"));
for(const target of ["firefox","safari"]){
  const out="dist/"+target;
  const m=structuredClone(manifest);
  delete m.minimum_chrome_version;
  delete m.side_panel;
  delete m.version_name;
  m.background={scripts:["lib/core.js","background.js"],persistent:false};
  m.permissions=["storage"];
  if(target==="firefox"){
    m.permissions.push("contextMenus");
    m.browser_specific_settings={gecko:{
      id:"nopeek@outseendigital.com",strict_min_version:"140.0",
      data_collection_permissions:{required:["none"]}
    },gecko_android:{strict_min_version:"142.0"}};
  } else {
    delete m.commands;
    delete m.background.persistent;
    delete m.options_ui.open_in_tab;
    delete m.content_scripts[0].match_about_blank;
  }
  await mkdir(out,{recursive:true});
  await cp("extension",out,{recursive:true,filter:p=>!p.endsWith("analyzer.html")});
  await writeFile(out+"/manifest.json",JSON.stringify(m,null,2)+"\n");
  for(const file of [...m.background.scripts,...m.content_scripts[0].js,m.action.default_popup,
    m.options_ui.page,"analyzer-bundle.js","people-bundle.js","model/people/model.json"]){
    assert((await readFile(out+"/"+file)).length>0,file);
  }
  console.log("Prepared "+target+" WebExtension in "+out);
}
