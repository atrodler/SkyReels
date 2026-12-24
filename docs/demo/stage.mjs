// The stage for the demo videos: the real app (dist/, run `npm run build` first) recorded one picture at a time. The
// page's clock, its animations and its videos only move when told to (16 ms a picture): the result is perfectly smooth.
import { chromium } from '@playwright/test';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

/** `scale`: pictures of 390 × scale pixels. `setup(tools)` prepares the fake Bluesky before the app opens. */
export async function openStage({ work, name, every = 1, scale = 2, setup, firstText }) {
const DIST = new URL('../../dist/', import.meta.url).pathname;
const art = (f) => path.join(work, 'art', f);
const out = path.join(work, 'frames-' + name);
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });

// ── The app's files, and the demo's video (with byte ranges, so it can be moved picture by picture)
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webm': 'video/webm', '.webmanifest': 'application/json' };
const server = http.createServer((q, r) => {
  const p = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  const file = p.endsWith('.webm') ? art(p.slice(1)) : path.join(DIST, p === '/' ? 'index.html' : p);
  if (!fs.existsSync(file)) { r.writeHead(404); return r.end(); }
  let b = fs.readFileSync(file);
  // Only in the recording: the invented server skyreels.social counts as a known one, so its people get the name + server pill.
  if (/constants-.*\.js$/.test(p)) b = Buffer.from(b.toString().replace('`bsky.social`,`atm.blue`', '`bsky.social`,`skyreels.social`,`atm.blue`'));
  const type = TYPES[path.extname(file)] ?? 'application/octet-stream';
  const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? '');
  if (!m) { r.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': b.length }); return r.end(b); }
  const a = +m[1], z = m[2] ? +m[2] : b.length - 1;
  r.writeHead(206, { 'content-type': type, 'content-range': `bytes ${a}-${z}/${b.length}`, 'content-length': z - a + 1 }); r.end(b.subarray(a, z + 1));
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined, args: ['--disable-lcd-text', '--font-render-hinting=none', '--autoplay-policy=no-user-gesture-required', /* every piece of the screen drawn before the picture is taken */ '--run-all-compositor-stages-before-draw', '--disable-checker-imaging', '--disable-new-content-rendering-timeout', '--disable-image-animation-resync', '--force-gpu-mem-available-mb=4096'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block', locale: 'en-US', timezoneId: 'UTC' });
const page = await context.newPage();
page.on('pageerror', (e) => console.log('page error:', e.message));
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text().slice(0, 200)));
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const answer = (re, body) => page.route(re, (route) => (route.request().method() === 'OPTIONS' ? route.fallback() : route.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(typeof body === 'function' ? body(new URL(route.request().url()).searchParams) : body) })));
await setup({ page, answer, base });
await page.route(/img\.mock\.test/, (route) => {
  const n = new URL(route.request().url()).pathname.slice(1).replace(/^av-/, '');
  const f = art(n + '.jpg');
  return route.fulfill({ status: 200, headers: { ...CORS, 'cache-control': 'max-age=9999' }, contentType: 'image/jpeg', body: fs.readFileSync(fs.existsSync(f) ? f : art('stars.jpg')) });
});
await page.addInitScript(() => {
  localStorage.setItem('skyreels_hide_text_only', '0');
  // Touches carry the page's own clock (how fast a swipe was).
  Object.defineProperty(Event.prototype, 'timeStamp', { get() { return performance.now(); } });
  // A playing video only advances when `__tick` says so.
  const P = HTMLMediaElement.prototype; const real = Object.getOwnPropertyDescriptor(P, 'currentTime'); const stop = P.pause;
  Object.defineProperty(P, 'paused', { get() { return !this.__on; } });
  P.play = function () { if (!this.__on) { this.__on = true; this.dispatchEvent(new Event('play')); this.dispatchEvent(new Event('playing')); } return Promise.resolve(); };
  P.pause = function () { stop.call(this); if (this.__on) { this.__on = false; this.dispatchEvent(new Event('pause')); } };
  const at = new WeakMap(); window.__held = false;
  window.__hold = () => {
    for (const a of document.getAnimations()) {
      if (at.has(a) || a.playState === 'finished' || a.playState === 'idle') continue;
      try { const t = window.__held ? 0 : Number(a.currentTime) || 0; a.pause(); a.currentTime = t; at.set(a, t); } catch { /* scroll-driven */ }
    }
  };
  // One that starts between two pictures (a finger, an answer that arrives) would run in real time until the next: it waits at 0.
  for (const e of ['transitionrun', 'animationstart']) document.addEventListener(e, () => window.__held && window.__hold(), true);
  // Only in the recording: the profile card's height grows from where it is (in the app it jumps to full height at once,
  // because a height of its own, `auto`, can't be animated).
  window.addEventListener('touchend', () => { const c = document.querySelector('[data-user-card]'); if (c) { c.style.height = c.offsetHeight + 'px'; void c.offsetHeight; c.style.boxShadow = '0 260px 0 0 #000'; } }, true); // the shadow: nothing shows under it while it grows
  window.__tick = async (ms) => {
    for (const a of document.getAnimations()) {
      if (!at.has(a)) continue;
      const t = at.get(a) + ms; at.set(a, t);
      const end = a.effect?.getComputedTiming().endTime ?? 0;
      if (t >= end) { at.delete(a); try { a.finish(); } catch { a.cancel(); } } else a.currentTime = t;
    }
    await Promise.all([...document.querySelectorAll('video')].filter((v) => v.__on && v.readyState > 0).map((v) => new Promise((ok) => {
      const t = real.get.call(v) + ms / 1000; const done = () => { v.removeEventListener('seeked', done); ok(); };
      v.addEventListener('seeked', done); real.set.call(v, t >= v.duration - 0.03 ? 0 : t);
    })));
  };
});

await page.goto(base);
// The tiles' feed names are real community feeds: not next to invented pictures.
await page.addStyleTag({ content: '[data-explore-source]{display:none!important} *{caret-animation:manual!important}' /* the text cursor stays on: it blinks on the real clock, not on ours */ });
await page.getByText(firstText).first().waitFor({ timeout: 15000 }).catch(async (e) => { await page.screenshot({ path: path.join(work, `fail-${name}.png`) }); throw e; });
await page.waitForLoadState('networkidle');
await page.waitForTimeout(2500);
const cdp = await context.newCDPSession(page);

// ── Pictures, 16 ms apart
let STEP = 16; let n = 0; // STEP: the app's ms a picture; less is slower (`pace`)
const pace = (ms = 16) => { STEP = ms; }; const fingers = []; let filming = false, again = 0;
const start = async () => {
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 1000));
  await page.evaluate(() => { window.__hold(); window.__held = true; });
};
const frame = async () => {
  await page.clock.runFor(STEP);
  await page.evaluate(async (ms) => { await window.__tick(ms); window.__hold(); }, STEP);
  if (!filming) return;
  const [from, to] = (process.env.ONLY ?? '0-99999').split('-'); // ONLY=900-1100: just those pictures, for checking
  if (n % +every === 0 && n >= +from && n <= +to) {
    // Nothing moves between pictures, so two in a row are the same: if not, the first had pieces still to draw (black boxes).
    const shoot = async () => (await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 95, clip: { x: 0, y: 0, width: 390, height: 844, scale } })).data;
    let a = await shoot(); for (let i = 0; i < 6; i++) { const b = await shoot(); const same = a === b; a = b; if (same) break; again++; }
    fs.writeFileSync(path.join(out, String(n).padStart(4, '0') + '.jpg'), Buffer.from(a, 'base64'));
  }
  n++;
};
/** The first pictures after an action give the fake server real time to answer (the page's clock stands still). */
const wait = async (ms) => { for (let i = 0; i < Math.round(ms / STEP); i++) { if (i < 25) await page.waitForTimeout(25); await frame(); } };
const touch = async (type, p) => { fingers.push({ f: n, type, ...p }); await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] }); };
const tap = async (x, y) => { await touch('touchStart', { x, y }); await wait(64); await touch('touchEnd'); };
/** The first match that is on the screen (the app keeps its other pages beside it). */
const spot = async (loc) => {
  for (const l of await loc.all()) { const b = await l.boundingBox(); if (b && b.width && b.x + b.width / 2 > 0 && b.x + b.width / 2 < 390 && b.y + b.height / 2 > 0 && b.y + b.height / 2 < 844) return b; }
  return null;
};
const tapOn = async (loc) => { const b = await spot(loc); if (!b) throw new Error('not on the screen: ' + loc); await tap(b.x + b.width / 2, b.y + b.height / 2); };
/** A finger that starts and ends gently but leaves the screen still moving. */
const swipe = async (x0, y0, x1, y1, ms = 210) => {
  await touch('touchStart', { x: x0, y: y0 }); const k = Math.round(ms / STEP);
  for (let i = 1; i <= k; i++) { await frame(); const t = i / k; const e = t * t * (2 - t) ; await touch('touchMove', { x: x0 + (x1 - x0) * e, y: y0 + (y1 - y0) * e }); }
  await touch('touchEnd');
};
const settle = async () => { for (let i = 0; i < 40; i++) { await frame(); await page.waitForTimeout(15); } };
const film = () => { filming = true; fingers.length = 0; };
/** Real time (not the video's) until something is there; then the page may need some of its own time too. */
const until = async (loc) => {
  for (let i = 0; i < 60; i++) { if (await spot(loc)) return; await page.waitForTimeout(40); }
  for (let i = 0; i < 90; i++) { await frame(); if (await spot(loc)) return; }
  throw new Error('not there: ' + loc);
};
/** The camera goes to a place of the screen (0–390, 0–844) and closer; `cam()` goes back to the whole phone. */
const camera = [];
const cam = (zoom = 1, x = 195, y = 422) => camera.push({ f: n, zoom, x, y });
/** From here on, the video goes `rate` times faster. */
const speed = (rate) => speeds.push({ f: n, rate });
const speeds = [];
/** Where the app changes at once: the montage fades from the picture before. */
const fade = (pictures = 14) => fades.push([n, pictures]);
const fades = [];
const camOn = async (loc, zoom) => { const b = await spot(loc) ?? await loc.first().boundingBox(); cam(zoom, b.x + b.width / 2, b.y + b.height / 2); };
/** Letters, a couple of pictures each. */
const type = async (text, pictures = 2) => { for (const c of text) { await page.keyboard.insertText(c); for (let i = 0; i < pictures; i++) await frame(); } };
const finish = async () => {
  fs.writeFileSync(path.join(work, name + '.json'), JSON.stringify({ frames: n, fingers, camera, speeds, fades }));
  console.log(name, n, 'pictures', again, 'taken again'); await browser.close(); server.close();
};
await start();
return { page, base, art, frame, wait, tap, tapOn, swipe, touch, settle, film, until, cam, camOn, speed, pace, fade, type, finish };
}
