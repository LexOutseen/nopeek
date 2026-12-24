import { build } from "esbuild";
import { promises as fs } from "node:fs";
import path from "node:path";

const root = process.cwd();
const common = {
  bundle: true,
  format: "iife",
  platform: "browser",
  target: ["chrome109"],
  minify: true,
  legalComments: "external",
  define: { "process.env.NODE_ENV": '"production"' },
  alias: { buffer: "buffer/" }
};

const outputs = [
  { entry: "src/analyzer.js", outfile: "extension/analyzer-bundle.js" },
  { entry: "src/people.js", outfile: "extension/people-bundle.js" }
];

for (const item of outputs) {
  await build({
    ...common,
    entryPoints: [path.join(root, item.entry)],
    outfile: path.join(root, item.outfile)
  });
  const stats = await fs.stat(path.join(root, item.outfile));
  console.log(`${path.basename(item.outfile)} ${(stats.size / 1024 / 1024).toFixed(2)} MB`);
}

import { MobileNetV2Model } from "nsfwjs/models/mobilenet_v2";
import { MobileNetV2MidModel } from "nsfwjs/models/mobilenet_v2_mid";

// Keep model data out of executable code so Firefox can validate every script.
for (const model of [MobileNetV2Model, MobileNetV2MidModel]) {
  const dir = path.join(root,"extension","model",model.name);
  const json = (await model.modelJson()).default;
  const files = json.weightsManifest.flatMap(group=>group.paths);
  if (files.length !== model.weightBundles.length) throw Error("Unexpected shard count");
  await fs.mkdir(dir,{recursive:true});
  for (const [i,file] of files.entries()) {
    if (!/^group\d+-shard\d+of\d+$/.test(file)) throw Error("Unexpected shard path");
    const data = (await model.weightBundles[i]()).default;
    await fs.writeFile(path.join(dir,file),Buffer.from(data,"base64"));
  }
  await fs.writeFile(path.join(dir,"model.json"),JSON.stringify(json));
}
