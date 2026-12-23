// Puts the recorded scenes in a phone with captions and the closing card, and makes the video (60 pictures a second).
// node docs/demo/montage.mjs <work dir> <out.mp4> [only every nth picture: no video, for checking] [first picture to make again, keeping the earlier ones]
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const [work, outFile, every = '1', first = '0'] = process.argv.slice(2);
const read = (n) => JSON.parse(fs.readFileSync(path.join(work, n + '.json'), 'utf8'));
const downs = (c) => c.fingers.filter((e) => e.type === 'touchStart').map((e) => e.f);
const feed = read('feed'), profile = read('profile'), explore = read('explore');
const clips = [];
const add = (name, c, from = 0, len = c.frames - from, hold = 0, skip) => { const last = clips.at(-1); const start = last ? last.start + last.len + (last.hold ?? 0) - 17 : 0; clips.push({ name, fingers: c.fingers, from, len: len - (skip ? skip[1] - skip[0] : 0), start, hold, skip }); return start; };
add('feed', feed); const p = add('profile', profile, 0, profile.frames, 18, [172, 206]) /* the still moment while the card becomes the profile */, x = add('explore', explore, 0, explore.frames, 18);
clips[1].blends = [[208, 16]]; clips[2].blends = [[26, 12], [161, 28]]; // the grid, Explore opening, another topic
const endAt = x + 18 + explore.frames - 20, total = endAt + 175;
const d = downs(feed); // 0–2 swipes between posts · 3, 4 double tap · 5, 6 gallery · 7 comments
const caps = [
  { text: 'Bluesky, full screen', start: 34, end: d[2] + 6 }, { text: 'Swipe. Tap. Enjoy.', start: d[2] + 20, end: d[7] - 2 },
  { text: 'Join the conversation', start: d[7] + 12, end: p + 2 }, { text: 'Meet people', start: p + 16, end: x + 2 }, { text: 'Find your thing', start: x + 16, end: endAt + 6 },
];
console.log('seconds:', total / 60, caps.map((c) => `${(c.start / 60).toFixed(1)} ${c.text}`));
const T = { work: 'file://' + path.resolve(work), clips, caps, endAt };
const dir = path.join(work, 'final'); if (first === '0') fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined, args: ['--disable-lcd-text', '--allow-file-access-from-files'] });
const jobs = []; for (let f = +first; f < total; f += +every) jobs.push(f);
const WORKERS = 4, size = Math.ceil(jobs.length / WORKERS);
await Promise.all([...Array(WORKERS).keys()].map(async (w) => {
  const page = await (await browser.newContext({ viewport: { width: 1080, height: 1920 } })).newPage();
  await page.goto(new URL('./montage.html', import.meta.url).href); await page.evaluate((t) => window.setup(t), T); await page.evaluate(() => document.fonts.load('800 40px Inter'));
  const cdp = await page.context().newCDPSession(page);
  for (const f of jobs.slice(w * size, (w + 1) * size)) {
    await page.evaluate((n) => window.render(n), f);
    const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 96 });
    fs.writeFileSync(path.join(dir, String(f).padStart(5, '0') + '.jpg'), Buffer.from(data, 'base64'));
  }
}));
await browser.close();
if (every === '1') execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '60', '-i', path.join(dir, '%05d.jpg'), '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-map_metadata', '-1', '-movflags', '+faststart', outFile]);
