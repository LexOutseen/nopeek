import {createHash} from "node:crypto";
import {mkdir,readFile,writeFile} from "node:fs/promises";

// Mirrors the lite_mobilenet_v2 path in @tensorflow-models/coco-ssd 2.2.3.
const base="https://storage.googleapis.com/tfjs-models/savedmodel/ssdlite_mobilenet_v2/";
const dir=new URL("../extension/model/people/",import.meta.url);
const pins=JSON.parse(await readFile(new URL("people-sha256.json",import.meta.url)));
const hash=data=>createHash("sha256").update(data).digest("hex");
await mkdir(dir,{recursive:true});
for(const [name,expected] of Object.entries(pins)){
  if(!/^(model\.json|group1-shard[1-5]of5)$/.test(name)) throw Error("Unexpected model filename");
  const file=new URL(name,dir);
  const current=await readFile(file).catch(e=>{if(e.code!=="ENOENT")throw e});
  if(current && hash(current)===expected)continue;
  const response=await fetch(base+name,{signal:AbortSignal.timeout(90000)});
  if(!response.ok) throw Error(name+" HTTP "+response.status);
  const bytes=Buffer.from(await response.arrayBuffer());
  if(hash(bytes)!==expected)throw Error("Unexpected model checksum for "+name);
  await writeFile(file,bytes);
}
console.log("Verified local COCO-SSD model");
