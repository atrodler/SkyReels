// Text-only posts in the full post view, round 2 (owner 2026-12-15): three styles to choose in Settings — sans,
// serif with a big opening quote, monospace — each filling the space as well as it can for a post of up to
// 300 characters (Bluesky's limit); left aligned or justified. The text's size is fitted to the space.
// Run: node docs/history/design/text-posts/round2.cjs → text-styles.png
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

const top = `<div class="absolute top-0 inset-x-0 h-[50px] flex items-center justify-between px-2.5 z-30">
  <span class="w-9 h-9 rounded-full bg-black/40 border border-white/15 flex items-center justify-center">${I('Menu', 17)}</span>
  <span class="h-9 px-1 rounded-full bg-black/40 border border-white/15 flex items-center gap-1 text-[11px] font-bold"><span class="px-2 text-zinc-300">Following</span><span class="px-2.5 h-7 rounded-full bg-white text-black flex items-center">Discover</span>${I('Zap', 14, 2, 'mx-1.5 text-zinc-300')}</span>
  <span class="w-9 h-9 rounded-full bg-black/40 border border-white/15 flex items-center justify-center">${I('Bell', 16)}</span></div>`;
const act = (n, t) => `<div class="flex flex-col items-center gap-0.5"><span class="w-9 h-9 rounded-full bg-black/30 border border-white/15 flex items-center justify-center">${I(n, 16)}</span>${t ? `<span class="text-[9px] font-bold">${t}</span>` : ''}</div>`;
const actions = `<div class="absolute right-2 bottom-[62px] flex flex-col items-center gap-2 z-30"><span class="text-white/80">${I('Ellipsis', 16)}</span>${act('Heart', '345')}${act('MessageCircle', '3')}${act('Repeat2', '12')}${act('Share2')}</div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[50px] bg-black flex items-center justify-around z-30 text-zinc-400">${I('House', 18, 2, 'text-white')}${I('Compass', 18)}<span class="w-10 h-8 rounded-xl bg-white text-black flex items-center justify-center">${I('Plus', 18, 2.5)}</span>${I('MessageCircle', 18)}${I('User', 18)}</div>`;
// The author line only: the text is no longer repeated under it.
const author = `<div class="absolute left-3 right-14 bottom-[60px] z-30 flex items-center gap-2">${AV()}<span class="h-6 px-2 rounded-full bg-black/40 border border-white/15 text-[10px] font-bold flex items-center gap-1">nadia.bsky.social <span class="w-3.5 h-3.5 rounded bg-blue-500 flex items-center justify-center">${I('Check', 9, 3.5)}</span></span><span class="text-[10px] text-zinc-400">10m</span></div>`;
const bg = `<div class="absolute inset-0" style="background:radial-gradient(circle at 25% 20%,rgba(14,74,92,.9),transparent 60%),radial-gradient(circle at 85% 85%,rgba(30,58,138,.55),transparent 55%),#07090c"></div>`;

// The text box: from under the top buttons to above the author line, from the left edge to the actions column.
// Its font size is fitted (largest that fits), as the app would do.
const STYLES = {
  sans: { cls: 'font-semibold tracking-[-0.01em]', family: "'Inter',sans-serif", lh: 1.28, max: 46 },
  serif: { cls: 'font-medium', family: "'Newsreader',serif", lh: 1.22, max: 50, quote: true },
  mono: { cls: 'font-medium', family: "'JetBrains Mono',monospace", lh: 1.42, max: 38 },
};
const box = (style, text, align) => {
  const st = STYLES[style];
  const quote = st.quote ? `<div class="text-orange-300/80 leading-none select-none" style="font-family:'Newsreader',serif;font-size:96px;height:54px;margin:-8px 0 4px -4px">“</div>` : '';
  // Full width above the actions column; beside it, the text keeps out of its way (two floats).
  return `<div class="absolute left-[18px] right-[16px] top-[62px] bottom-[100px] flex flex-col">${quote}
    <div data-fit data-max="${st.max}" class="flex-1 min-h-0 relative overflow-hidden"><span data-f0 style="float:right;width:0;"></span><span data-f1 style="float:right;clear:right;width:44px;height:2000px"></span><p class="${st.cls} text-zinc-50" style="font-family:${st.family};line-height:${st.lh};text-align:${align};${align === 'justify' ? 'hyphens:auto;-webkit-hyphens:auto;' : ''}" lang="en">${text}</p></div></div>`;
};
const phone = (style, text, align, label, sub) => `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[11px] text-zinc-500 mb-2 leading-tight h-[30px]">${sub}</div>
  <div data-phone class="relative rounded-[28px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${bg}${box(style, text, align)}${top}${actions}${author}${dock}</div></div>`;
const row = (style, name, sub) => `<div class="text-[19px] font-black mt-7">${name}</div><div class="text-[13px] text-zinc-400 mt-1 mb-3">${sub}</div>
  <div class="flex gap-5">${phone(style, T300, 'left', '300 characters · left', 'Bluesky’s longest post, left aligned')}${phone(style, T300, 'justify', '300 characters · justified', 'Straight edges on both sides, words split with hyphens')}${phone(style, T120, 'left', '120 characters · left', 'A usual post: the letters grow to fill the space')}${phone(style, T120, 'justify', '120 characters · justified', 'Short lines open gaps between words')}${phone(style, T10, 'left', 'Very short', 'As big as fits')}</div>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&family=Newsreader:opsz,wght@6..72,400;6..72,500;6..72,600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1500px]"><div class="text-[26px] font-black">Text-only posts · three styles to choose in Settings · round 2</div>
<div class="text-[13px] text-zinc-400 max-w-[1300px] mt-1 leading-snug">The text fills the free space between the top buttons, the actions column and the author line: its size is the largest that fits, so a 300-character post (Bluesky’s limit) still fits and a short one grows. The text is no longer repeated under the author. Settings → Content & Display → “Text posts”: Sans · Serif · Mono, and Left · Justified.</div>
${row('sans', 'Sans · Inter (the app’s font), semibold', 'Clean and modern; semibold instead of today’s heaviest weight so long posts read well.')}
${row('serif', 'Serif · Newsreader, with a big opening quote', 'Like a quote in a magazine; the quote mark in the author’s colour.')}
${row('mono', 'Mono · JetBrains Mono', 'Typewriter / code look; every letter the same width.')}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1560, height: 900 }, deviceScaleFactor: 1.5 });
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
  await pg.screenshot({ path: path.join(__dirname, 'text-styles.png'), fullPage: true });
  await browser.close();
})();
