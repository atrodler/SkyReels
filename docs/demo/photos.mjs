// Real photos and videos for the tour, from Wikimedia Commons: photos that Unsplash gave as CC0, videos marked CC0.
// Nothing is kept in the repository: `node docs/demo/photos.mjs <W>` puts them in <W>/art as 1080 × 1920 pictures.
// The site limits how fast files can be taken, so it goes one by one and waits when told to (about 40 min in all);
// run it again to continue where it stopped. Each file's licence is read first: anything but CC0 stops the script.
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const out = path.join(process.argv[2], 'art'), raw = path.join(process.argv[2], 'raw');
fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(raw, { recursive: true });
// name in tour.mjs → [file on Commons, where to cut it from left (0) to right (1)]
export const PHOTOS = {
  balloons: ['Cappadocia, Turkey (Unsplash jt3DrVBcYy4).jpg'], hut: ['House in the mountain (Unsplash).jpg'], path: ['Autumn in a misty forest (Unsplash).jpg'],
  lake: ['Moraine Lake, Canada (Unsplash gLmPXl7fuZs).jpg'], moon: ['Moon rise at Haleakala Summit (Unsplash).jpg'], stars: ['Milky Way over a hill.jpeg'],
  jelly: ['Jellyfish (Unsplash D W-652G3KE).jpg'], sunset: ['Hug Point Sunset (Unsplash).jpg'], road: ['Road along steep mountains (Unsplash).jpg'],
  parrot: ['Hungry Parrot (Unsplash).jpg', 0.3], neon: ['Dotonbori, Osaka, Japan (Unsplash).jpg'], petals: ['Dew on pink petals (Unsplash).jpg', 0.75],
  valley: ['Waterfalls in Iceland (Unsplash lAQilfrd3bo).jpg'], trail: ['Autumn orchard path (Unsplash).jpg', 0.6], autumn: ['Autumn road from above (Unsplash).jpg', 0.4],
  pineapple: ['Dreamland Beach, Indonesia (Unsplash jb6HWarT3ok).jpg'], windows: ['Neon tinted windows (Unsplash).jpg'], cat: ['Cat face in sunlight (Unsplash).jpg', 0.45],
  dog: ['Dog on a log (Unsplash).jpg', 0.45], city: ['Lights On Manhattan Bridge (Unsplash).jpg', 0.8], forest: ['Foggy morning at the Gorge (Unsplash).jpg'],
  rain: ['Night Live (Unsplash).jpg'], falls: ['Bridge over a green waterfall (Unsplash).jpg'], alley: ['Colorful alleyway (Unsplash).jpg', 0.3],
  storm: ['Lightning Ground Storm (Unsplash).jpg'], breakfast: ['Avocado and Egg Toast (Unsplash).jpg'], dusk: ['Night colors (Unsplash).jpg'], coast: ['Waves in front of the mountains (Unsplash).jpg'],
};
// name → [file on Commons, first second used, where to cut it from left to right]
export const VIDEOS = {
  waves: ['Aerial Shot Of Sea With Speedboat.webm', 3, 0.355],
  snowfall: ['Sahalie Falls during Winter jm1101.webm', 10.4],
};
// Profile photos, cut from the photos: nobody's face. person → [photo, left, top, side] in its 1080 × 1920 pixels
export const FACES = { sol: ['dusk', 130, 480, 820], nora: ['road', 180, 80, 800], kai: ['moon', 240, 170, 560], lena: ['dog', 290, 820, 560], ivo: ['parrot', 330, 130, 560], mira: ['jelly', 60, 660, 960], teo: ['path', 60, 700, 960] };

const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const get = async (url) => {
  for (let i = 0; i < 40; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': 'demo-video-maker/1.0' } }).catch((e) => { if (e.cause?.code === 'ENOTFOUND') throw new Error('no network (behind a proxy, set NODE_USE_ENV_PROXY=1)'); return null; });
    if (r?.ok) return r;
    if (r && r.status !== 429 && r.status < 500) throw new Error(`${r.status} ${url}`);
    await wait((Number(r?.headers.get('retry-after')) || 10) + 5);
  }
  throw new Error('no answer: ' + url);
};
const api = async (q) => { for (let i = 0; i < 20; i++) { const d = await (await get('https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', ...q }))).json(); if (d.query) return d.query; await wait(8); } throw new Error('Commons is too busy'); };

const wanted = [...Object.entries(PHOTOS).map(([n, [f, at = 0.5]]) => ({ n, f, at })), ...Object.entries(VIDEOS).map(([n, [f, from, at = 0.5]]) => ({ n, f, from, at }))];
const pages = (await api({ prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: '1280', iiextmetadatafilter: 'LicenseShortName', titles: wanted.map((w) => 'File:' + w.f).join('|') })).pages;
const files = wanted.map((w) => { const p = pages.find((x) => x.title === 'File:' + w.f); if (!p?.imageinfo) throw new Error('not on Commons: ' + w.f); return { ...w, info: p.imageinfo[0] }; });
for (const { f, info } of files) if (info.extmetadata.LicenseShortName?.value !== 'CC0') throw new Error(`${f}: licence is ${info.extmetadata.LicenseShortName?.value}`);
console.log(files.length, 'files, all CC0');

for (const { n, f, at, from, info } of files) {
  const src = path.join(raw, n + (from === undefined ? '.jpg' : '.webm'));
  if (!fs.existsSync(src)) {
    const url = (from === undefined ? info.thumburl.replace('//thumb.', '//upload.') : info.url.replace('/commons/', '/commons/transcoded/') + '/' + info.url.split('?')[0].split('/').pop() + '.1080p.vp9.webm').split('?')[0]; // a video: its ready-made 1080p copy
    fs.writeFileSync(src, Buffer.from(await (await get(url)).arrayBuffer())); console.log(n, '←', f); await wait(3);
  }
  const fill = `scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920:(iw-1080)*${at}:(ih-1920)/2`;
  const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
  if (from === undefined) ff('-i', src, '-vf', fill, '-q:v', '2', path.join(out, n + '.jpg'));
  // Every picture of the video a key picture, so it can be moved through picture by picture.
  else if (!fs.existsSync(path.join(out, n + '.webm'))) {
    ff('-ss', String(from), '-t', '13', '-i', src, '-an', '-vf', fill + ',unsharp=5:5:0.5,fps=60', '-c:v', 'libvpx-vp9', '-g', '1', '-crf', '27', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '6', '-row-mt', '1', '-pix_fmt', 'yuv420p', path.join(raw, n + '-60.webm')); fs.renameSync(path.join(raw, n + '-60.webm'), path.join(out, n + '.webm'));
    ff('-i', path.join(out, n + '.webm'), '-frames:v', '1', '-q:v', '2', path.join(out, n + '.jpg'));
  }
}
for (const [n, [f, x, y, side]] of Object.entries(FACES)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(out, f + '.jpg'), '-vf', `crop=${side}:${side}:${x}:${y},scale=600:600:flags=lanczos`, '-q:v', '2', path.join(out, n + '.jpg')]);
console.log('ready');
