// Text-only posts in the full post view, round 4 (owner 2026-12-15): variations of round 3's E3 "Charcoal paper"
// for the serif style, without the horizontal rule.
// Run: node docs/history/design/text-posts/round4.cjs → serif-charcoal.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => {
  if (!icons[n]) throw new Error('icon ' + n);
  return S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));
};

const W = 270, H = 584;
const T300 = 'Spent the whole morning hunting a bug that turned out to be a single missing comma in a config file nobody had touched in two years. Programming is humbling, and so is explaining to the team why the fix is one character long. Anyway: coffee, a short walk, and then back to the next mystery. Wish me luck.';
const T120 = 'Spent the whole morning fixing a bug that turned out to be a missing comma. Programming is humbling. Anyway, coffee time ☕';
const T10 = 'gm ☀️';
const AV = (s = 28) => `<span class="rounded-full flex-shrink-0 border border-white/20" style="width:${s}px;height:${s}px;background:radial-gradient(circle at 35% 30%,#fde68a,#f97316 55%,#9a3412)"></span>`;

const top = (th) => { const pill = th.light ? 'bg-black/70 border-black/10' : 'bg-black/40 border-white/15'; return `<div class="absolute top-0 inset-x-0 h-[50px] flex items-center justify-between px-2.5 z-30">
  <span class="w-9 h-9 rounded-full ${pill} border flex items-center justify-center">${I('Menu', 17)}</span>
  <span class="h-9 px-1 rounded-full ${pill} border flex items-center gap-1 text-[11px] font-bold"><span class="px-2 text-zinc-300">Following</span><span class="px-2.5 h-7 rounded-full bg-white text-black flex items-center">Discover</span>${I('Zap', 14, 2, 'mx-1.5 text-zinc-300')}</span>
  <span class="w-9 h-9 rounded-full ${pill} border flex items-center justify-center">${I('Bell', 16)}</span></div>`; };
const act = (n, t, th) => `<div class="flex flex-col items-center gap-0.5"><span class="w-9 h-9 rounded-full ${th.light ? 'bg-black/70 border-black/10' : 'bg-black/30 border-white/15'} border flex items-center justify-center">${I(n, 16)}</span>${t ? `<span class="text-[9px] font-bold" style="color:${th.ink}">${t}</span>` : ''}</div>`;
const actions = (th) => `<div class="absolute right-2 bottom-[62px] flex flex-col items-center gap-2 z-30"><span style="color:${th.ink}">${I('Ellipsis', 16)}</span>${act('Heart', '345', th)}${act('MessageCircle', '3', th)}${act('Repeat2', '12', th)}${act('Share2', '', th)}</div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[50px] bg-black flex items-center justify-around z-30 text-zinc-400">${I('House', 18, 2, 'text-white')}${I('Compass', 18)}<span class="w-10 h-8 rounded-xl bg-white text-black flex items-center justify-center">${I('Plus', 18, 2.5)}</span>${I('MessageCircle', 18)}${I('User', 18)}</div>`;
// The author line only: the text is no longer repeated under it.
const author = (th) => `<div class="absolute left-3 right-14 bottom-[60px] z-30 flex items-center gap-2">${AV()}<span class="h-6 px-2 rounded-full ${th.light ? 'bg-black/75' : 'bg-black/40'} border border-white/15 text-[10px] font-bold flex items-center gap-1">nadia.bsky.social <span class="w-3.5 h-3.5 rounded bg-blue-500 flex items-center justify-center">${I('Check', 9, 3.5)}</span></span><span class="text-[10px]" style="color:${th.muted}">10m</span></div>`;
const gradBg = `<div class="absolute inset-0" style="background:radial-gradient(circle at 25% 20%,rgba(14,74,92,.9),transparent 60%),radial-gradient(circle at 85% 85%,rgba(30,58,138,.55),transparent 55%),#07090c"></div>`;

// Serif style, four sober / editorial backgrounds. th: page colours; light = a light page (darker buttons).
const GRAIN = `url('data:image/svg+xml;utf8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .5 0'/></filter><rect width='160' height='160' filter='url(#n)'/></svg>")}')`;
const THEMES = [
  { name: 'C1 · Charcoal', sub: 'Round 3’s E3 without the lines: warm dark grey, faint paper grain, gold quote mark.',
    bg: '#1c1b19', grain: .5, text: '#efe9de', quote: '#c9a86a', ink: '#e7e5e4', muted: '#948c80' },
  { name: 'C2 · Graphite', sub: 'A cooler, bluish grey; white letters and a silver quote mark. Less “old paper”, more modern print.',
    bg: '#18191c', grain: .5, text: '#eef0f3', quote: '#a9b0bb', ink: '#e7e5e4', muted: '#8b9099' },
  { name: 'C3 · Charcoal, more grain', sub: 'Stronger paper grain and slightly darker corners, like a photo of a printed page.',
    bg: 'radial-gradient(130% 90% at 40% 40%,#25231f,#121110 85%)', grain: 1, text: '#efe9de', quote: '#c9a86a', ink: '#e7e5e4', muted: '#948c80' },
  { name: 'C4 · Brown charcoal', sub: 'A warmer, browner grey with a terracotta quote mark; cosier, like an old book.',
    bg: '#211d18', grain: .6, text: '#f1e8dc', quote: '#c87a55', ink: '#e7e5e4', muted: '#9a8c7c' },
  { name: 'C5 · Charcoal, watermark quote', sub: 'The quote mark becomes a huge faint watermark behind the text, so it takes no room: the text starts higher and can be bigger.',
    bg: '#1c1b19', grain: .5, text: '#efe9de', quote: '#c9a86a', ink: '#e7e5e4', muted: '#948c80', watermark: true },
  { name: 'C6 · Charcoal, author’s colour', sub: 'C1 with the quote mark in the author’s colour (from their avatar): sober page, one personal touch.',
    bg: '#1c1b19', grain: .5, text: '#efe9de', quote: '#f08a3c', ink: '#e7e5e4', muted: '#948c80' },
];
const DARK = { ink: '#fff', muted: '#a1a1aa' };

const SANS = { cls: 'font-semibold tracking-[-0.01em]', family: "'Inter',sans-serif", lh: 1.28, max: 46 };
const SERIF = { cls: 'font-medium', family: "'Newsreader',serif", lh: 1.22, max: 50 };
// The text box: from under the top buttons to above the author line, left aligned; its size is fitted.
const box = (st, text, th) => {
  const quote = !th ? '' : th.watermark
    ? `<div class="absolute leading-none select-none pointer-events-none" style="color:${th.quote};opacity:.16;font-family:'Newsreader',serif;font-size:300px;left:-14px;top:-40px">“</div>`
    : `<div class="leading-none select-none" style="color:${th.quote};font-family:'Newsreader',serif;font-size:96px;height:54px;margin:-8px 0 4px -4px">“</div>`;
  return `<div class="absolute left-[18px] right-[16px] top-[62px] bottom-[100px] flex flex-col">${quote}
    <div data-fit data-max="${st.max}" class="flex-1 min-h-0 relative overflow-hidden"><span data-f0 style="float:right;width:0;"></span><span data-f1 style="float:right;clear:right;width:44px;height:2000px"></span><p class="${st.cls}" style="color:${th ? th.text : '#fafafa'};font-family:${st.family};line-height:${st.lh};text-align:left" lang="en">${text}</p></div></div>`;
};
const phone = (st, th, text, label) => {
  const t = th || DARK;
  const back = th ? `<div class="absolute inset-0" style="background:${th.bg}"></div>${th.grain ? `<div class="absolute inset-0 z-0" style="background-image:${GRAIN.replace(/"/g, '&quot;')};opacity:${th.grain * (th.light ? .5 : .25)};mix-blend-mode:${th.light ? 'multiply' : 'screen'}"></div>` : ''}` : gradBg;
  return `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300 mb-2">${label}</div>
  <div data-phone class="relative rounded-[28px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${back}${box(st, text, th)}${top(t)}${actions(t)}${author(t)}${dock}</div></div>`;
};
const variant = (th) => `<div><div class="text-[19px] font-black">${th.name}</div><div class="text-[13px] text-zinc-400 mt-1 mb-3 leading-snug h-[36px] w-[560px]">${th.sub}</div>
  <div class="flex gap-5">${phone(SERIF, th, T300, '300 characters')}${phone(SERIF, th, T120, '120 characters')}</div></div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1240px]"><div class="text-[26px] font-black">Text-only posts · Serif on charcoal, without the lines · round 4</div>
<div class="text-[13px] text-zinc-400 max-w-[1100px] mt-1 leading-snug">Six variations of E3. Always left aligned, the size fitted to the space; the buttons and the dock stay the same.</div>
<div class="grid grid-cols-2 gap-x-10 gap-y-10 mt-8">${THEMES.map(variant).join('')}</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.evaluate(() => document.fonts.ready);
  // Fit each text: the largest size (whole px) that fits, centred in its box; it keeps out of the actions column
  // (which starts 292 px from the phone's top).
  await pg.evaluate(() => {
    for (const el of document.querySelectorAll('[data-fit]')) {
      const p = el.querySelector('p'), f0 = el.querySelector('[data-f0]');
      const phoneTop = el.closest("[data-phone]").getBoundingClientRect().top;
      const actionsAt = phoneTop + 286 - el.getBoundingClientRect().top; // from the box's top
      const H = el.clientHeight;
      const tryIt = (size) => {
        p.style.fontSize = size + 'px';
        let off = 0;
        for (let i = 0; i < 3; i++) {
          el.style.paddingTop = off + 'px';
          f0.style.height = Math.max(0, actionsAt - off) + 'px';
          off = Math.max(0, Math.floor((H - p.offsetHeight) / 2));
        }
        el.style.paddingTop = off + 'px'; f0.style.height = Math.max(0, actionsAt - off) + 'px';
        return off + p.offsetHeight <= H;
      };
      let size = Number(el.dataset.max);
      while (size > 10 && !tryIt(size)) size--;
    }
  });
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(__dirname, 'serif-charcoal.png'), fullPage: true });
  await browser.close();
})();
