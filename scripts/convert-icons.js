// One-shot script: converts PNG icons in public/ to WebP at quality 90.
// Run: node scripts/convert-icons.js
import sharp from 'sharp';
import { readdir } from 'fs/promises';
import { join, extname, basename } from 'path';

const PUBLIC_DIR = new URL('../public', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

const files = await readdir(PUBLIC_DIR);
const pngs = files.filter(f => extname(f) === '.png' && f.startsWith('icon-'));

for (const file of pngs) {
    const src = join(PUBLIC_DIR, file);
    const dest = join(PUBLIC_DIR, basename(file, '.png') + '.webp');
    const { size: before } = await import('fs').then(fs => fs.promises.stat(src));
    await sharp(src).webp({ quality: 90 }).toFile(dest);
    const { size: after } = await import('fs').then(fs => fs.promises.stat(dest));
    const pct = Math.round((1 - after / before) * 100);
    console.log(`${file} → ${basename(dest)}  ${(before/1024).toFixed(0)}KB → ${(after/1024).toFixed(0)}KB  (-${pct}%)`);
}
