import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const backend = readFileSync("src/backend.js", "utf8").replace(/^import .*$/m, "").replace("export ", "");
for (const mode of ["unsupported", "rejected", "failed", "available"]) {
  const calls = [];
  const tf = {
    env: () => ({ getBool: () => mode !== "unsupported" }),
    async setBackend(name) {
      calls.push(name);
      if (name === "cpu") return true;
      if (mode === "rejected") throw new Error("GPU unavailable");
      return mode === "available";
    },
    async ready() { calls.push("ready"); }
  };
  await vm.runInNewContext(backend + "\ninitBackend()", {tf});
  assert.deepEqual(calls, mode === "unsupported" ? ["cpu","ready"] :
    mode === "available" ? ["webgl","ready"] : ["webgl","cpu","ready"]);
}

// A tab may close after tabs.get succeeds but before the badge is painted.
const background = readFileSync("extension/background.js", "utf8");
const source = background.slice(background.indexOf("function recordTabStats("), background.indexOf("async function refreshAllBadges("));
let attempts = 0;
const tabStats = new Map();
vm.runInNewContext(source + "\nrecordTabStats(42,{blocked:1})", {
  tabStats, addGlobalStats() {}, readSettings: async () => ({}), BADGE_ON: "#000",
  core: {siteHost: () => "example.com", resolve: () => ({enabled:true})},
  chrome: {tabs:{get:async () => ({url:"https://example.com"})},action:{
    async setBadgeText() {},
    async setBadgeBackgroundColor() { attempts++; throw new Error("No tab with id: 42."); }
  }}
});
await new Promise(resolve => setImmediate(resolve));
assert.equal(attempts, 1);
assert.equal(tabStats.get(42).blocked, 1);
console.log("Backend selection and closed-tab badge tests passed");
