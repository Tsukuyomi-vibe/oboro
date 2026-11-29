// Maintainer-only extraction. Embedded PNG payloads are copied without editing.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BRAND_ICON_SIZES, readIcoFrames } from './lib/brand-assets.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const frames = readIcoFrames(await readFile(process.argv[2] ?? path.join(root, 'oboro.ico')));
for (const size of BRAND_ICON_SIZES) if (!frames.has(size)) throw Error(`The source ICO needs a ${size}x${size} PNG frame`);
const output = path.join(root, 'src/assets/icons'); await mkdir(output, { recursive: true });
for (const size of BRAND_ICON_SIZES) await writeFile(path.join(output, `icon-${size}.png`), frames.get(size));
console.log(JSON.stringify({ extractedSizes: BRAND_ICON_SIZES, lossless: true }));
