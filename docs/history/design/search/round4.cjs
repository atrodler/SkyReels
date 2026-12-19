// Search page, round 4 (owner 2026-12-09): separate cards, more compact (smaller type), "Follows you"
// badge, a post's date as "Dec 2 · 1w" (the year when it isn't this one), feed info + save as big as
// elsewhere in the app and centred. Two densities. Run: node docs/history/design/search/round4.cjs → options-4.png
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



// Two densities: D1 a bit smaller than round 3, D2 smaller still.
const DENS = {
  D1: { pic: 44, h: 60, name: 12, line: 10.5, small: 9.5, lh: 14 },
  D2: { pic: 40, h: 54, name: 11.5, line: 10, small: 9, lh: 13 },
};
const make = (d) => {
  const P = d.pic;
  const pic = { person: (a) => `<span class="rounded-full flex-shrink-0 border border-black/40" style="width:${P}px;height:${P}px;background:${AV[a]}"></span>`,
    feed: (p) => `<span class="rounded-xl flex-shrink-0" style="width:${P}px;height:${P}px;background:${PH[p]}"></span>`,
    post: (p, b = '') => p === 'text'
      ? `<span class="relative rounded-lg flex-shrink-0 bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-500" style="width:${P}px;height:${P}px">${I('TextAlignStart', 18)}</span>`
      : `<span class="relative rounded-lg flex-shrink-0 overflow-hidden" style="width:${P}px;height:${P}px;background:${PH[p]}">${b}</span>` };
  const L1 = (t, right = '') => `<div class="flex items-center gap-2" style="height:${d.lh + 2}px"><span class="flex-1 min-w-0 truncate font-bold" style="font-size:${d.name}px">${t}</span>${right}</div>`;
  const L = (t, cls = 'text-zinc-400', size = d.line) => `<div class="truncate ${cls}" style="font-size:${size}px;line-height:${d.lh}px">${t}</div>`;
  const num = (n, l) => `<b class="text-zinc-300 font-bold">${n}</b> ${l}`;
  const followBtn = (on) => on ? `<span class="h-[21px] px-2.5 rounded-full bg-white/10 border border-white/10 text-zinc-300 text-[9.5px] font-bold flex items-center flex-shrink-0">Following</span>` : `<span class="h-[21px] px-3 rounded-full bg-white text-black text-[9.5px] font-bold flex items-center flex-shrink-0">Follow</span>`;
  // Feed buttons as in the Feeds tab and today's search (FeedCard): ⓘ 18 px, the 36 px bookmark square; centred.
  const feedBtns = (saved) => `<span class="p-2 text-zinc-500">${I('Info', 18)}</span><span class="w-9 h-9 rounded-lg flex items-center justify-center border ${saved ? 'bg-blue-600 text-white border-blue-500' : 'bg-white/5 text-gray-400 border-white/5'}">${I('Bookmark', 18, 2, saved ? 'fill-current' : '')}</span>`;
  const badge = `<span class="ml-1 text-[8.5px] font-bold text-zinc-300 bg-white/10 rounded px-1 py-px">Follows you</span>`;
  const person = (a, name, h, posts, fol, fing, { on, rel } = {}) => ({ left: pic.person(a), lines: [L1(name, followBtn(on)), L(`@${h}${rel ? badge : ''}`, 'text-zinc-500'), L(`${num(posts, 'posts')} · ${num(fol, 'followers')} · ${num(fing, 'following')}`, 'text-zinc-500', d.small)] });
  const feed = (p, name, desc, h, likes, saved) => ({ left: pic.feed(p), lines: [L1(name), L(desc), L(`by @${h} · ${num(likes, 'likes')}`, 'text-zinc-500', d.small)], right: feedBtns(saved) });
  const when = (day, ago) => `<span class="text-zinc-500 font-semibold flex-shrink-0" style="font-size:${d.small}px">${day} · ${ago}</span>`;
  const post = (p, h, day, ago, text, b) => ({ left: pic.post(p, b), lines: [L1(`<span class="text-zinc-300" style="font-size:${d.line + 0.5}px">@${h}</span>`, when(day, ago)), `<div class="text-zinc-200" style="font-size:${d.line + 0.5}px;line-height:${d.lh}px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${text}</div>`] });
  const inner = (r) => `${r.left}<div class="flex-1 min-w-0 flex flex-col justify-center">${r.lines.join('')}</div>${r.right ? `<div class="flex items-center gap-1 flex-shrink-0">${r.right}</div>` : ''}`;
  const cards = (rs) => `<div class="space-y-1.5">${rs.map((r) => `<div class="flex items-center gap-2.5 rounded-2xl bg-white/[0.04] border border-white/10 px-2" style="height:${d.h}px">${inner(r)}</div>`).join('')}</div>`;
  return { person, feed, post, cards, inner };
};
const vb = `<span class="absolute inset-0 flex items-center justify-center"><span class="w-5 h-5 rounded-full bg-black/55 flex items-center justify-center">${I('Play', 9, 3, 'fill-white')}</span></span>`;
const nb = (n) => `<span class="absolute top-0.5 right-0.5 text-[7.5px] font-black bg-black/60 rounded px-1">1/${n}</span>`;

const results = (k) => ({
  lucia: k.person(0, 'Lucía Photo', 'lucia.bsky.social', '1.8K', '12.4K', 310, { rel: true }),
  sky: k.person(3, 'Sky Watch', 'skywatch.bsky.social', 640, '3.4K', 88, { on: true }),
  club: k.person(5, 'Photo Club BA', 'photoclub.ar', 210, '2.1K', 45),
  sofi: k.person(4, 'Sofía Ruiz', 'sofi.bsky.social', '1.1K', 980, 400, { rel: true }),
  fPhoto: k.feed(2, 'Photography', 'The best photos on Bluesky, no text-only posts.', 'bob.bsky.social', '12K', true),
  fFilm: k.feed(7, 'Film Photography', 'Analog only: 35 mm, medium format, instant.', 'analog.club', '3.2K', false),
  p1: k.post(4, 'lucia.bsky.social', 'Dec 9', '2h', 'Morning fog over the harbour, shot on the way to work. <span class="text-blue-400">#photography</span>', nb(2)),
  p2: k.post('text', 'mateo.ar', 'Dec 8', '1d', 'Any tips for street photography at night? My shots always come out blurry, even at 1/60.'),
  p3: k.post(6, 'skywatch.bsky.social', 'Dec 6', '3d', 'Tonight’s aurora from the lake, 8 s exposure. Sound on 🔊', vb),
  p4: k.post(2, 'analog.club', 'Dec 2', '1w', 'Portra 400 vs Ektar for snow? Our members voted, results inside.'),
  p5: k.post(8, 'sofi.bsky.social', 'Nov 18', '3w', 'First roll from my grandfather’s camera. Not bad for 1972!', nb(4)),
  p6: k.post('text', 'photoclub.ar', 'Mar 3, 2025', '9mo', 'Photo walk this Saturday at 10, meeting point Plaza Dorrego.'),
  p7: k.post(0, 'lucia.bsky.social', 'Oct 2, 2024', '2y', 'Harbour cranes at golden hour, three frames.', nb(3)),
});
const filters = (on, sort = true) => `<div class="absolute bottom-3 inset-x-0 flex justify-center gap-1.5 z-10">
  <div class="h-[40px] rounded-full bg-black/60 backdrop-blur-xl border border-white/15 flex items-center p-1 gap-0.5 shadow-2xl">${['All', 'Users', 'Posts', 'Feeds'].map((t) => `<span class="h-full px-3 rounded-full flex items-center text-[11px] font-bold ${t === on ? 'bg-white text-black' : 'text-white/60'}">${t}</span>`).join('')}</div>
  ${sort ? `<div class="h-[40px] rounded-full bg-black/60 backdrop-blur-xl border border-white/15 flex items-center px-3 gap-1 text-[11px] font-bold shadow-2xl">${I('ArrowDownUp', 12)}Top</div>` : ''}</div>`;
const page = (content, on, sort) => `${topbar('photography')}${body(`<div class="px-2.5 pt-2.5 h-full overflow-hidden">${content}</div><div class="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#050505] to-transparent"></div>${filters(on, sort)}`)}`;
const screens = (name) => {
  const k = make(DENS[name]); const r = results(k);
  return {
    posts: page(k.cards([r.p1, r.p2, r.p3, r.p4, r.p5, r.p6, r.p7, r.p1, r.p2, r.p3]), 'Posts', true),
    feeds: page(k.cards([r.fPhoto, r.fFilm, k.feed(4, 'Photo of the Day', 'One photo a day, picked by the community.', 'potd.bsky.social', 890, false), k.feed(6, 'Night Sky', 'Astrophotography and aurora reports.', 'skywatch.bsky.social', '1.4K', true), k.feed(3, 'Street Photography', 'Candid moments from cities around the world.', 'streets.photo', '2.6K', false), k.feed(1, 'Bird Photography', 'Birds and only birds. 🐦', 'birders.club', 760, false), k.feed(5, 'Color Lab', 'Bold colors, editing tips and presets.', 'colorlab.art', 430, false)]), 'Feeds', false),
    k, r,
  };
};
const D1 = screens('D1'), D2 = screens('D2');
const allPage = (X) => page(X.k.cards([X.r.lucia, X.r.fPhoto, X.r.p1, X.r.p2, X.r.sky, X.r.p3, X.r.p4, X.r.fFilm, X.r.p5, X.r.club, X.r.p6]), 'All', true);

const zoom = (X, r, label, lines) => `<div class="flex items-center"><div class="w-[330px] scale-[1.4] origin-left"><div class="flex items-center gap-2.5 rounded-2xl bg-white/[0.04] border border-white/10 px-2" style="height:${DENS.D1.h}px">${X.k.inner(r)}</div></div>
  <div class="ml-[160px] text-[11.5px] text-zinc-400 leading-relaxed"><b class="text-zinc-200">${label}</b><br>${lines}</div></div>`;
const note = (t) => `<div class="text-[12px] text-zinc-400 leading-relaxed max-w-[1440px]">${t}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1520px]"><div class="text-[26px] font-black">Search page · round 4 · separate cards, compact</div>
${note('Separate cards, smaller type. A post’s date: the day and how long ago (“Dec 2 · 1w”); the year when it isn’t this one (“Mar 3, 2025 · 9mo”). The feed’s ⓘ and Save are the same size as in the Feeds tab and centred on the right; Follow stays at the top right. Two densities: <b class="text-zinc-200">D1</b> (cards 60 px, name 12 px) and <b class="text-zinc-200">D2</b> (cards 54 px, name 11.5 px). Round 3’s cards were 68 px.')}
<div class="mt-6 text-[19px] font-black mb-3">1 · The cards (D1, bigger)</div>
<div class="space-y-8 pl-1">
${zoom(D1, D1.r.fPhoto, 'Feed', 'name · description · by @creator · likes; ⓘ and Save centred on the right, as in the Feeds tab.')}
${zoom(D1, D1.r.lucia, 'Person', 'name (Follow on the right) · @handle + “Follows you” · posts · followers · following.')}
${zoom(D1, D1.r.p4, 'Post from this year', '@handle · “Dec 2 · 1w” on the right · the text on 2 lines.')}
${zoom(D1, D1.r.p6, 'Post from another year, text only', '“Mar 3, 2025 · 9mo”. Ago: m (minutes), h, d, w (weeks), mo (months), y (years).')}
</div>
<div class="mt-12 text-[19px] font-black mb-1">2 · D1 · cards 60 px</div>
<div class="flex gap-[26px] mt-3">${phone(allPage(D1), 'D1 · All')}${phone(D1.posts, 'D1 · Posts')}${phone(D1.feeds, 'D1 · Feeds')}</div>
<div class="mt-12 text-[19px] font-black mb-1">3 · D2 · cards 54 px</div>
<div class="flex gap-[26px] mt-3">${phone(allPage(D2), 'D2 · All')}${phone(D2.posts, 'D2 · Posts')}${phone(D2.feeds, 'D2 · Feeds')}</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1580, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-4.png'), fullPage: true });
  await browser.close();
})();
