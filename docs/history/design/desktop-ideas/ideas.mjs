// Desktop: what could be better (owner 2026-12-27, "mostrame en forma de mockup"). Every picture is the real app (dist/)
// with the idea put on top. node docs/history/design/desktop-ideas/ideas.mjs <W> <idea number>   → <W>/i-<n>.jpg
// then sheet.mjs puts the titles.
import { createRequire } from 'node:module';
import { open } from './scene.mjs';
const { I } = createRequire(import.meta.url)('../../../design/kit.cjs');
const [W, N] = [process.argv[2], process.argv[3]];
const face = (n) => `https://img.mock.test/av-${n}`, pic = (n) => `https://img.mock.test/${n}`;
const GLASS = 'background:rgba(13,13,15,.96);border:1px solid rgba(255,255,255,.14);box-shadow:0 24px 70px rgba(0,0,0,.65);';
const row = 'display:flex;align-items:center;';
const kbd = (k) => `<span style="min-width:20px;height:20px;padding:0 6px;border-radius:6px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;color:#fff">${k}</span>`;
const cursor = (x, y, s = 26) => `<svg style="position:absolute;left:${x}px;top:${y}px;filter:drop-shadow(0 2px 4px rgba(0,0,0,.6));z-index:9" width="${s}" height="${s}" viewBox="0 0 24 24"><path d="M4 2l15 11.5-7 .8-3.6 6.4z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
const tip = (x, y, t, k) => `<div style="position:absolute;left:${x}px;top:${y}px;${row}gap:8px;height:32px;padding:0 7px 0 12px;border-radius:10px;font-size:12.5px;font-weight:700;${GLASS}">${t} ${kbd(k)}</div>`;

let page;
const add = (html) => page.evaluate((h) => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;inset:0;z-index:99999;color:#fff;font-family:Inter,sans-serif;pointer-events:none'; d.innerHTML = h; document.body.append(d); return Promise.all([...d.querySelectorAll('img')].map((i) => i.decode().catch(() => 0))); }, html);
const box = (s) => page.evaluate((s) => { const r = [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect()).find((r) => r.width && r.top > 0 && r.bottom < innerHeight); return { x: r.x, y: r.y, width: r.width, height: r.height }; }, s);
const key = async (...ks) => { for (const k of ks) { await page.keyboard.press(k); await page.waitForTimeout(k === 'g' ? 60 : 1000); } };
const shot = (n, o = {}) => page.screenshot({ path: `${W}/i-${n}.jpg`, type: 'jpeg', quality: 90, ...o });
/** The drawer that is open, as a small panel at a place, with nothing dark behind. */
const float = (style) => page.evaluate((style) => {
  const s = document.querySelector('[role="dialog"][data-with-keys]') ?? document.querySelector('[data-user-card]'); const w = s.parentElement;
  document.querySelectorAll('.bg-black\\/60.backdrop-blur-sm').forEach((e) => { if (e.getBoundingClientRect().width > 1000) e.style.display = 'none'; });
  s.style.cssText += ';transition:none!important;position:fixed;max-width:none;border-radius:24px;border:1px solid rgba(255,255,255,.14);background:rgba(13,13,15,.96);backdrop-filter:none;box-shadow:0 24px 70px rgba(0,0,0,.65);overflow:hidden;' + style;
  const grip = s.querySelector('[data-sheet-grip]') ?? [...s.querySelectorAll('div')].find((d) => { const r = d.getBoundingClientRect(); return r.height > 2 && r.height < 9 && r.width > 25 && r.width < 60; }); if (grip) grip.style.visibility = 'hidden';
  document.activeElement?.blur(); s.focus?.();
  document.querySelectorAll('body *').forEach((e) => { const r = e.getBoundingClientRect(); if (r.top < 60 && r.height < 80 && r.width > 0 && getComputedStyle(e).filter.includes('blur')) { e.style.transition = 'none'; e.style.filter = 'none'; e.style.opacity = '1'; } });
}, style);

const IDEAS = {
  // The post's menu beside its button; before: today's
  async 1() {
    await key('ArrowDown', '.'); await shot('1a'); await page.keyboard.press('Escape'); await page.waitForTimeout(600);
    const b = await box('[aria-label="More options"]'); await key('.');
    await float(`width:372px;left:${b.x - 372 - 12}px;bottom:${900 - b.y - 270}px;`); await page.waitForTimeout(400);
    await add(cursor(b.x + 14, b.y + 10)); await shot('1b');
  },
  // The author's card under the mouse, and the names of the buttons with their key
  async 2() {
    await key('ArrowDown'); const p = await box('[data-username-pill]'), l = await box('[aria-label="More options"]');
    await key('u'); await float(`width:392px;left:${p.x - 8}px;bottom:${900 - p.y + 12}px;`); await page.waitForTimeout(300);
    await add(cursor(p.x + 60, p.y + 12) + tip(l.x + l.width + 14, l.y + 40, 'Like', 'L')); await shot(2);
  },
  // A video's sound with a level, and the time bar with a picture of that moment
  async 3() {
    await page.waitForTimeout(600); const v = await page.evaluate(() => { const r = [...document.querySelectorAll('[data-active] video')].map((e) => e.getBoundingClientRect()).find((r) => r.width); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
    const x = v.x + v.w * 0.62, y = v.y + v.h;
    await add(`<div style="position:absolute;left:${v.x + 14}px;top:${v.y + 14}px;${row}gap:12px;height:44px;padding:0 18px 0 13px;border-radius:22px;background:rgba(0,0,0,.72);border:1px solid rgba(255,255,255,.18)">${I('Volume2', 20)}<span style="position:relative;width:120px;height:4px;border-radius:2px;background:rgba(255,255,255,.28)"><span style="position:absolute;left:0;top:0;height:4px;width:62%;border-radius:2px;background:#fff"></span><span style="position:absolute;left:calc(62% - 7px);top:-5px;width:14px;height:14px;border-radius:50%;background:#fff"></span></span></div>
      <div style="position:absolute;left:${x - 52}px;top:${y - 206}px;width:104px;text-align:center"><div style="width:104px;height:156px;border-radius:14px;border:2px solid #fff;background:url(${pic('snowfall')}) 45% 70%/135%;box-shadow:0 12px 34px rgba(0,0,0,.6)"></div><span style="display:inline-block;margin-top:8px;font-size:12px;font-weight:800;background:rgba(0,0,0,.75);padding:3px 9px;border-radius:9px">0:14</span></div>
      <div style="position:absolute;left:${v.x + 14}px;top:${y - 7}px;width:${v.w - 28}px;height:6px;border-radius:3px;background:rgba(255,255,255,.3)"><div style="width:34%;height:6px;border-radius:3px;background:#fff"></div><div style="position:absolute;left:${x - v.x - 14 - 1}px;top:-3px;width:2px;height:12px;background:#fff"></div></div>${cursor(x - 4, y - 3)}`); await shot(3);
  },
  // The video goes on in a small window on the other pages
  async 4() {
    await key('g', 't'); await page.waitForTimeout(900);
    const c = (ic) => `<span style="width:34px;height:34px;border-radius:50%;background:rgba(0,0,0,.62);border:1px solid rgba(255,255,255,.18);${row}justify-content:center">${I(ic, 16, 2.4)}</span>`;
    await add(`<div style="position:absolute;right:30px;bottom:30px;width:216px;height:324px;border-radius:22px;overflow:hidden;background:url(${pic('snowfall')}) center/cover;border:1px solid rgba(255,255,255,.25);box-shadow:0 26px 80px rgba(0,0,0,.8)"><div style="position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,.45),transparent 30%,transparent 55%,rgba(0,0,0,.8))"></div>
      <div style="position:absolute;top:10px;left:10px;right:10px;${row}justify-content:space-between">${c('Maximize2')}${c('X')}</div>
      <div style="position:absolute;bottom:14px;left:12px;right:12px"><div style="${row}gap:8px;margin-bottom:10px"><img src="${face('kai')}" style="width:26px;height:26px;border-radius:50%"><b style="font-size:12px;flex:1">Kai Moreno</b>${c('Pause')}${c('Volume2')}</div><div style="height:3px;border-radius:2px;background:rgba(255,255,255,.3)"><div style="width:45%;height:3px;border-radius:2px;background:#fff"></div></div></div></div>`); await shot(4);
  },
  // Looking closely at a photo
  async 5() {
    await key('ArrowDown', 'f'); await page.waitForTimeout(500);
    await add(`<div style="position:absolute;inset:0;background:url(${pic('hut')}) 42% 27%/2000px"></div>
      <div style="position:absolute;right:26px;bottom:26px;width:128px;aspect-ratio:.707;border-radius:14px;border:1px solid rgba(255,255,255,.4);background:url(${pic('hut')}) center/100% 100%;box-shadow:0 14px 40px rgba(0,0,0,.6);overflow:hidden"><div style="position:absolute;left:12%;top:19%;width:72%;height:32%;border:2px solid #fff;border-radius:6px;box-shadow:0 0 0 300px rgba(0,0,0,.5)"></div></div>
      <div style="position:absolute;left:50%;bottom:26px;transform:translateX(-50%);${row}gap:14px;height:46px;padding:0 18px;border-radius:23px;font-size:13.5px;font-weight:800;${GLASS}">${I('Minus', 18)}<span>200%</span>${I('Plus', 18)}<span style="width:1px;height:20px;background:rgba(255,255,255,.2)"></span><span style="color:#d4d4d8;font-weight:600">Fit</span></div>
      <div style="position:absolute;right:26px;top:24px;width:44px;height:44px;border-radius:50%;${row}justify-content:center;${GLASS}">${I('X', 20)}</div>${cursor(800, 380).replace(/<svg[\s\S]*<\/svg>/, `<div style="position:absolute;left:800px;top:380px;filter:drop-shadow(0 2px 5px #000)">${I('Hand', 32, 2)}</div>`)}`); await shot(5);
  },
  // Go anywhere by writing
  async 6() {
    await key('ArrowDown'); const it = (ic, t, d, on, right = '') => `<div style="${row}gap:12px;height:48px;padding:0 14px;border-radius:14px;${on ? 'background:rgba(255,255,255,.12)' : ''}">${ic}<div style="flex:1"><div style="font-size:14px;font-weight:700">${t}</div>${d ? `<div style="font-size:11.5px;color:#a1a1aa;margin-top:1px">${d}</div>` : ''}</div>${right}</div>`;
    const im = (n, sq) => `<img src="${face(n)}" style="width:32px;height:32px;border-radius:${sq ? 10 : 16}px;object-fit:cover">`, ic = (n) => `<span style="width:32px;${row}justify-content:center;color:#d4d4d8">${I(n, 18)}</span>`;
    const g = (t) => `<div style="font-size:10px;font-weight:900;letter-spacing:.15em;color:#a1a1aa;padding:12px 14px 6px">${t}</div>`;
    await add(`<div style="position:absolute;inset:0;background:rgba(0,0,0,.45)"></div><div style="position:absolute;left:50%;top:150px;transform:translateX(-50%);width:600px;border-radius:26px;overflow:hidden;${GLASS}">
      <div style="${row}gap:12px;height:62px;padding:0 20px;border-bottom:1px solid rgba(255,255,255,.1);font-size:18px;font-weight:600">${I('Search', 20)}<span>n<span style="border-left:2px solid #60a5fa;margin-left:2px"></span></span><span style="flex:1"></span>${kbd('Esc')}</div>
      <div style="padding:4px 8px 10px">${g('MY FEEDS')}${it(im('stars', 1), 'Night Sky', 'Stars, full moons and long exposures.', 1, kbd('↵'))}${g('PEOPLE')}${it(im('nora'), 'Nora Vale', 'noravale.com')}${g('GO TO')}${it(ic('Bell'), 'Notifications', '', 0, `<span style="${row}gap:4px">${kbd('G')}${kbd('N')}</span>`)}${it(ic('Plus'), 'New post', '', 0, kbd('N'))}
      <div style="border-top:1px solid rgba(255,255,255,.1);margin:8px 0 6px"></div>${it(ic('Search'), 'Search “n” in Bluesky', '')}</div></div>`); await shot(6);
  },
  // A photo dragged from the computer, or pasted
  async 7() {
    await key('ArrowDown');
    await add(`<div style="position:absolute;inset:0;background:rgba(0,0,0,.62)"></div><div style="position:absolute;inset:16px;border:2px dashed rgba(255,255,255,.55);border-radius:30px"></div>
      <div style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center"><div style="margin:0 auto 20px;width:76px;height:76px;border-radius:26px;background:#fff;color:#000;${row}justify-content:center">${I('ImagePlus', 34)}</div><div style="font-size:26px;font-weight:800">Drop to start a post</div><div style="font-size:14px;color:#d4d4d8;margin-top:10px">Up to 4 photos or one video. You can also paste with ${kbd('Ctrl')} ${kbd('V')}</div></div>
      <div style="position:absolute;left:930px;top:560px;transform:rotate(-6deg)"><img src="${pic('lake')}" style="width:150px;height:200px;object-fit:cover;border-radius:12px;border:3px solid #fff;box-shadow:0 20px 50px rgba(0,0,0,.7)"></div>${cursor(1010, 670, 30)}`); await shot(7);
  },
  // Two columns at once on a wide screen (two real pictures side by side)
  async 8() {
    await key('ArrowDown', 'c'); await page.waitForTimeout(700); await shot('8a'); await key('g', 'n'); await page.waitForTimeout(700); await shot('8b');
  },
  // A profile's tiles: a video plays under the mouse, the right button has a menu
  async 9() {
    await key('ArrowDown', 'u'); await page.locator('[data-user-card] [data-profile-avatar]').evaluate((e) => e.click()); await page.waitForTimeout(1800);
    const t = await page.evaluate(() => [...document.querySelectorAll('.desk-tile')].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.top > 0 && r.top < 700 && r.left > 240 && document.elementFromPoint(r.x + r.width / 2, r.y + 40)?.closest('.desk-tile')).map((r) => [r.x, r.y, r.width, r.height]));
    const [a, b] = [t[1], t[3]]; const m = (ic, x, k = '', red = '') => `<div style="${row}gap:11px;height:36px;padding:0 10px;border-radius:10px;font-size:13px;font-weight:600;${red}">${I(ic, 16)}<span style="flex:1">${x}</span>${k ? kbd(k) : ''}</div>`;
    const line = '<div style="height:1px;background:rgba(255,255,255,.1);margin:5px 8px"></div>';
    await add(`<div style="position:absolute;left:${a[0]}px;top:${a[1]}px;width:${a[2]}px;height:${a[3]}px;border-radius:12px;overflow:hidden;background:url(${pic('waves')}) center/cover;box-shadow:0 0 0 2px #fff"><div style="position:absolute;inset:0;background:linear-gradient(transparent 60%,rgba(0,0,0,.75))"></div><span style="position:absolute;top:9px;right:9px;font-size:11px;font-weight:800;background:rgba(0,0,0,.7);padding:3px 8px;border-radius:9px">0:21</span><div style="position:absolute;left:10px;right:10px;bottom:10px;height:3px;border-radius:2px;background:rgba(255,255,255,.35)"><div style="width:40%;height:3px;background:#fff"></div></div></div>${cursor(a[0] + a[2] * 0.55, a[1] + a[3] * 0.5)}
      <div style="position:absolute;left:${b[0]}px;top:${b[1]}px;width:${b[2]}px;height:${b[3]}px;border-radius:12px;box-shadow:0 0 0 2px #fff"></div><div style="position:absolute;left:${b[0] + b[2] * 0.6}px;top:${b[1] + 60}px;width:246px;padding:7px;border-radius:18px;${GLASS}">${m('ExternalLink', 'Open in a new tab')}${m('Heart', 'Like', 'L')}${m('Bookmark', 'Save', 'B')}${m('Share2', 'Share', 'S')}${line}${m('Link', 'Copy link')}${m('Download', 'Save photo')}${line}${m('Ellipsis', 'More', '.')}</div>${cursor(b[0] + b[2] * 0.6 - 6, b[1] + 50)}`); await shot(9);
  },
  // The browser around it: the count in the tab, an address for each thing, a notice from the system
  async 10() {
    await key('ArrowDown'); await page.setViewportSize({ width: 1440, height: 812 }); await page.waitForTimeout(700);
    await add(`<div style="position:absolute;right:22px;top:22px;width:392px;border-radius:18px;padding:14px;${row}gap:13px;background:rgba(38,38,42,.98);border:1px solid rgba(255,255,255,.14);box-shadow:0 24px 70px rgba(0,0,0,.7)"><img src="${face('nora')}" style="width:46px;height:46px;border-radius:50%"><div style="flex:1"><div style="${row}justify-content:space-between;font-size:11px;color:#a1a1aa"><span>SkyReels</span><span>now</span></div><div style="font-size:13.5px;font-weight:700;margin-top:3px">Nora Vale replied to you</div><div style="font-size:12.5px;color:#d4d4d8;margin-top:3px">What a morning! Save me a spot next time 🎈</div></div></div>`); await shot(10);
  },
};
const s = await open(+N === 8 ? 1500 : 1440, +N === 8 ? 1000 : 900, 1.5); page = s.page;
page.on('pageerror', (e) => console.log(N, e.message));
await IDEAS[N](); await s.close();
