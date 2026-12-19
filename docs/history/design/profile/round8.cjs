// Profile page, round 8 (owner 2026-12-13: G1 + the bar keeps the glow; a darker numbers box, still glass;
// how the profile card (no glow) becomes the full profile). Built on round 7:
// Profile page, round 7 (owner 2026-12-13: tabs at the bottom and the Reposts tab chosen (round 6); the header:
// option A's layout with D's glow behind it; scrolled, only the name stays in the top bar; suggestions welcome).
// Run: node docs/history/design/profile/round8.cjs → options-8.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const W = 320, H = 660;
const BANNER = 'background:radial-gradient(60% 80% at 80% 10%,#fbcfe8 0%,transparent 60%),linear-gradient(160deg,#1e3a8a 0%,#7c3aed 45%,#f97316 100%)';
const AV = 'background:radial-gradient(circle at 35% 30%,#fde68a,#f59e0b 55%,#9a3412)';
const TILES = [
  'linear-gradient(160deg,#0f766e,#5eead4)', 'linear-gradient(160deg,#1e3a8a,#60a5fa)', 'linear-gradient(160deg,#3f6212,#a3e635)',
  'linear-gradient(160deg,#7c2d12,#fb923c)', 'linear-gradient(160deg,#581c87,#c084fc)', 'linear-gradient(160deg,#164e63,#22d3ee)',
  'linear-gradient(160deg,#831843,#f472b6)', 'linear-gradient(160deg,#334155,#cbd5e1)', 'linear-gradient(160deg,#14532d,#4ade80)',
  'linear-gradient(160deg,#78350f,#fbbf24)', 'linear-gradient(160deg,#1e1b4b,#818cf8)', 'linear-gradient(160deg,#7f1d1d,#f87171)',
];
const AUTHORS = ['ana.photo', 'lux.films', 'nightbus', 'mar.dev', 'citylights', 'p.rojas', 'zines.ba', 'kodakgold', 'b.l', 'tram.ar', 'neon', 'olga'];
const BIO = 'Street photography in Buenos Aires, film and digital. Prints and zines at <span class="text-blue-400">bobrivera.com</span> — new series every month about the city at night…';
const TABS = [['Grid3x3', 'Posts'], ['Repeat2', 'Reposts'], ['MessageCircle', 'Replies'], ['Image', 'Media'], ['Clapperboard', 'Videos'], ['Hash', 'Feeds'], ['List', 'Lists'], ['Package', 'Starter packs']];

const glass = (icon, extra = '') => `<div class="w-10 h-10 rounded-full bg-black/40 backdrop-blur-xl border border-white/15 flex items-center justify-center text-white ${extra}">${I(icon, 18)}</div>`;
const topBar = (mini = false, me = false) => `<div class="absolute top-0 inset-x-0 h-[54px] z-20 ${mini ? 'bg-black/60 backdrop-blur-xl border-b border-white/10' : ''}">
  <div class="absolute left-3 top-[7px]">${glass('Menu')}</div>${me ? '' : `<div class="absolute left-[60px] top-[7px]">${glass('ArrowLeft')}</div>`}
  ${mini ? `<div class="absolute ${me ? 'left-[64px]' : 'left-[112px]'} top-[16px] text-[15px] font-black">${me ? 'Alice Mock' : 'Bob Rivera'}</div>` : ''}
  <div class="absolute right-[60px] top-[7px]">${glass('Ellipsis')}</div><div class="absolute right-3 top-[7px]">${glass('Bell')}<span class="absolute right-[9px] top-[8px] w-2 h-2 rounded-full bg-red-500"></span></div></div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[58px] bg-black border-t border-white/5 flex items-center justify-around px-3 z-30">
  ${I('House', 22, 2, 'text-zinc-400')}${I('Compass', 22, 2, 'text-zinc-400')}<span class="w-12 h-9 rounded-xl bg-white text-black flex items-center justify-center">${I('Plus', 22, 2.5)}</span>${I('MessageCircle', 22, 2, 'text-zinc-400')}<span class="w-12 h-10 rounded-2xl bg-white/10 flex items-center justify-center">${I('User', 22, 2, 'text-white')}</span></div>`;
const pill = (h, w) => `<span class="h-[${h}px] px-[${w}px] rounded-full"></span>`;
const stats = (cls = '') => `<div class="flex rounded-xl border border-white/10 bg-white/[0.03] h-12 ${cls}">${[['412', 'POSTS'], ['8,902', 'FOLLOWERS'], ['311', 'FOLLOWING']].map(([n, l], i) => `<div class="flex-1 flex flex-col items-center justify-center ${i ? 'border-l border-white/10' : ''}"><span class="text-[14px] font-black leading-none">${n}</span><span class="text-[7.5px] font-bold text-zinc-500 tracking-wider mt-1">${l}</span></div>`).join('')}</div>`;
const statsLine = (cls = '') => `<div class="text-[12px] text-zinc-400 ${cls}"><b class="text-white">412</b> posts · <b class="text-white">8,902</b> followers · <b class="text-white">311</b> following</div>`;
const statsCols = `<div class="flex justify-center gap-7 mt-3">${[['412', 'Posts'], ['8,902', 'Followers'], ['311', 'Following']].map(([n, l]) => `<div class="text-center"><div class="text-[16px] font-black leading-none">${n}</div><div class="text-[10px] text-zinc-500 mt-1">${l}</div></div>`).join('')}</div>`;
const sq = (icon) => `<span class="w-8 h-8 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center">${I(icon, 14)}</span>`;
const actions = (cls = '') => `<div class="flex items-center gap-2 ${cls}">${sq('MessageCircle')}<span class="flex-1 h-8 rounded-full bg-white text-black text-[13px] font-bold flex items-center justify-center">Follow</span>${sq('Link')}${sq('Share2')}</div>`;
const handlePill = `<span class="inline-flex items-center h-6 pl-2.5 pr-1 rounded-full bg-white/[0.07] border border-white/10 text-[11.5px] font-bold gap-1.5">bob.rivera.dev<span class="w-4 h-4 rounded-full bg-blue-500 flex items-center justify-center">${I('Check', 10, 3.5)}</span></span>`;
const tile = (i, { repost = false, pinned = false, h = 'aspect-[3/4]' } = {}) => `<div class="relative ${h}" style="background:${TILES[i % TILES.length]}">
  ${pinned ? `<span class="absolute left-1.5 top-1.5 h-[17px] px-1.5 rounded-full bg-black/45 backdrop-blur text-[8.5px] font-bold flex items-center gap-1">${I('Pin', 8, 3)}Pinned</span>` : ''}
  ${repost ? `<span class="absolute left-1.5 top-1.5 h-[17px] px-1.5 rounded-full bg-black/45 backdrop-blur text-[8.5px] font-bold flex items-center gap-1 max-w-[90%]"><span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${TILES[(i + 5) % 12]}"></span><span class="truncate">@${AUTHORS[i % 12]}</span></span>` : ''}
  <span class="absolute left-1.5 bottom-1.5 text-[9.5px] font-bold flex items-center gap-0.5">${I(repost ? 'Repeat2' : 'Heart', 9, 2.5)}${[345, '1.2k', 87, 940, 52, '2.4k'][i % 6]}</span></div>`;
const grid = (n, opts = {}, gap = 'gap-[2px]') => `<div class="grid grid-cols-3 ${gap}">${Array.from({ length: n }, (_, i) => tile(i + (opts.repost ? 3 : 0), { ...opts, pinned: !opts.repost && i === 0 })).join('')}</div>`;

// Tabs: today's row at the top, or a glass pill at the bottom like Explore's topic bar.
const tabsTop = (active = 0) => `<div class="flex items-center gap-1 px-2 py-2 bg-black">${TABS.map(([ic, l], i) => i === active ? `<span class="h-8 px-3 rounded-full bg-white text-black text-[12.5px] font-bold flex items-center gap-1.5 shrink-0">${I(ic, 14)}${l}</span>` : `<span class="w-8 h-8 flex items-center justify-center text-zinc-400 shrink-0">${I(ic, 16)}</span>`).join('')}</div>`;
const tabsBottom = (active = 0) => `<div class="absolute left-0 right-0 bottom-[68px] z-30 flex justify-center px-3"><div class="h-[42px] rounded-full bg-black/55 backdrop-blur-xl border border-white/10 flex items-center px-1 shadow-[0_8px_30px_rgba(0,0,0,0.45)]">
  ${TABS.map(([ic, l], i) => i === active ? `<span class="h-[32px] px-3 rounded-full bg-white text-black text-[12px] font-bold flex items-center gap-1.5 shrink-0">${I(ic, 14)}${l}</span>` : `<span class="w-[30px] h-[32px] flex items-center justify-center text-gray-300 shrink-0">${I(ic, 15)}</span>`).join('')}</div></div>`;
const tabsUnderline = (active = 0) => `<div class="flex gap-5 px-4 border-b border-white/10 overflow-hidden whitespace-nowrap bg-black">${TABS.map(([, l], i) => `<span class="py-2.5 text-[13px] font-bold shrink-0 ${i === active ? 'text-white border-b-2 border-white' : 'text-zinc-500'}">${l}</span>`).join('')}</div>`;
const tabsMore = (active = 0) => `<div class="absolute left-0 right-0 bottom-[68px] z-30 flex justify-center px-3"><div class="h-[42px] rounded-full bg-black/55 backdrop-blur-xl border border-white/10 flex items-center gap-0.5 px-1 shadow-[0_8px_30px_rgba(0,0,0,0.45)]">
  ${TABS.slice(0, 3).map(([ic, l], i) => `<span class="h-[32px] px-2.5 rounded-full ${i === active ? 'bg-white text-black' : 'text-gray-300'} text-[11.5px] font-bold flex items-center gap-1 shrink-0">${I(ic, 13)}${l}</span>`).join('')}
  <span class="w-[30px] h-[32px] flex items-center justify-center text-gray-300">${I('Ellipsis', 16)}</span></div></div>`;

const scroller = (inner) => `<div class="absolute inset-x-0 top-0 bottom-[58px] overflow-hidden">${inner}</div>`;
const phone = (inner, label, sub) => `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[11px] text-zinc-500 mb-2 leading-tight h-[30px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${inner}${dock}</div></div>`;


const AV_ME = 'background:radial-gradient(circle at 35% 30%,#a5f3fc,#0891b2 60%,#164e63)';
const BANNER2 = 'background:radial-gradient(70% 90% at 20% 0%,#a7f3d0 0%,transparent 60%),linear-gradient(170deg,#065f46 0%,#0e7490 50%,#1e1b4b 100%)';

/** A's header (name + stats box on the left, photo on the right, Follow row, bio) over a glow.
 *  glow: the colours behind; mode: 'blur' (D's glow) | 'fade' (the banner itself, fading out) | 'avatar' (no banner: the photo's colours). */
const header = ({ glow = BANNER, mode = 'blur', me = false, statsStyle = 'box', strength = 0.7, darkBox = true } = {}) => {
  const av = me ? AV_ME : AV;
  const back = mode === 'fade'
    ? `<div class="absolute inset-x-0 top-0 h-[210px]" style="${glow}"></div><div class="absolute inset-x-0 top-0 h-[210px] bg-gradient-to-b from-black/10 via-black/60 to-black"></div><div class="absolute inset-x-0 top-[210px] bottom-0 bg-black"></div>`
    : `<div class="absolute -inset-x-6 -top-6 h-[260px]" style="${glow};filter:blur(34px) saturate(1.3);opacity:${strength}"></div><div class="absolute inset-x-0 bottom-0 h-[60%] bg-gradient-to-b from-transparent via-black/70 to-black"></div>`;
  const st = statsStyle === 'box' ? `<div class="mt-2">${stats(darkBox ? 'bg-black/65 backdrop-blur-md border-white/20' : 'bg-black/30 backdrop-blur-md')}</div>`
    : statsStyle === 'line' ? statsLine('mt-2.5')
    : `<div class="mt-2 flex gap-4">${[['412', 'posts'], ['8,902', 'followers'], ['311', 'following']].map(([n, l]) => `<div><div class="text-[15px] font-black leading-none">${n}</div><div class="text-[9.5px] text-zinc-400 mt-1">${l}</div></div>`).join('')}</div>`;
  const act = me
    ? `<div class="flex items-center gap-2 mt-3"><span class="flex-1 h-8 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-[13px] font-bold flex items-center justify-center">Edit profile</span>${sq('Share2')}</div>`
    : actions('mt-3');
  const bio = me ? '' : `<div class="text-[11.5px] text-zinc-300 mt-3 leading-snug">${BIO}</div>`;
  return `<div class="relative overflow-hidden">${back}
  <div class="relative pt-[60px] px-[22px] pb-3"><div class="flex gap-4 items-center"><div class="flex-1 min-w-0"><div class="text-[22px] font-black leading-6 drop-shadow">${me ? 'Alice Mock' : 'Bob Rivera'}</div>${st}</div>
  <span class="w-[80px] h-[80px] rounded-full shrink-0 border-2 border-white/25 shadow-[0_6px_24px_rgba(0,0,0,0.45)]" style="${av}"></span></div>${act}${bio}</div></div>`;
};
const top = (h, { me = false } = {}) => scroller(h + grid(12)) + topBar(false, me) + tabsBottom(0);
const rep = (glow, { mode = 'blur', strength = 0.7, me = false } = {}) => {
  // Scrolled: only the name in the top bar; the glow (if any) stays behind the bar.
  const barGlow = glow ? `<div class="absolute inset-x-0 top-0 h-[54px] z-10 overflow-hidden"><div class="absolute -inset-6" style="${glow};filter:blur(28px);opacity:${strength * 0.8}"></div></div>` : '';
  return scroller(`<div class="pt-[54px]"></div>` + grid(15, { repost: true })) + barGlow + topBar(true, me) + tabsBottom(1);
};


// The card: today's sheet (no glow) at a height; `glow` 0..1 = how much of the glow shows; `top` = the sheet's top.
const cardFrame = (topPx, glow, { radius = 35 } = {}) => {
  const g = glow > 0 ? `<div class="absolute -inset-x-6 -top-6 h-[260px]" style="${BANNER};filter:blur(34px) saturate(1.3);opacity:${0.7 * glow}"></div><div class="absolute inset-x-0 bottom-0 h-[60%] bg-gradient-to-b from-transparent via-[#0a0a0a]/70 to-[#0a0a0a]"></div>` : '';
  const head = `<div class="relative overflow-hidden" style="border-radius:${radius}px ${radius}px 0 0">${g}
    <div class="relative ${topPx > 0 ? 'pt-[35px]' : 'pt-[60px]'} px-[22px] pb-3">${topPx > 0 ? '<div class="absolute top-3 left-1/2 -translate-x-1/2 w-10 h-1 rounded-full bg-white/25"></div>' : ''}
    <div class="flex gap-4 items-center"><div class="flex-1 min-w-0"><div class="text-[22px] font-black leading-6">Bob Rivera</div><div class="mt-2">${stats(glow > 0 ? 'bg-black/65 backdrop-blur-md border-white/20' : '')}</div></div>
    <span class="w-[80px] h-[80px] rounded-full shrink-0 border-2 border-white/25" style="${AV}"></span></div>${actions('mt-3')}<div class="text-[11.5px] text-zinc-300 mt-3 leading-snug">${BIO}</div></div></div>`;
  const behind = topPx > 0 ? `<div class="absolute inset-0" style="background:linear-gradient(180deg,#134e4a,#0f766e 40%,#042f2e)"></div><div class="absolute inset-0 bg-black/${Math.round(60 * (1 - topPx / 300) + 30)}"></div>` : '';
  const below = topPx > 0 ? `<div class="mx-[22px] mt-1 h-[70px] rounded-2xl border border-white/10 bg-white/[0.03] text-[10px] text-zinc-500 flex items-center px-3">Identity box (DID, server) as today</div>` : grid(9);
  return `${behind}<div class="absolute inset-x-0 bottom-0 bg-[#0a0a0a] overflow-hidden" style="top:${topPx}px;border-radius:${radius}px ${radius}px 0 0;border-top:1px solid rgba(255,255,255,${topPx ? 0.1 : 0})">${head}${below}</div>${topPx > 0 ? '' : topBar() + tabsBottom(0)}`;
};

const g1 = top(header());
const g1r = rep(BANNER);
// T1 · the glow comes in with the finger; T2 · the card already has a faint glow; T3 · it appears once full.
const t1 = [cardFrame(290, 0), cardFrame(150, 0.5, { radius: 18 }), cardFrame(0, 1, { radius: 0 })];
const t2 = [cardFrame(290, 0.25), cardFrame(150, 0.6, { radius: 18 }), cardFrame(0, 1, { radius: 0 })];
const t3 = [cardFrame(290, 0), cardFrame(0, 0, { radius: 0 }), cardFrame(0, 1, { radius: 0 })];

const note = (t) => `<div class="text-[13px] text-zinc-400 max-w-[1200px] mt-1 mb-5 leading-snug">${t}</div>`;
const sect = (t, d) => `<div class="text-[19px] font-black mt-4">${t}</div>${note(d)}`;
const row = (xs) => `<div class="flex gap-6 mb-8">${xs.join('')}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1440px]"><div class="text-[26px] font-black">Profile · round 8 · G1 and the card</div>
${note('G1 with the bar keeping the glow when scrolled, and a darker numbers box (black glass, a brighter edge). Below: three ways for the profile card (no glow) to become the full profile — today it only stretches upward and nothing inside moves.')}
${row([phone(g1, 'G1 · Top', 'The numbers box darker, still glass'), phone(g1r, 'G1 · Scrolled', 'The bar keeps a strip of the glow behind the name')])}
${sect('T1 · The glow comes in with the finger (recommended)', 'The card has no glow. While you drag it up (or tap the photo), the glow fades in at the same pace: half way = half the glow; full screen = all of it. Back down to a card, it fades out the same way.')}
${row([phone(t1[0], 'T1 · Card', 'As today, no glow'), phone(t1[1], 'T1 · Half way', 'Half the glow'), phone(t1[2], 'T1 · Full profile', 'The whole glow')])}
${sect('T2 · A faint glow already on the card', 'The card shows a hint of the glow (a quarter), which grows while it stretches. The card is never plain black, so the change is smaller.')}
${row([phone(t2[0], 'T2 · Card', 'A faint glow'), phone(t2[1], 'T2 · Half way', ''), phone(t2[2], 'T2 · Full profile', '')])}
${sect('T3 · The glow appears at the end', 'The card stretches with no glow; once it is a full profile, the glow fades in (0.3 s), like Explore’s.')}
${row([phone(t3[0], 'T3 · Card', ''), phone(t3[1], 'T3 · Just full', 'Still black'), phone(t3[2], 'T3 · 0.3 s later', 'The glow fades in')])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1480, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(900);
  await pg.screenshot({ path: path.join(__dirname, 'options-8.png'), fullPage: true });
  await browser.close();
})();
