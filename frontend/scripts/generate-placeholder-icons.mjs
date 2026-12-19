// Renders placeholder brand icons into public/favicon at each file's current pixel size.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const dir = new URL('../public/favicon/', import.meta.url);
const svg = (size, maskable) => {
  const r = maskable ? 0 : Math.round(size * 0.2);
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" rx="${r}" fill="#1e3a8a"/><text x="50%" y="50%" dy=".35em" text-anchor="middle" font-family="sans-serif" font-weight="700" font-size="${Math.round(size * 0.6)}" fill="#fff">E</text></svg>`
  );
};
const png = (size, maskable = false) => sharp(svg(size, maskable)).png().toBuffer();

const sizes = {};
for (const f of readdirSync(dir)) {
  if (f.endsWith('.ico')) {
    const b = readFileSync(new URL(f, dir));
    sizes[f] = Array.from({ length: b.readUInt16LE(4) }, (_, i) => b[6 + i * 16] || 256);
  } else {
    sizes[f] = [(await sharp(fileURLToPath(new URL(f, dir))).metadata()).width];
  }
}
sizes['favicon-16x16.png'] ??= [16];

for (const [f, [size]] of Object.entries(sizes)) {
  if (f.endsWith('.ico')) {
    // sharp cannot write .ico: wrap PNGs in an ICO container (PNG-in-ICO)
    const pngs = await Promise.all(sizes[f].map((s) => png(s)));
    let offset = 6 + 16 * pngs.length;
    const head = Buffer.alloc(offset);
    head.writeUInt16LE(1, 2);
    head.writeUInt16LE(pngs.length, 4);
    pngs.forEach((p, i) => {
      const w = sizes[f][i];
      head.writeUInt8(w === 256 ? 0 : w, 6 + i * 16);
      head.writeUInt8(w === 256 ? 0 : w, 7 + i * 16);
      head.writeUInt16LE(1, 10 + i * 16);
      head.writeUInt16LE(32, 12 + i * 16);
      head.writeUInt32LE(p.length, 14 + i * 16);
      head.writeUInt32LE(offset, 18 + i * 16);
      offset += p.length;
    });
    writeFileSync(new URL(f, dir), Buffer.concat([head, ...pngs]));
  } else {
    writeFileSync(new URL(f, dir), await png(size, f.includes('maskable')));
  }
}
