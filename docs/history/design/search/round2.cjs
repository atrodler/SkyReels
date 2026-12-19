// Search page, round 2 (owner 2026-12-09): before searching = only the history (A's look; a person with
// name, @handle and photo on the right); C's live suggestions while typing; results mixed in one list
// (people, posts, feeds in cards of the same shape, with all the info and actions), filters at the bottom.
// Run: node docs/history/design/search/round2.cjs → options-2.png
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


const row = (inner, last) => `<div class="flex items-center gap-3 px-3 min-h-[48px] py-1.5 ${last ? '' : 'border-b border-white/5'}">${inner}</div>`;
const box = (rows) => `<div class="rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden">${rows.join('')}</div>`;
const x = `<span class="text-zinc-600 -mr-1 p-1">${I('X', 13)}</span>`;
const ic = (n) => `<span class="w-[30px] flex justify-center text-zinc-500">${I(n, 16)}</span>`;

// ── Before searching: the history only ──
const hTerm = (t, last) => row(`${ic('History')}<span class="flex-1 text-[13px] font-semibold text-zinc-200">${t}</span>${x}`, last);
const hTag = (t, last) => row(`${ic('Hash')}<span class="flex-1 text-[13px] font-semibold text-zinc-200">${t}</span>${x}`, last);
const hUser = (a, name, h, last) => row(`${ic('User')}<div class="flex-1 min-w-0"><div class="text-[13px] font-bold leading-tight">${name}</div><div class="text-[10.5px] text-zinc-500">@${h}</div></div>${face(AV[a], 34)}${x}`, last);
const history = `${topbar('')}${body(`<div class="px-3 pt-3 space-y-2 h-full overflow-hidden">
  <div class="flex justify-between items-center px-1">${cap('Recent searches')}<span class="text-[10px] font-bold text-blue-400">Clear all</span></div>
  ${box([hTerm('photography'), hUser(0, 'Lucía Photo', 'lucia.bsky.social'), hTag('#sunset'), hTerm('northern lights'), hUser(3, 'Sky Watch', 'skywatch.bsky.social'),
    hTerm('film camera tips'), hTag('#streetphotography'), hUser(2, 'Mateo R.', 'mateo.ar'), hTerm('aurora'), hTerm('portra 400'), hTag('#dogsofbluesky', true)])}
</div><div class="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#050505] to-transparent"></div>`)}`;
const historyEmpty = `${topbar('')}${body(`<div class="h-full flex flex-col items-center justify-center text-center px-10 -mt-6">
  <span class="w-14 h-14 rounded-full bg-white/[0.05] border border-white/10 flex items-center justify-center text-zinc-500">${I('Search', 22)}</span>
  <div class="text-[14px] font-bold mt-3">Search Bluesky</div><div class="text-[11.5px] text-zinc-500 mt-1 leading-snug">People, posts, #tags and feeds. What you search shows up here.</div></div>`)}`;

// ── While typing: C's live suggestions, in the same look ──
const hl = (t, q) => t.replace(new RegExp(q, 'i'), (m) => `<span class="text-blue-300">${m}</span>`);
const typing = `${topbar('phot')}${body(`<div class="px-3 pt-2.5 space-y-2">
  ${box([row(`${ic('Search')}<span class="flex-1 text-[13px] text-zinc-200">Search for “<b>phot</b>”</span><span class="text-zinc-600">${I('ArrowUpLeft', 14)}</span>`),
    row(`${ic('History')}<span class="flex-1 text-[13px] font-semibold text-zinc-200">${hl('photography', 'phot')}</span><span class="text-[10px] text-zinc-500">Recent</span>`),
    row(`${ic('Hash')}<span class="flex-1 text-[13px] text-zinc-200">${hl('#photography', 'phot')}</span><span class="text-[10px] text-zinc-500">Tag</span>`),
    row(`${ic('Hash')}<span class="flex-1 text-[13px] text-zinc-200">${hl('#photooftheday', 'phot')}</span><span class="text-[10px] text-zinc-500">Tag</span>`, true)])}
  <div class="px-1 pt-1">${cap('People')}</div>
  ${box([[0, 'Lucía Photo', 'lucia.bsky.social', 'You follow'], [3, 'Photon Sky', 'photonsky.net', ''], [5, 'Photo Club BA', 'photoclub.ar', 'Follows you']].map(([a, n, h, rel], i, arr) => row(`${ic('User')}<div class="flex-1 min-w-0"><div class="text-[13px] font-bold leading-tight">${hl(n, 'phot')}</div><div class="text-[10.5px] text-zinc-500">@${h}${rel ? ` · <span class="text-zinc-400">${rel}</span>` : ''}</div></div>${face(AV[a], 34)}`, i === arr.length - 1)))}
  <div class="px-1 pt-1">${cap('Feeds')}</div>
  ${box([row(`${ic('Rss')}<div class="flex-1"><div class="text-[13px] font-bold leading-tight">${hl('Photography', 'phot')}</div><div class="text-[10.5px] text-zinc-500">by @bob.bsky.social</div></div><span class="w-[34px] h-[34px] rounded-lg" style="background:${PH[2]}"></span>`, true)])}
</div>`)}`;

// ── Results: one mixed list. Every card has the same shape ──
// head: picture (round = person, rounded square = feed or the post's author) · name · @handle/by · kind tag · action
// body: bio / description / the post's text (+ its photos)  · foot: the numbers.
const KIND = { person: ['User', 'Person', 'text-violet-300 bg-violet-500/15'], post: ['MessageSquareText', 'Post', 'text-amber-300 bg-amber-500/15'], feed: ['Rss', 'Feed', 'text-emerald-300 bg-emerald-500/15'] };
const tag = (k) => `<span class="inline-flex items-center gap-1 text-[8.5px] font-black uppercase tracking-wide rounded px-1.5 py-[2px] ${KIND[k][2]}">${I(KIND[k][0], 9, 2.5)}${KIND[k][1]}</span>`;
const btn = (t, on) => on ? `<span class="h-7 px-3 rounded-full bg-white/10 border border-white/10 text-zinc-300 text-[10.5px] font-bold flex items-center">${t}</span>` : `<span class="h-7 px-3 rounded-full bg-white text-black text-[10.5px] font-bold flex items-center">${t}</span>`;
const stat = (icn, n, l = '') => `<span class="flex items-center gap-1">${icn ? I(icn, 11) : ''}<b class="text-zinc-300">${n}</b>${l}</span>`;
const card = ({ kind, pic, square, name, sub, action, text, media = '', foot, rel }) => `<div class="rounded-2xl bg-white/[0.04] border border-white/10 p-3">
  <div class="flex items-center gap-2.5">${square ? `<span class="w-9 h-9 rounded-xl flex-shrink-0" style="background:${pic}"></span>` : face(pic, 36)}
    <div class="flex-1 min-w-0"><div class="flex items-center gap-1.5"><span class="text-[13px] font-bold truncate">${name}</span>${tag(kind)}</div><div class="text-[10.5px] text-zinc-500 truncate">${sub}${rel ? ` · <span class="text-zinc-300">${rel}</span>` : ''}</div></div>${action || ''}</div>
  ${text ? `<div class="text-[12px] text-zinc-300 leading-snug mt-2" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${text}</div>` : ''}${media}
  <div class="flex gap-3.5 mt-2 text-[10px] text-zinc-500">${foot}</div></div>`;
const photos = (...ph) => `<div class="flex gap-1 mt-2">${ph.map((p) => `<span class="flex-1 h-[92px] rounded-lg" style="background:${PH[p]}"></span>`).join('')}</div>`;
const video = (p) => `<div class="relative mt-2 h-[120px] rounded-lg" style="background:${PH[p]}"><span class="absolute inset-0 flex items-center justify-center"><span class="w-9 h-9 rounded-full bg-black/50 flex items-center justify-center">${I('Play', 15, 3, 'fill-white')}</span></span><span class="absolute bottom-1.5 right-1.5 text-[9px] font-black bg-black/60 rounded px-1">0:24</span></div>`;

const C = {
  lucia: card({ kind: 'person', pic: AV[0], name: 'Lucía Photo', sub: '@lucia.bsky.social', rel: 'Follows you', action: btn('Follow'), text: 'Street & harbour photography from Buenos Aires. Prints on my site. 📷', foot: stat('', '12.4K', ' followers') + stat('', '310', ' following') + stat('', '1.8K', ' posts') }),
  sky: card({ kind: 'person', pic: AV[3], name: 'Sky Watch', sub: '@skywatch.bsky.social', action: btn('Following', true), text: 'Aurora alerts and night-sky photos.', foot: stat('', '3.4K', ' followers') + stat('', '88', ' following') + stat('', '640', ' posts') }),
  feed: card({ kind: 'feed', pic: PH[2], square: true, name: 'Photography', sub: 'by @bob.bsky.social', action: btn('Save'), text: 'The best photos on Bluesky, no text-only posts. Curated every hour.', foot: stat('Heart', '12K', ' likes') + stat('', '', '<span class="text-zinc-500">Open to see its posts</span>') }),
  p1: card({ kind: 'post', pic: AV[0], name: 'Lucía Photo', sub: '@lucia.bsky.social · 2h', text: 'Morning fog over the harbour. <span class="text-blue-400">#photography</span>', media: photos(4, 6), foot: stat('MessageCircle', 48) + stat('Repeat2', 120) + stat('Heart', '1.2K') }),
  p2: card({ kind: 'post', pic: AV[2], name: 'Mateo R.', sub: '@mateo.ar · 1d', text: 'Any tips for street photography at night? My shots always come out blurry.', foot: stat('MessageCircle', 57) + stat('Repeat2', 4) + stat('Heart', 94) }),
  p3: card({ kind: 'post', pic: AV[3], name: 'Sky Watch', sub: '@skywatch.bsky.social · 5h', text: 'Tonight’s aurora from the lake, 8 s exposure.', media: video(6), foot: stat('MessageCircle', 31) + stat('Repeat2', 75) + stat('Heart', 860) }),
};
const filters = (on, sort = true) => `<div class="absolute bottom-3 inset-x-0 flex justify-center gap-1.5 z-10">
  <div class="h-[40px] rounded-full bg-black/60 backdrop-blur-xl border border-white/15 flex items-center p-1 gap-0.5 shadow-2xl">${['All', 'Users', 'Posts', 'Feeds'].map((t) => `<span class="h-full px-3 rounded-full flex items-center text-[11px] font-bold ${t === on ? 'bg-white text-black' : 'text-white/60'}">${t}</span>`).join('')}</div>
  ${sort ? `<div class="h-[40px] rounded-full bg-black/60 backdrop-blur-xl border border-white/15 flex items-center px-3 gap-1 text-[11px] font-bold shadow-2xl">${I('ArrowDownUp', 12)}Top</div>` : ''}</div>`;
const list = (cards, on, sort) => `<div class="px-3 pt-2.5 space-y-2 h-full overflow-hidden">${cards.join('')}</div><div class="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#050505] to-transparent"></div>${filters(on, sort)}`;
const allMixed = `${topbar('photography')}${body(list([C.lucia, C.p1, C.feed, C.p2, C.sky, C.p3], 'All', true))}`;
const users = `${topbar('photography')}${body(list([C.lucia, C.sky, card({ kind: 'person', pic: AV[5], name: 'Photo Club BA', sub: '@photoclub.ar', action: btn('Follow'), text: 'Monthly photo walks in Buenos Aires. Join us!', foot: stat('', '2.1K', ' followers') + stat('', '45', ' following') + stat('', '210', ' posts') }), card({ kind: 'person', pic: AV[4], name: 'Sofía Ruiz', sub: '@sofi.bsky.social', action: btn('Follow'), text: 'Film photography · 35 mm · coffee', foot: stat('', '980', ' followers') + stat('', '400', ' following') + stat('', '1.1K', ' posts') })], 'Users', false))}`;

// ── Compact variant: the same shape in one line less (rows inside one box) ──
const crow = ({ kind, pic, square, name, sub, action, text, thumb, foot }, last) => `<div class="flex gap-2.5 px-3 py-2.5 ${last ? '' : 'border-b border-white/5'}">
  ${square ? `<span class="w-9 h-9 rounded-xl flex-shrink-0" style="background:${pic}"></span>` : face(pic, 36)}
  <div class="flex-1 min-w-0"><div class="flex items-center gap-1.5"><span class="text-[12.5px] font-bold truncate">${name}</span>${tag(kind)}</div><div class="text-[10px] text-zinc-500 truncate">${sub}</div>
    ${text ? `<div class="text-[11.5px] text-zinc-300 leading-snug mt-1" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${text}</div>` : ''}
    <div class="flex gap-3 mt-1.5 text-[9.5px] text-zinc-500">${foot}</div></div>
  ${action ? `<div class="flex-shrink-0">${action}</div>` : ''}${thumb != null ? `<span class="w-[60px] h-[60px] rounded-lg flex-shrink-0" style="background:${PH[thumb]}"></span>` : ''}</div>`;
const compact = `${topbar('photography')}${body(`<div class="px-3 pt-2.5 h-full overflow-hidden">${box([
  crow({ kind: 'person', pic: AV[0], name: 'Lucía Photo', sub: '@lucia.bsky.social · Follows you', action: btn('Follow'), text: 'Street & harbour photography from Buenos Aires.', foot: stat('', '12.4K', ' followers') + stat('', '1.8K', ' posts') }),
  crow({ kind: 'post', pic: AV[0], name: 'Lucía Photo', sub: '@lucia.bsky.social · 2h', text: 'Morning fog over the harbour. #photography', thumb: 4, foot: stat('MessageCircle', 48) + stat('Repeat2', 120) + stat('Heart', '1.2K') }),
  crow({ kind: 'feed', pic: PH[2], square: true, name: 'Photography', sub: 'by @bob.bsky.social', action: btn('Save'), text: 'The best photos on Bluesky, no text-only posts.', foot: stat('Heart', '12K', ' likes') }),
  crow({ kind: 'post', pic: AV[2], name: 'Mateo R.', sub: '@mateo.ar · 1d', text: 'Any tips for street photography at night? My shots always come out blurry.', foot: stat('MessageCircle', 57) + stat('Repeat2', 4) + stat('Heart', 94) }),
  crow({ kind: 'person', pic: AV[3], name: 'Sky Watch', sub: '@skywatch.bsky.social', action: btn('Following', true), text: 'Aurora alerts and night-sky photos.', foot: stat('', '3.4K', ' followers') + stat('', '640', ' posts') }),
  crow({ kind: 'post', pic: AV[3], name: 'Sky Watch', sub: '@skywatch.bsky.social · 5h', text: 'Tonight’s aurora from the lake, 8 s exposure.', thumb: 6, foot: stat('MessageCircle', 31) + stat('Repeat2', 75) + stat('Heart', 860) }),
  crow({ kind: 'post', pic: AV[5], name: 'Analog Club', sub: '@analog.club · 1d', text: 'Portra 400 vs Ektar for snow?', thumb: 2, foot: stat('MessageCircle', 12) + stat('Heart', 210) }, true),
])}</div><div class="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#050505] to-transparent"></div>${filters('All', true)}`)}`;

const note = (t) => `<div class="text-[12px] text-zinc-400 leading-relaxed max-w-[1440px]">${t}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1520px]"><div class="text-[26px] font-black">Search page · round 2</div>
${note('Your choices from round 1: before searching only the history (A’s look), live suggestions while typing (C), results mixed in one list with the filters at the bottom. Names and photos are examples; everything would be real.')}
<div class="mt-6 text-[19px] font-black mb-1">1 · Before searching, and while typing</div>
${note('The history as long as it is, newest first, each with its × (and “Clear all”). Words with 🕘, #tags with #, a person with the person icon, name, @handle and their photo on the right; a tap on a person opens their profile, a word or tag searches it again. When nothing was searched yet: a short hint. While typing: what you typed, matching history and #tags, people and feeds, all in the same rows.')}
<div class="flex gap-[26px] mt-3">${phone(history, 'Before searching · the history')}${phone(historyEmpty, 'Before searching · nothing searched yet')}${phone(typing, 'While typing “phot”')}</div>
<div class="mt-10 text-[19px] font-black mb-1">2 · Results: everything mixed</div>
${note('Every result is a card of the same shape, so they mix well: <b class="text-zinc-200">picture · name · tag (Person / Post / Feed) · its button</b> on top, the bio / description / text below, the numbers at the bottom. A person: Follow (or Following), “Follows you”, bio, followers · following · posts. A feed: Save, its creator, description, likes. A post: author, time, text, its photos or video, replies · reposts · likes. Order: the best matching people and feeds go first, then posts with another person or feed every few posts. The filter pill floats at the bottom (like Explore’s): <b class="text-zinc-200">All · Users · Posts · Feeds</b>; next to it Top / Latest, for posts.')}
<div class="flex gap-[26px] mt-3">${phone(allMixed, 'R1 · All, cards')}${phone(compact, 'R2 · All, compact rows', 'The same shape in rows inside one box: more results per screen, a post’s photo small on the right.')}${phone(users, 'R1 · Users filter', 'Only people; Top / Latest hides (it’s for posts).')}</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1580, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-2.png'), fullPage: true });
  await browser.close();
})();
