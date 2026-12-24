import sharp from "sharp";
import { promises as fs } from "node:fs";
import path from "node:path";

const root = process.cwd();
const source = path.join(root, "extension", "assets", "brand.webp");
const outDir = path.join(root, "extension", "assets", "icons");
await fs.mkdir(outDir, { recursive: true });

for (const size of [16, 32, 48, 128]) {
  await sharp(source)
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(path.join(outDir, `icon-${size}.png`));
}

console.log("icons written");
