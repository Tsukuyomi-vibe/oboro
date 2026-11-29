import { mkdir, readFile, writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import path from 'node:path';

export const BRAND_ICON_SIZES = Object.freeze([16, 24, 32, 48, 64, 128, 256]);
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export function pngDimensions(bytes) {
  if (bytes.length < 24 || !bytes.subarray(0, 8).equals(PNG_SIGNATURE) || bytes.toString('ascii', 12, 16) !== 'IHDR') throw Error('Expected a PNG icon');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

export function readIcoFrames(bytes) {
  if (bytes.length < 6 || bytes.readUInt16LE(0) !== 0 || bytes.readUInt16LE(2) !== 1) throw Error('Expected an ICO file');
  const count = bytes.readUInt16LE(4), directoryEnd = 6 + 16 * count;
  if (!count || directoryEnd > bytes.length) throw Error('Invalid ICO directory');
  const frames = new Map();
  for (let index = 0; index < count; index++) {
    const at = 6 + 16 * index, width = bytes[at] || 256, height = bytes[at + 1] || 256;
    const size = bytes.readUInt32LE(at + 8), offset = bytes.readUInt32LE(at + 12);
    if (offset < directoryEnd || offset + size > bytes.length || width !== height || frames.has(width)) throw Error('Invalid or duplicate ICO frame');
    const frame = bytes.subarray(offset, offset + size), dimensions = pngDimensions(frame);
    if (dimensions.width !== width || dimensions.height !== height) throw Error('ICO frame dimensions do not match');
    frames.set(width, frame);
  }
  return frames;
}

export function createIco(frames) {
  const entries = [...frames].sort(([left], [right]) => left - right);
  const header = Buffer.alloc(6 + entries.length * 16); header.writeUInt16LE(1, 2); header.writeUInt16LE(entries.length, 4);
  let offset = header.length;
  for (const [index, [size, bytes]] of entries.entries()) {
    const dimensions = pngDimensions(bytes);
    if (!Number.isInteger(size) || size < 1 || size > 256 || dimensions.width !== size || dimensions.height !== size) throw Error('Invalid icon dimensions');
    const at = 6 + index * 16;
    header[at] = size === 256 ? 0 : size; header[at + 1] = header[at];
    header.writeUInt16LE(1, at + 4); header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(bytes.length, at + 8); header.writeUInt32LE(offset, at + 12); offset += bytes.length;
  }
  return Buffer.concat([header, ...entries.map(([, bytes]) => bytes)]);
}

/** Build exclusively from checked-in PNG frames; ignored originals are optional. */
export async function copyBrandAssets(root, output) {
  const folder = path.join(output, 'assets', 'icons'); await mkdir(folder, { recursive: true });
  const frames = new Map();
  for (const size of BRAND_ICON_SIZES) {
    const bytes = await readFile(path.join(root, 'src/assets/icons', `icon-${size}.png`));
    const dimensions = pngDimensions(bytes);
    if (dimensions.width !== size || dimensions.height !== size) throw Error('Unexpected source icon dimensions');
    frames.set(size, bytes); await writeFile(path.join(folder, `icon-${size}.png`), bytes);
  }
  await writeFile(path.join(output, 'assets/oboro.ico'), createIco(frames));
}

/** Verify packaged icons, their lossless provenance and each page's references. */
export async function checkBrandAssets(root, output, manifest, htmlPaths) {
  const frames = readIcoFrames(await readFile(path.join(output, 'assets/oboro.ico')));
  assert.deepEqual([...frames.keys()], BRAND_ICON_SIZES);
  for (const size of BRAND_ICON_SIZES) {
    const source = await readFile(path.join(root, 'src/assets/icons', `icon-${size}.png`));
    const built = await readFile(path.join(output, 'assets/icons', `icon-${size}.png`));
    assert.deepEqual(pngDimensions(built), { width: size, height: size });
    assert.ok(built.equals(source) && built.equals(frames.get(size)), 'Brand artwork must remain lossless');
  }
  for (const [icons, sizes] of [[manifest.icons, [16, 32, 48, 128, 256]], [manifest.action.default_icon, [16, 24, 32]]]) {
    assert.deepEqual(Object.keys(icons).map(Number), sizes);
    for (const size of sizes) assert.equal(icons[size], `assets/icons/icon-${size}.png`);
  }
  for (const htmlPath of htmlPaths) {
    const html = await readFile(path.join(output, htmlPath), 'utf8');
    assert.match(html, /<link\b[^>]*rel="icon"[^>]*href="\.\.\/assets\/oboro\.ico"/);
    assert.match(html, /<img\b[^>]*class="brand-mark"[^>]*src="\.\.\/assets\/icons\/icon-128\.png"[^>]*srcset="\.\.\/assets\/icons\/icon-256\.png 2x"/);
  }
}
