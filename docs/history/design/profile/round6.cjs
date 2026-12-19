// Profile page, round 6 (owner 2026-12-13: "the profile still doesn't convince me — proportions or layout?
// maybe the tabs at the bottom like Explore's topic bar; add a Reposts tab, apart from the original posts").
// Today + five layouts, each as someone's profile (top, Posts) and the new Reposts tab scrolled down.
// Only data Bluesky really has: banner, avatar, name, handle, counts, bio, pinned post, reposts' authors.
// Run: node docs/history/design/profile/round6.cjs → options-6.png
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
const topBar = (mini = false) => `<div class="absolute top-0 inset-x-0 h-[54px] z-20 ${mini ? 'bg-black/60 backdrop-blur-xl border-b border-white/10' : ''}">
  <div class="absolute left-3 top-[7px]">${glass('Menu')}</div><div class="absolute left-[60px] top-[7px]">${glass('ArrowLeft')}</div>
  ${mini ? `<div class="absolute left-[112px] top-[16px] flex items-center gap-2"><span class="w-6 h-6 rounded-full" style="${AV}"></span><span class="text-[14px] font-black">Bob Rivera</span></div>` : ''}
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

// ---- Today
const todayHead = `<div class="pt-[60px] px-[22px] pb-3"><div class="flex gap-4"><div class="flex-1 min-w-0"><div class="text-[22px] font-black leading-6">Bob Rivera</div><div class="mt-2">${stats()}</div></div><span class="w-[80px] h-[80px] rounded-full shrink-0 border-2 border-white/10" style="${AV}"></span></div>
  ${actions('mt-3')}<div class="text-[11.5px] text-zinc-300 mt-3 leading-snug">${BIO}</div></div>`;
const today = scroller(todayHead + tabsTop() + grid(9)) + topBar();

// ---- A · today's header, tabs at the bottom
const aTop = scroller(todayHead + grid(12)) + topBar() + tabsBottom(0);
const aRep = scroller(`<div class="pt-[54px]"></div>` + grid(15, { repost: true })) + topBar(true) + tabsBottom(1);

// ---- B · banner hero
const bHead = `<div class="relative h-[130px]" style="${BANNER}"><div class="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black to-transparent"></div></div>
  <div class="px-5 -mt-10 relative"><span class="block w-[84px] h-[84px] rounded-full border-4 border-black" style="${AV}"></span>
  <div class="text-[21px] font-black mt-2 leading-6">Bob Rivera</div><div class="mt-1.5">${handlePill}</div>${statsLine('mt-2.5')}${actions('mt-3')}<div class="text-[11.5px] text-zinc-300 mt-3 leading-snug pb-3">${BIO}</div></div>`;
const bTop = scroller(bHead + grid(9)) + topBar() + tabsBottom(0);
const bRep = scroller(`<div class="pt-[54px]"></div>` + grid(15, { repost: true })) + topBar(true) + tabsBottom(1);

// ---- C · centred
const cHead = `<div class="pt-[58px] px-6 pb-3 text-center"><span class="inline-block w-[88px] h-[88px] rounded-full border-2 border-white/10" style="${AV}"></span>
  <div class="text-[21px] font-black mt-2 leading-6">Bob Rivera</div><div class="mt-1.5">${handlePill}</div>${statsCols}${actions('mt-4')}<div class="text-[11.5px] text-zinc-300 mt-3 leading-snug line-clamp-2">${BIO}</div></div>`;
const cTop = scroller(cHead + grid(9, {}, 'gap-1 px-1')) + topBar() + tabsBottom(0);
const cRep = scroller(`<div class="pt-[56px]"></div>` + grid(15, { repost: true }, 'gap-1 px-1')) + topBar(true) + tabsBottom(1);

// ---- D · glow + underline tabs on top (all names showing)
const dHead = `<div class="relative"><div class="absolute inset-x-0 top-0 h-[230px] opacity-70" style="${BANNER};filter:blur(30px)"></div><div class="absolute inset-x-0 top-[120px] h-[110px] bg-gradient-to-b from-transparent to-black"></div>
  <div class="relative pt-[62px] px-5 pb-3"><div class="flex items-center gap-3.5"><span class="w-[68px] h-[68px] rounded-full shrink-0 border-2 border-white/20" style="${AV}"></span><div class="min-w-0"><div class="text-[20px] font-black leading-6">Bob Rivera</div><div class="mt-1.5">${handlePill}</div></div></div>
  <div class="mt-3">${stats('bg-black/30 backdrop-blur')}</div>${actions('mt-3')}<div class="text-[11.5px] text-zinc-300 mt-3 leading-snug">${BIO}</div></div></div>`;
const dTop = scroller(dHead + tabsUnderline(0) + grid(9)) + topBar();
const dRep = scroller(`<div class="pt-[54px]"></div>` + tabsUnderline(1) + grid(12, { repost: true })) + topBar(true);

// ---- E · bottom pill with the 4 main tabs + "⋯" for the rest
const eTop = scroller(todayHead + grid(12)) + topBar() + tabsMore(0);
const eMore = scroller(`<div class="pt-[54px]"></div>` + grid(15, { repost: true })) + topBar(true) + tabsMore(1) +
  `<div class="absolute right-4 bottom-[118px] z-40 w-[170px] rounded-2xl bg-[#111]/90 backdrop-blur-xl border border-white/10 py-1 shadow-2xl">${TABS.slice(3).map(([ic, l]) => `<div class="flex items-center gap-2.5 px-3.5 py-2 text-[12.5px] font-bold">${I(ic, 14, 2, 'text-zinc-400')}${l}</div>`).join('')}</div>`;

const note = (t) => `<div class="text-[13px] text-zinc-400 max-w-[1200px] mt-1 mb-5 leading-snug">${t}</div>`;
const sect = (t, d) => `<div class="text-[19px] font-black mt-4">${t}</div>${note(d)}`;
const row = (xs) => `<div class="flex gap-6 mb-8">${xs.join('')}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1440px]"><div class="text-[26px] font-black">Profile · round 6 · layouts</div>
${note('New <b>Reposts</b> tab (after Posts): what the person reposted, apart from their own posts; each tile shows whose post it is (@handle on top) and its reposts. Posts would then show only their own posts. Tabs at the bottom = a glass pill over the grid, right above the dock, like Explore’s topic bar: the header gets shorter and the grid starts sooner. Each option: the profile’s top (Posts) and the Reposts tab scrolled (the name moves to the top bar).')}
${row([phone(today, 'Today', 'Tabs under the bio, at the top'), phone(aTop, 'A · Today, tabs at the bottom', 'Same header; the tabs float over the grid'), phone(aRep, 'A · Reposts, scrolled', 'The tabs stay at the bottom; the name in the top bar')])}
${sect('B · Banner', 'The person’s real banner on top, the photo over its edge, name + handle pill, numbers in one line of text (no box), Follow row, bio. Tabs at the bottom.')}
${row([phone(bTop, 'B · Top', ''), phone(bRep, 'B · Reposts, scrolled', '')])}
${sect('C · Centred', 'Photo, name and handle centred, numbers in three columns without a box, bio in 2 lines (tap for all). Grid with small rounded gaps. Tabs at the bottom.')}
${row([phone(cTop, 'C · Top', ''), phone(cRep, 'C · Reposts, scrolled', '')])}
${sect('D · Glow + text tabs (tabs stay on top)', 'The banner’s colors blurred behind the header (like Explore’s glow); photo left with name and pill beside it; the stats box on the glow. Tabs at the top as words with a line under the chosen one, all names showing (they scroll sideways).')}
${row([phone(dTop, 'D · Top', ''), phone(dRep, 'D · Reposts, scrolled', 'The text tabs stick under the top bar')])}
${sect('E · Bottom pill with names + “⋯”', 'Today’s header. The bottom pill shows the 3 main tabs with their names (Posts, Reposts, Replies); “⋯” opens the rest (Media, Videos, Feeds, Lists, Starter packs).')}
${row([phone(eTop, 'E · Top', ''), phone(eMore, 'E · “⋯” open', '')])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1480, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(900);
  await pg.screenshot({ path: path.join(__dirname, 'options-6.png'), fullPage: true });
  await browser.close();
})();
