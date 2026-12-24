import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";

const files = execFileSync("git", ["ls-files", "-z"], {encoding:"utf8"}).split("\0").filter(Boolean);
const excluded = /(^|\/)(node_modules|model|models|weights|dist|\.env[^/]*)(\/|$)|(^|\/)(model\.json|group\d+-shard[^/]*|[^/]*-bundle\.js.*)$|\.(zip|crx|bin|h5|onnx|tflite|safetensors|pb|tgz|pem|key)$/i;
assert.deepEqual(files.filter(file => excluded.test(file)), [], "Remove generated or private files from the index");
for (const file of ["LICENSE","NOTICE.md","docs/MODELS.md","extension/NSFW-MODEL-LICENSE.txt","extension/THIRD_PARTY.txt","extension/Apache-2.0.txt","scripts/people-sha256.json"]) {
  assert(files.includes(file), "Missing " + file);
}
console.log("Source release check passed for " + files.length + " tracked files");
