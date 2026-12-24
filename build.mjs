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
