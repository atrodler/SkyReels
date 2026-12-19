// Text-only posts in the full post view, round 1 (owner 2026-12-15: "¿cómo rediseñarías los posts de solo texto?").
// Run: node docs/history/design/text-posts/round1.cjs → text-posts.png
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
const LONG = 'Spent the whole morning fixing a bug that turned out to be a missing comma. Programming is humbling. Anyway, coffee time ☕';
const SHORT = 'gm ☀️';
const AV = (s = 36) => `<span class="rounded-full flex-shrink-0 border border-white/20" style="width:${s}px;height:${s}px;background:radial-gradient(circle at 35% 30%,#fde68a,#f97316 55%,#9a3412)"></span>`;

// The app's chrome on every screen (unchanged).
const top = `<div class="absolute top-0 inset-x-0 h-[50px] flex items-center justify-between px-2.5 z-30">
  <span class="w-9 h-9 rounded-full bg-black/40 border border-white/15 flex items-center justify-center">${I('Menu', 17)}</span>
  <span class="h-9 px-1 rounded-full bg-black/40 border border-white/15 flex items-center gap-1 text-[11px] font-bold"><span class="px-2 text-zinc-300">Following</span><span class="px-2.5 h-7 rounded-full bg-white text-black flex items-center">Discover</span>${I('Zap', 14, 2, 'mx-1.5 text-zinc-300')}</span>
  <span class="w-9 h-9 rounded-full bg-black/40 border border-white/15 flex items-center justify-center">${I('Bell', 16)}</span></div>`;
const act = (n, t) => `<div class="flex flex-col items-center gap-0.5"><span class="w-9 h-9 rounded-full bg-black/30 border border-white/15 flex items-center justify-center">${I(n, 16)}</span>${t ? `<span class="text-[9px] font-bold">${t}</span>` : ''}</div>`;
const actions = `<div class="absolute right-2 bottom-[62px] flex flex-col items-center gap-2 z-30"><span class="text-white/80">${I('Ellipsis', 16)}</span>${act('Heart', '345')}${act('MessageCircle', '3')}${act('Repeat2', '12')}${act('Share2')}</div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[50px] bg-black flex items-center justify-around z-30 text-zinc-400">${I('House', 18, 2, 'text-white')}${I('Compass', 18)}<span class="w-10 h-8 rounded-xl bg-white text-black flex items-center justify-center">${I('Plus', 18, 2.5)}</span>${I('MessageCircle', 18)}${I('User', 18)}</div>`;
// Bottom author line; `caption` repeats the text (today) or not.
const author = (caption) => `<div class="absolute left-3 right-14 bottom-[60px] z-30"><div class="flex items-center gap-2 mb-1.5">${AV(28)}<span class="h-6 px-2 rounded-full bg-black/40 border border-white/15 text-[10px] font-bold flex items-center gap-1">nadia.bsky.social <span class="w-3.5 h-3.5 rounded bg-blue-500 flex items-center justify-center">${I('Check', 9, 3.5)}</span></span><span class="text-[10px] text-zinc-400">10m</span></div>${caption ? `<p class="text-[10.5px] leading-snug text-zinc-100">${caption}</p>` : ''}</div>`;
const phone = (bg, middle, caption, label, sub, wide = false) => `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[11px] text-zinc-500 mb-2 leading-tight h-[44px]">${sub}</div>
  <div class="relative rounded-[28px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${bg}<div class="absolute left-0 ${wide ? 'right-0' : 'right-[50px]'} top-[50px] bottom-[50px] flex items-center justify-center">${middle}</div>${top}${actions}${author(caption)}${dock}</div></div>`;

// Today: big heavy centred text over the author's blurred picture; the caption repeats it.
const bgToday = `<div class="absolute inset-0" style="background:radial-gradient(circle at 50% 40%,#0e4a5c,#06222b 70%)"></div>`;
const today = (t) => phone(bgToday, `<p class="px-6 text-center font-black tracking-tighter leading-tight ${t.length > 40 ? 'text-[23px]' : 'text-[34px]'}">${t}</p>`, t, 'Today', 'Heavy, centred and big at any length; the same text again at the bottom', true);

// A · The post as a card: like a post in Bluesky, readable size, nothing repeated.
const bgA = `<div class="absolute inset-0" style="background:radial-gradient(circle at 30% 25%,rgba(249,115,22,.45),transparent 55%),radial-gradient(circle at 80% 75%,rgba(154,52,18,.5),transparent 55%),#0b0b0d"></div>`;
const cardA = (t) => `<div class="ml-3.5 mr-1 mb-16 w-full rounded-[22px] bg-white/[0.07] backdrop-blur-2xl border border-white/15 p-4 shadow-[0_20px_50px_rgba(0,0,0,.5)]">
  <div class="flex items-center gap-2 mb-2.5">${AV(32)}<div class="leading-tight"><div class="text-[12px] font-bold">Nadia Ríos</div><div class="text-[10px] text-zinc-400">@nadia.bsky.social · 10m</div></div></div>
  <p class="${t.length > 40 ? 'text-[16px]' : 'text-[28px] font-bold'} leading-snug text-zinc-50">${t}</p></div>`;
const A = (t) => phone(bgA, cardA(t), '', 'A · A post card', 'Glass card with the author on top, like a post in Bluesky; colours from the author’s picture; no caption at the bottom');

// B · Editorial: left aligned, big quote mark, size by length.
const bgB = `<div class="absolute inset-0" style="background:linear-gradient(160deg,#1c1917,#0c0a09 60%)"></div>`;
const midB = (t) => `<div class="pl-6 pr-2 w-full mb-16"><div class="text-[64px] leading-[0.6] font-black text-orange-400/80 mb-2" style="font-family:Georgia,serif">“</div>
  <p class="${t.length > 40 ? 'text-[21px]' : 'text-[44px]'} leading-[1.22] font-semibold tracking-tight text-stone-100" style="font-family:Georgia,serif">${t}</p>
  <div class="mt-4 flex items-center gap-2 text-[11px] text-stone-400"><span class="w-6 h-px bg-stone-500"></span>Nadia Ríos</div></div>`;
const B = (t) => phone(bgB, midB(t), '', 'B · Editorial', 'Left aligned like a quote, a serif type; big when short, smaller when long; signed under it');

// C · Colour of the author: a soft gradient from their picture, text left, medium weight.
const bgC = `<div class="absolute inset-0" style="background:linear-gradient(170deg,#7c2d12 0%,#431407 45%,#0b0b0d 85%)"></div><div class="absolute w-[300px] h-[300px] rounded-full -left-20 -top-16 blur-[70px]" style="background:#fb923c;opacity:.45"></div>`;
const midC = (t) => `<div class="pl-6 pr-2 w-full mb-16"><p class="${t.length > 40 ? 'text-[22px]' : 'text-[52px]'} leading-[1.25] font-bold tracking-tight">${t}</p></div>`;
const C = (t) => phone(bgC, midC(t), '', 'C · The author’s colour', 'A gradient from the author’s picture (like the profile glow); left aligned, bold not black; no caption');

// D · Notebook: a paper-like sheet, dark, with lines.
const bgD = `<div class="absolute inset-0 bg-[#0b0b0d]"></div>`;
const midD = (t) => `<div class="ml-3.5 mr-1 mb-16 w-full rounded-[18px] border border-white/10 overflow-hidden" style="background:repeating-linear-gradient(#17171b 0 27px,#232329 27px 28px)">
  <div class="px-4 pt-3 pb-1 flex items-center justify-between text-[10px] text-zinc-500"><span class="flex items-center gap-1.5">${AV(18)}nadia.bsky.social</span><span>10m</span></div>
  <p class="px-4 pb-4 ${t.length > 40 ? 'text-[17px]' : 'text-[30px]'} leading-[28px] text-zinc-100" style="font-family:'Courier New',monospace">${t}</p></div>`;
const D = (t) => phone(bgD, midD(t), '', 'D · Notebook', 'A dark ruled sheet, typewriter letters; the author and time on the sheet');

const note = (t) => `<div class="text-[13px] text-zinc-400 max-w-[1250px] mt-1 mb-4 leading-snug">${t}</div>`;
const title = (t) => `<div class="text-[19px] font-black mt-6">${t}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1500px]"><div class="text-[26px] font-black">Text-only posts · full post view · round 1</div>
${note('The app around the post stays the same (top buttons, actions, author line, dock). What changes is the middle, the background and the text repeated at the bottom (today the text shows twice). Each option with a long post and a very short one. The author’s colours come from their real picture.')}
${title('A long post')}
<div class="flex gap-5">${today(LONG)}${A(LONG)}${B(LONG)}${C(LONG)}${D(LONG)}</div>
${title('A short post')}
<div class="flex gap-5">${today(SHORT)}${A(SHORT)}${B(SHORT)}${C(SHORT)}${D(SHORT)}</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1560, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'text-posts.png'), fullPage: true });
  await browser.close();
})();
