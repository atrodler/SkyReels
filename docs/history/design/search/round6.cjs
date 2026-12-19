// Search page, round 6 (owner 2026-12-09): less flat cards. Run: node docs/history/design/search/round6.cjs → options-6.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const AV = ['radial-gradient(circle at 35% 30%,#fde68a,#f59e0b 55%,#9a3412)', 'radial-gradient(circle at 35% 30%,#fecaca,#ef4444)',
  'radial-gradient(circle at 35% 30%,#bbf7d0,#16a34a)', 'radial-gradient(circle at 35% 30%,#bae6fd,#0284c7)',
  'radial-gradient(circle at 35% 30%,#ddd6fe,#7c3aed)', 'radial-gradient(circle at 35% 30%,#a5f3fc,#0891b2)'];
const PH = ['linear-gradient(160deg,#7c2d12,#fb923c 55%,#fde68a)', 'linear-gradient(160deg,#0f172a,#334155 50%,#94a3b8)',
  'linear-gradient(200deg,#422006,#a16207 45%,#fef3c7)', 'linear-gradient(140deg,#052e16,#16a34a 55%,#d9f99d)',
  'linear-gradient(170deg,#082f49,#0ea5e9 60%,#e0f2fe)', 'linear-gradient(130deg,#4c1d95,#db2777 50%,#facc15)',
  'linear-gradient(150deg,#1e1b4b,#6366f1 60%,#c7d2fe)', 'linear-gradient(200deg,#3f0d12,#e11d48 50%,#fda4af)', 'linear-gradient(120deg,#022c22,#14b8a6 60%,#ccfbf1)'];
const face = (av, s = 26) => `<span class="inline-block rounded-full flex-shrink-0 border border-black/40" style="width:${s}px;height:${s}px;background:${av}"></span>`;
const pill = (h) => `<span class="h-[18px] inline-flex items-center rounded-full border bg-black/60 border-white/10 px-2 text-[9px] font-bold text-white">${h}</span>`;
const cap = (t) => `<div class="text-[10px] font-black text-white/35 uppercase tracking-[0.18em]">${t}</div>`;

// The app around the page: menu, the search field, bell; the dock.
const topbar = (q, { sort } = {}) => `<div class="absolute top-0 inset-x-0 h-[52px] z-20 flex items-start pt-[7px] px-[10px] gap-[7px] bg-[#0a0a0a]/90 border-b border-white/5">
  <span class="w-10 h-10 rounded-full bg-black/60 border border-white/20 flex items-center justify-center">${I('Menu', 18)}</span>
  <div class="flex-1 h-10 rounded-full bg-black/60 border border-white/20 flex items-center px-3 gap-2">${I('Search', 15, 2, 'text-zinc-500')}
    <span class="flex-1 min-w-0 truncate whitespace-nowrap text-[13px] font-bold ${q ? 'text-white' : 'text-zinc-600'}">${q || 'Search Bluesky'}${q ? '<span class="inline-block w-[1.5px] h-[14px] bg-blue-400 align-middle ml-px"></span>' : ''}</span>
    ${sort ? `<span class="h-7 px-2 rounded-full bg-white/10 text-[10px] font-black flex items-center gap-1">${I('ArrowDownUp', 11)}${sort}</span>` : ''}
    <span class="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-zinc-300">${I('X', 14)}</span></div>
  <span class="relative w-10 h-10 rounded-full bg-black/60 border border-white/20 flex items-center justify-center">${I('Bell', 18)}<span class="absolute top-2 right-2.5 w-1.5 h-1.5 rounded-full bg-red-500"></span></span></div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[62px] z-20 bg-black/80 border-t border-white/5 flex items-center justify-around px-3 text-zinc-400">
  ${I('House', 20)}<span class="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-white">${I('Compass', 20)}</span><span class="w-12 h-9 rounded-xl bg-white text-black flex items-center justify-center">${I('Plus', 20, 2.5)}</span>${I('MessageCircle', 20)}${I('User', 20)}</div>`;
const phone = (inner, label, sub = '') => `<div class="w-[340px]"><div class="text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-0.5">${label}</div><div class="text-[10.5px] text-zinc-500 mb-1.5 h-[30px] leading-tight">${sub}</div>
  <div class="relative w-[340px] h-[720px] rounded-[34px] overflow-hidden bg-[#050505] border border-white/10 text-white">${inner}${dock}</div></div>`;
const body = (html, top = 52) => `<div class="absolute inset-x-0 bottom-[62px] overflow-hidden" style="top:${top}px">${html}</div>`;

// ── Round 6 (owner 2026-12-09): less "flat". The author as a small pill (photo + name + @handle), the
// post's kind top left and its date top right on grid tiles; Follow centred on the right.
const AVS = (a, s) => `<span class="inline-block rounded-full flex-shrink-0" style="width:${s}px;height:${s}px;background:${AV[a]}"></span>`;
// The author pill: photo, name, @handle (smaller, grey).
const who = (a, name, h, { dark } = {}) => `<span class="inline-flex items-center gap-1 h-[18px] max-w-full rounded-full pl-[2px] pr-2 ${dark ? 'bg-black/55 backdrop-blur-md border border-white/10' : 'bg-white/[0.07] border border-white/10'}">${AVS(a, 14)}<span class="truncate text-[9.5px] font-bold text-white">${name}</span><span class="truncate text-[8.5px] text-zinc-400 font-semibold">@${h}</span></span>`;
// Photo + @handle only, where there's little room (grid tiles, a feed's creator).
const whoH = (a, h, { dark } = {}) => `<span class="inline-flex items-center gap-1 h-[18px] max-w-full rounded-full pl-[2px] pr-1.5 ${dark ? 'bg-black/55 backdrop-blur-md border border-white/10' : 'bg-white/[0.07] border border-white/10'}">${AVS(a, 14)}<span class="truncate text-[8.5px] text-white/90 font-bold">@${h}</span></span>`;
const chip = (inner) => `<span class="inline-flex items-center gap-1 h-[18px] rounded-full bg-black/55 backdrop-blur-md border border-white/10 px-1.5 text-[8.5px] font-black text-white">${inner}</span>`;
const KIND = { video: chip(`${I('Play', 8, 3, 'fill-white')}`), photos: (n) => chip(`${I('Images', 9, 2.5)}1/${n}`), photo: chip(`${I('Image', 9, 2.5)}`), text: chip(`${I('TextAlignStart', 9, 2.5)}`) };
const date = (d) => chip(`<span class="font-bold">${d}</span>`);

// Grid tile A: kind icon top left, date top right, a pill with photo + @handle at the bottom.
const tileA = (bg, kind, d, a, name, h, text) => `<span class="block relative rounded-lg overflow-hidden border border-white/5 aspect-[3/4] ${text ? 'bg-[#111]' : ''}" style="${text ? '' : `background:${bg}`}">
  ${text ? `<span class="absolute inset-x-2 top-7 text-[9.5px] leading-[12px] text-zinc-300 font-semibold">${text}</span>` : ''}
  <span class="absolute inset-x-0 top-0 h-9 bg-gradient-to-b from-black/45 to-transparent"></span><span class="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/70 to-transparent"></span>
  <span class="absolute top-1 left-1">${kind}</span><span class="absolute top-1 right-1">${date(d)}</span>
  <span class="absolute bottom-1 left-1 right-1 flex">${whoH(a, h, { dark: true })}</span></span>`;
// Grid tile B: only the photo in the pill at the bottom + the date in the same pill; kind top left.
const tileB = (bg, kind, d, a, name, h, text) => `<span class="block relative rounded-lg overflow-hidden border border-white/5 aspect-[3/4] ${text ? 'bg-[#111]' : ''}" style="${text ? '' : `background:${bg}`}">
  ${text ? `<span class="absolute inset-x-2 top-7 text-[9.5px] leading-[12px] text-zinc-300 font-semibold">${text}</span>` : ''}
  <span class="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/80 to-transparent"></span>
  <span class="absolute top-1 left-1">${kind}</span>
  <span class="absolute bottom-1.5 left-1.5 right-1.5 flex items-center gap-1">${AVS(a, 20)}<span class="min-w-0 flex flex-col"><span class="truncate text-[9.5px] font-bold leading-[11px]">${name}</span><span class="truncate text-[8.5px] text-white/65 font-semibold leading-[11px]">@${h} · ${d}</span></span></span></span>`;
const T = [
  [PH[4], KIND.photos(2), 'Dec 9 · 2h', 0, 'Lucía Photo', 'lucia.bsky.social'],
  [null, KIND.text, 'Dec 8 · 1d', 1, 'Mateo', 'mateo.ar', 'Any tips for street photography at night? My shots always come out blurry…'],
  [PH[6], KIND.video, 'Dec 6 · 3d', 3, 'Sky Watch', 'skywatch.bsky.social'],
  [PH[2], KIND.photo, 'Dec 2 · 1w', 5, 'Analog Club', 'analog.club'],
  [PH[8], KIND.photos(4), 'Nov 18 · 3w', 4, 'Sofía Ruiz', 'sofi.bsky.social'],
  [null, KIND.text, 'Mar 3, 2025 · 9mo', 2, 'Photo Club BA', 'photoclub.ar', 'Photo walk this Saturday at 10, meeting point Plaza Dorrego.'],
  [PH[0], KIND.photos(3), 'Oct 2, 2024 · 2y', 0, 'Lucía Photo', 'lucia.bsky.social'],
  [PH[5], KIND.photo, 'Oct 1 · 2mo', 1, 'Mateo', 'mateo.ar'],
  [PH[1], KIND.video, 'Sep 30 · 2mo', 3, 'Sky Watch', 'skywatch.bsky.social'],
  [PH[3], KIND.photo, 'Sep 2 · 3mo', 4, 'Sofía Ruiz', 'sofi.bsky.social'],
  [PH[7], KIND.photo, 'Aug 9 · 4mo', 5, 'Analog Club', 'analog.club'],
  [PH[6], KIND.video, 'Aug 1 · 4mo', 2, 'Photo Club BA', 'photoclub.ar'],
];
const gridOf = (f) => `<div class="grid grid-cols-3 gap-1">${T.map((t) => f(...t)).join('')}</div>`;

// Cards (D1 sizes). Post: author pill instead of the bare @handle; date on the right.
const card = (left, mid, right = '') => `<div class="flex items-center gap-2.5 h-[60px] px-2 rounded-2xl bg-white/[0.04] border border-white/10">${left}<div class="flex-1 min-w-0 flex flex-col justify-center gap-[2px]">${mid}</div>${right}</div>`;
const sq = (bg, badge = '') => `<span class="relative w-11 h-11 rounded-lg overflow-hidden flex-shrink-0" style="background:${bg}">${badge}</span>`;
const txt = `<span class="w-11 h-11 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-500 flex-shrink-0">${I('TextAlignStart', 18)}</span>`;
const vb = `<span class="absolute inset-0 flex items-center justify-center"><span class="w-5 h-5 rounded-full bg-black/55 flex items-center justify-center">${I('Play', 9, 3, 'fill-white')}</span></span>`;
const nb = (n) => `<span class="absolute top-0.5 right-0.5 text-[7.5px] font-black bg-black/60 rounded px-1">1/${n}</span>`;
const two = (t) => `<div class="text-[11px] leading-[14px] text-zinc-200" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${t}</div>`;
const postCard = (left, a, name, h, d, t) => card(left, `<div class="flex items-center gap-2 min-w-0"><span class="flex-1 min-w-0 flex">${who(a, name, h)}</span><span class="text-[9.5px] text-zinc-500 font-semibold flex-shrink-0">${d}</span></div>${two(t)}`);
const num = (n, l) => `<b class="text-zinc-300 font-bold">${n}</b> ${l}`;
const handlePill = (h) => `<span class="inline-flex items-center h-[16px] rounded-full bg-white/[0.07] border border-white/10 px-1.5 text-[9.5px] font-semibold text-zinc-300">@${h}</span>`;
const badge = `<span class="text-[8.5px] font-bold text-sky-300 bg-sky-400/15 rounded-full px-1.5 h-[16px] inline-flex items-center">Follows you</span>`;
const follow = (on) => on ? `<span class="h-[28px] px-3.5 rounded-full bg-white/10 border border-white/10 text-zinc-300 text-[10.5px] font-bold flex items-center flex-shrink-0">Following</span>` : `<span class="h-[28px] px-4 rounded-full bg-white text-black text-[10.5px] font-bold flex items-center flex-shrink-0">Follow</span>`;
const userCard = (a, name, h, p, f, g, { on, rel } = {}) => card(`<span class="w-11 h-11 rounded-full flex-shrink-0" style="background:${AV[a]}"></span>`,
  `<div class="truncate text-[12px] font-bold leading-4">${name}</div><div class="flex items-center gap-1 min-w-0">${handlePill(h)}${rel ? badge : ''}</div><div class="truncate text-[9.5px] text-zinc-500 leading-[13px]">${num(p, 'posts')} · ${num(f, 'followers')} · ${num(g, 'following')}</div>`, follow(on));
const feedBtns = (saved) => `<span class="p-2 text-zinc-500 flex-shrink-0">${I('Info', 18)}</span><span class="w-9 h-9 rounded-lg flex items-center justify-center border flex-shrink-0 ${saved ? 'bg-blue-600 text-white border-blue-500' : 'bg-white/5 text-gray-400 border-white/5'}">${I('Bookmark', 18, 2, saved ? 'fill-current' : '')}</span>`;
const feedCard = (bg, name, desc, a, cname, h, likes, saved) => card(`<span class="w-11 h-11 rounded-xl flex-shrink-0" style="background:${bg}"></span>`,
  `<div class="truncate text-[12px] font-bold leading-4">${name}</div><div class="truncate text-[10.5px] text-zinc-400 leading-[13px]">${desc}</div><div class="flex items-center gap-1 min-w-0 text-[9.5px] text-zinc-500"><span class="flex-shrink-0">by</span><span class="min-w-0 flex">${whoH(a, h)}</span><span class="flex-shrink-0">· ${num(likes, 'likes')}</span></div>`, feedBtns(saved));

const lucia = userCard(0, 'Lucía Photo', 'lucia.bsky.social', '1.8K', '12.4K', 310, { rel: true });
const sky = userCard(3, 'Sky Watch', 'skywatch.bsky.social', 640, '3.4K', 88, { on: true });
const club = userCard(2, 'Photo Club BA', 'photoclub.ar', 210, '2.1K', 45);
const fPhoto = feedCard(PH[2], 'Photography', 'The best photos on Bluesky, no text-only posts.', 1, 'Bob', 'bob.bsky.social', '12K', true);
const fFilm = feedCard(PH[7], 'Film Photography', 'Analog only: 35 mm, medium format, instant.', 5, 'Analog Club', 'analog.club', '3.2K', false);
const p1 = postCard(sq(PH[4], nb(2)), 0, 'Lucía Photo', 'lucia.bsky.social', 'Dec 9 · 2h', 'Morning fog over the harbour, shot on the way to work. <span class="text-blue-400 font-bold">#photography</span>');
const p2 = postCard(txt, 1, 'Mateo', 'mateo.ar', 'Dec 8 · 1d', 'Any tips for street photography at night? My shots always come out blurry, even at 1/60.');
const p3 = postCard(sq(PH[6], vb), 3, 'Sky Watch', 'skywatch.bsky.social', 'Dec 6 · 3d', 'Tonight’s aurora from the lake, 8 s exposure. Sound on 🔊');
const p4 = postCard(sq(PH[2]), 5, 'Analog Club', 'analog.club', 'Dec 2 · 1w', 'Portra 400 vs Ektar for snow? Our members voted, results inside.');
const p5 = postCard(sq(PH[8], nb(4)), 4, 'Sofía Ruiz', 'sofi.bsky.social', 'Nov 18 · 3w', 'First roll from my grandfather’s camera. Not bad for 1972!');
const p6 = postCard(txt, 2, 'Photo Club BA', 'photoclub.ar', 'Mar 3, 2025 · 9mo', 'Photo walk this Saturday at 10, meeting point <span class="text-blue-400 font-bold">@plazadorrego.ar</span>');
const list = (cs) => `<div class="space-y-1.5">${cs.join('')}</div>`;

// Recent searches: a person as photo + name + @handle pill; terms and tags as before.
const rrow = (icon, inner, right = '') => `<div class="flex items-center gap-3 px-3 min-h-[48px] py-1.5"><span class="w-[30px] flex justify-center text-zinc-500 flex-shrink-0">${icon}</span><div class="flex-1 min-w-0">${inner}</div>${right}<span class="text-zinc-600">${I('X', 13)}</span></div>`;
const recentUser = (a, name, h) => `<div class="flex items-center gap-3 px-3 min-h-[52px] py-1.5">${AVS(a, 30)}<div class="flex-1 min-w-0"><div class="truncate text-[13px] font-bold leading-tight">${name}</div><div class="flex mt-0.5">${handlePill(h)}</div></div><span class="text-zinc-600">${I('X', 13)}</span></div>`;
const term = (t) => rrow(I('History', 16), `<span class="truncate text-[13px] font-semibold text-zinc-200">${t}</span>`);
const tag = (t) => rrow(I('Hash', 16), `<span class="inline-flex items-center h-[20px] rounded-full bg-blue-500/15 text-blue-300 px-2 text-[12px] font-bold">#${t}</span>`);
const recent = `<div class="px-3 pt-3 space-y-2"><div class="flex justify-between items-center px-1"><span class="text-[10px] font-black text-white/35 uppercase tracking-[0.18em]">Recent searches</span><span class="text-[10px] font-bold text-blue-400">Clear all</span></div>
  <div class="rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden divide-y divide-white/5">${[term('film photography'), recentUser(0, 'Lucía Photo', 'lucia.bsky.social'), tag('sunset'), term('night street tips'), recentUser(3, 'Sky Watch', 'skywatch.bsky.social'), tag('aurora'), term('portra 400'), recentUser(4, 'Sofía Ruiz', 'sofi.bsky.social'), tag('analog')].join('')}</div></div>`;

const glass = 'h-[40px] rounded-full bg-black/60 backdrop-blur-xl border border-white/15 flex items-center shadow-2xl';
const bar = (on, view) => `<div class="flex justify-center gap-1.5"><div class="${glass} p-1 gap-0.5">${['All', 'Users', 'Posts', 'Feeds'].map((t) => `<span class="h-full px-2.5 rounded-full flex items-center text-[11px] font-bold ${t === on ? 'bg-white text-black' : 'text-white/60'}">${t}</span>`).join('')}</div>${on === 'Users' || on === 'Feeds' ? '' : `<div class="${glass} px-3 gap-1 text-[11px] font-bold">${I('ArrowDownUp', 12)}Top</div>`}${on === 'Posts' ? `<div class="${glass} w-[40px] justify-center">${I(view === 'grid' ? 'Rows3' : 'LayoutGrid', 16)}</div>` : ''}</div>`;
const pageOf = (q, content, b) => `${topbar(q)}${body(`<div class="px-2.5 pt-2.5 h-full overflow-hidden">${content}</div>${b ? `<div class="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#050505] to-transparent"></div><div class="absolute bottom-3 inset-x-0 z-10">${b}</div>` : ''}`)}`;

const zoom = (html, label, lines, w = 330) => `<div class="flex items-center"><div style="width:${w}px" class="scale-[1.45] origin-left">${html}</div><div class="ml-[170px] text-[11.5px] text-zinc-400 leading-relaxed"><b class="text-zinc-200">${label}</b><br>${lines}</div></div>`;
const note = (t) => `<div class="text-[12px] text-zinc-400 leading-relaxed max-w-[1100px]">${t}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1490px]"><div class="text-[26px] font-black">Search page · round 6 · less flat</div>
${note('The author shows as a small pill (photo · name · @handle) in posts and feeds; a person’s @handle is a small pill too, “Follows you” in blue. Grid tiles: the kind top left as an icon (▶ video, photo, 1/n photos, text), the date top right, the author at the bottom (A) — or a lighter version with the author and date at the bottom only (B). Follow is centred on the right and a bit bigger. Recent searches: a person with their photo on the left and the @handle pill; a #tag as a blue pill.')}
<div class="mt-6 text-[19px] font-black mb-3">1 · The cards (bigger)</div>
<div class="space-y-9 pl-1">
${zoom(p1, 'Post', 'Author pill (photo, name, @handle) instead of the bare @handle; date on the right; 2 lines of text with links in blue.')}
${zoom(lucia, 'Person', 'Follow centred on the right (28 px, was 21 px at the top); @handle as a pill; “Follows you” in blue.')}
${zoom(fPhoto, 'Feed', '“by” + the creator’s pill; likes.')}
<div class="flex items-center gap-10 h-[280px] pt-2"><div class="w-[110px] scale-[1.8] origin-top-left self-start">${tileA(...T[2])}</div><div class="w-[110px] scale-[1.8] origin-top-left self-start ml-[100px]">${tileB(...T[2])}</div>
<div class="ml-[90px] text-[11.5px] text-zinc-400 leading-relaxed"><b class="text-zinc-200">Grid tile · A (left) and B (right)</b><br>A: kind icon top left, date top right, a pill with photo + @handle at the bottom.<br>B: kind top left; photo, name and “@handle · date” at the bottom, no pills.</div></div>
</div>
<div class="mt-14 text-[19px] font-black mb-1">2 · On the page</div>
<div class="flex gap-[22px] mt-3">${phone(pageOf('photography', list([lucia, fPhoto, p1, p2, sky, p3, p4, fFilm, p5, club, p6]), bar('All')), 'All')}${phone(pageOf('photography', gridOf(tileA), bar('Posts', 'grid')), 'Posts · grid A')}${phone(pageOf('photography', gridOf(tileB), bar('Posts', 'grid')), 'Posts · grid B')}${phone(pageOf('', recent, ''), 'Recent searches')}</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1540, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-6.png'), fullPage: true });
  await browser.close();
})();
