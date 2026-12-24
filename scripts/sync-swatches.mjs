import "../extension/lib/core.js";
import assert from "node:assert/strict";
const {COVER_STYLES,coverFill,normalizeSettings}=globalThis.NoPeekCore;
assert.deepEqual(COVER_STYLES,["default","blur","pixelate","dots","midnight","aurora","ripples","stripes","custom"]);
assert.match(coverFill("default"),/linear-gradient/);
assert.match(coverFill("dots"),/radial-gradient/);
assert.equal(normalizeSettings({cover:{style:"dune"}}).cover.style,"default");
for (const style of COVER_STYLES) assert.equal(normalizeSettings({cover:{style}}).cover.style,style);
for (const style of ["midnight","aurora","ripples","stripes"]) {
  assert.match(coverFill(style),/gradient/);
  assert.equal(globalThis.NoPeekCore.coverFit(style), "cover");
}
console.log("Cover choices and migration passed");
