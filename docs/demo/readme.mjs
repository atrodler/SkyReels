// The README's pictures: the screens taken by `tour.mjs <W> readme`, with round corners on a see-through background (GitHub
// is white or black, as each person chose). node docs/demo/readme.mjs <W> → docs/images/
import path from 'node:path';
import fs from 'node:fs';
import sharp from 'sharp';

const W = process.argv[2], out = new URL('../images/', import.meta.url).pathname;
fs.mkdirSync(out, { recursive: true });
const PHONE = { w: 480, h: 1039, r: 44, gap: 40 };
/** A screen with round corners and a thin line around, so it doesn't melt into a black page. */
const screen = async (name, w, h, r) => {
  const shape = (extra) => Buffer.from(`<svg width="${w}" height="${h}"><rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${r}" ${extra}/></svg>`);
  const cut = await sharp(path.join(W, `shot-${name}.png`)).resize(w, h).composite([{ input: shape('fill="#fff"'), blend: 'dest-in' }]).png().toBuffer();
  return sharp(cut).composite([{ input: shape('fill="none" stroke="#7d8590" stroke-opacity="0.55" stroke-width="2"') }]).png().toBuffer();
};
const row = async (file, names) => {
  const { w, h, r, gap } = PHONE;
  const input = await Promise.all(names.map(async (n, i) => ({ input: await screen(n, w, h, r), left: i * (w + gap), top: 0 })));
  await sharp({ create: { width: names.length * (w + gap) - gap, height: h, channels: 4, background: '#0000' } }).composite(input).webp({ quality: 86 }).toFile(path.join(out, file));
};
await row('phone.webp', ['home', 'explore', 'profile', 'comments']);
await row('more.webp', ['gallery', 'composer', 'card', 'identity']);
await sharp(await screen('desktop', 2000, 1250, 28)).webp({ quality: 86 }).toFile(path.join(out, 'desktop.webp'));
for (const f of fs.readdirSync(out)) console.log(f, Math.round(fs.statSync(path.join(out, f)).size / 1024), 'KB');
