// Search page, round 7 (owner 2026-12-10): colours and spacing of the result cards, like the Feeds tab; the app's username pill. Run: node docs/history/design/search/round7.cjs → options-7.png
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


const AVS = (a, s) => `<span class="inline-block rounded-full flex-shrink-0" style="width:${s}px;height:${s}px;background:${AV[a]}"></span>`;
const SERVERS = ['bsky.social'];
// The app's username pill (components/UserHandle.tsx): name white | server green | blue check segment.
// A handle on its own domain gets the check (the app's rule today); one on bsky.social doesn't.
const CHECK = `<span class="h-full px-1.5 bg-blue-600 flex items-center"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg></span>`;
const uh = (h, { size = 22, bg = 'bg-[#1a1a1a] border-white/10' } = {}) => {
  const fs = size >= 22 ? 11 : 10;
  const srv = SERVERS.find((s) => h.endsWith(s));
  const t = (x, c = 'text-white') => `<span class="h-full flex items-center px-2 text-[${fs}px] font-bold leading-none tracking-wide ${c}">${x}</span>`;
  const inner = srv ? `${t(h.replace('.' + srv, ''))}<span class="h-full w-px bg-white/10"></span>${t(srv, 'text-emerald-400')}` : `${t(h)}${CHECK}`;
  return `<span class="inline-flex items-center rounded-full border overflow-hidden flex-shrink-0 max-w-full ${bg}" style="height:${size}px">${inner}</span>`;
};
const num = (n, l) => `<b class="text-zinc-300 font-bold">${n}</b> ${l}`;
const two = (t, fs = 11.5, lh = 15) => `<div class="text-[${fs}px] leading-[${lh}px] text-zinc-300" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${t}</div>`;
const sqr = (bg, s, r, badge = '') => `<span class="relative rounded-${r} overflow-hidden flex-shrink-0" style="width:${s}px;height:${s}px;background:${bg}">${badge}</span>`;
const txtSq = (s, r) => `<span class="rounded-${r} bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-500 flex-shrink-0" style="width:${s}px;height:${s}px">${I('TextAlignStart', 18)}</span>`;
const vb = `<span class="absolute inset-0 flex items-center justify-center"><span class="w-5 h-5 rounded-full bg-black/55 flex items-center justify-center">${I('Play', 9, 3, 'fill-white')}</span></span>`;
const nb = (n) => `<span class="absolute top-0.5 right-0.5 text-[7.5px] font-black bg-black/60 rounded px-1">1/${n}</span>`;
const feedBtns = (saved) => `<span class="p-2 text-gray-600 flex-shrink-0">${I('Info', 18)}</span><span class="w-9 h-9 rounded-lg flex items-center justify-center border flex-shrink-0 ${saved ? 'bg-blue-600 text-white border-blue-500' : 'bg-white/5 text-gray-400 border-white/5'}">${I('Bookmark', 18, 2, saved ? 'fill-current' : '')}</span>`;
const follow = (on, h = 28) => on ? `<span class="px-3.5 rounded-full bg-white/10 border border-white/10 text-zinc-300 text-[11px] font-bold flex items-center flex-shrink-0" style="height:${h}px">Following</span>` : `<span class="px-4 rounded-full bg-white text-black text-[11px] font-bold flex items-center flex-shrink-0" style="height:${h}px">Follow</span>`;
const fy = `<span class="text-[9px] font-bold text-sky-300 bg-sky-400/15 rounded-full px-1.5 h-[18px] inline-flex items-center flex-shrink-0">Follows you</span>`;

// Today (round 6), for comparison.
const today = (() => {
  const card = (left, mid, right = '') => `<div class="flex items-center gap-2.5 h-[60px] px-2 rounded-2xl bg-white/[0.04] border border-white/10">${left}<div class="flex-1 min-w-0 flex flex-col justify-center gap-[2px]">${mid}</div>${right}</div>`;
  const hp = (h) => `<span class="inline-flex items-center h-[16px] rounded-full bg-blue-500/10 border border-blue-400/15 px-1.5 text-[9.5px] font-semibold text-blue-400">@${h}</span>`;
  const who = (a, name, h) => `<span class="inline-flex items-center gap-1 h-[18px] max-w-full rounded-full pl-[2px] pr-2 bg-white/[0.07] border border-white/10">${AVS(a, 14)}<span class="truncate text-[9.5px] font-bold text-white">${name}</span><span class="truncate text-[8.5px] text-blue-400 font-semibold">@${h}</span></span>`;
  return {
    user: (a, name, h, p, f, g, o = {}) => card(`<span class="w-11 h-11 rounded-full flex-shrink-0" style="background:${AV[a]}"></span>`, `<div class="truncate text-[12px] font-bold leading-4">${name}</div><div class="flex items-center gap-1">${hp(h)}${o.rel ? fy : ''}</div><div class="truncate text-[9.5px] text-zinc-500">${num(p, 'posts')} · ${num(f, 'followers')}</div>`, follow(o.on)),
    feed: (bg, name, desc, a, h, likes, saved) => card(`<span class="w-11 h-11 rounded-xl flex-shrink-0" style="background:${bg}"></span>`, `<div class="truncate text-[12px] font-bold leading-4">${name}</div><div class="truncate text-[10.5px] text-zinc-400">${desc}</div><div class="flex items-center gap-1 text-[9.5px] text-zinc-500">by ${who(a, '', h).replace('<span class="truncate text-[9.5px] font-bold text-white"></span>', '')} · ${num(likes, 'likes')}</div>`, feedBtns(saved)),
    post: (left, a, name, h, d, t) => card(left, `<div class="flex items-center gap-2"><span class="flex-1 min-w-0 flex">${who(a, name, h)}</span><span class="text-[9.5px] text-zinc-500 font-semibold">${d}</span></div>${two(t, 11, 14)}`),
    gap: 'space-y-1.5', thumb: 44,
  };
})();

// Options. Each = the card frame + sizes. The Feeds tab card today: p-2.5, rounded-xl, bg-black/20 border-white/5,
// 36 px picture, 13 px bold title, 10 px grey description, 1.5 (6 px) between cards.
const make = ({ frame, gap, thumb, title, sub, pill, pillBg, row = 'gap-3', pad }) => {
  const card = (left, mid, right = '') => `<div class="flex items-center ${row} ${pad} ${frame}">${left}<div class="flex-1 min-w-0 flex flex-col gap-[3px]">${mid}</div>${right}</div>`;
  const T = (t) => `<div class="truncate text-[${title}px] font-bold leading-tight text-white">${t}</div>`;
  const P = (h) => uh(h, { size: pill, bg: pillBg });
  return {
    user: (a, name, h, p, f, g, o = {}) => card(`<span class="rounded-full flex-shrink-0" style="width:${thumb}px;height:${thumb}px;background:${AV[a]}"></span>`,
      `<div class="flex items-center gap-1.5 min-w-0"><span class="min-w-0">${T(name)}</span>${o.rel ? fy : ''}</div><div class="flex min-w-0">${P(h)}</div><div class="truncate text-[${sub}px] text-zinc-500">${num(p, 'posts')} · ${num(f, 'followers')} · ${num(g, 'following')}</div>`, follow(o.on)),
    feed: (bg, name, desc, a, h, likes, saved) => card(`<span class="rounded-xl flex-shrink-0" style="width:${thumb}px;height:${thumb}px;background:${bg}"></span>`,
      `${T(name)}<div class="truncate text-[${sub + 0.5}px] text-zinc-400 leading-tight">${desc}</div><div class="flex items-center gap-1.5 min-w-0 text-[${sub}px] text-zinc-500"><span>by</span>${P(h)}<span class="truncate">· ${num(likes, 'likes')}</span></div>`, feedBtns(saved)),
    post: (left, a, name, h, d, t) => card(left,
      `<div class="flex items-center gap-2 min-w-0">${AVS(a, 18)}<span class="min-w-0 flex-1 truncate text-[${title}px] font-bold leading-tight">${name}</span><span class="text-[${sub}px] text-zinc-500 font-semibold flex-shrink-0">${d}</span></div><div class="flex">${P(h)}</div>${two(t, sub + 1.5, sub + 5)}`),
    gap, thumb,
  };
};
const A = make({ frame: 'rounded-xl bg-black/20 border border-white/5', pad: 'p-2.5', gap: 'space-y-1.5', thumb: 40, title: 13.5, sub: 10, pill: 20, pillBg: 'bg-[#1a1a1a] border-white/10' });
const B = make({ frame: 'rounded-2xl bg-white/[0.035] border border-white/[0.07]', pad: 'p-3', gap: 'space-y-2', thumb: 48, title: 15, sub: 10.5, pill: 22, pillBg: 'bg-[#1a1a1a] border-white/10', row: 'gap-3.5' });
const C = make({ frame: 'border-b border-white/[0.06]', pad: 'py-3 px-1', gap: '', thumb: 44, title: 14, sub: 10, pill: 20, pillBg: 'bg-black/60 border-white/10' });

const cardsOf = (O) => {
  const s = (bg, badge) => sqr(bg, O.thumb, 'lg', badge);
  return {
    lucia: O.user(0, 'Lucía Photo', 'lucia.bsky.social', '1.8K', '12.4K', 310, { rel: true }),
    sky: O.user(3, 'Sky Watch', 'skywatch.bsky.social', 640, '3.4K', 88, { on: true }),
    club: O.user(2, 'Photo Club BA', 'photoclub.ar', 210, '2.1K', 45),
    fPhoto: O.feed(PH[2], 'Photography', 'The best photos on Bluesky, no text-only posts.', 1, 'bob.bsky.social', '12K', true),
    fFilm: O.feed(PH[7], 'Film Photography', 'Analog only: 35 mm, medium format, instant.', 5, 'analog.club', '3.2K', false),
    p1: O.post(s(PH[4], nb(2)), 0, 'Lucía Photo', 'lucia.bsky.social', 'Dec 9 · 2h', 'Morning fog over the harbour, shot on the way to work. <span class="text-blue-400 font-bold">#photography</span>'),
    p2: O.post(txtSq(O.thumb, 'lg'), 1, 'Mateo', 'mateo.ar', 'Dec 8 · 1d', 'Any tips for street photography at night? My shots always come out blurry, even at 1/60.'),
    p3: O.post(s(PH[6], vb), 3, 'Sky Watch', 'skywatch.bsky.social', 'Dec 6 · 3d', 'Tonight’s aurora from the lake, 8 s exposure. Sound on 🔊'),
    p4: O.post(s(PH[2]), 5, 'Analog Club', 'analog.club', 'Dec 2 · 1w', 'Portra 400 vs Ektar for snow? Our members voted, results inside.'),
  };
};
const listOf = (O) => { const c = cardsOf(O); return `<div class="${O.gap}">${[c.lucia, c.fPhoto, c.p1, c.p2, c.sky, c.p3, c.fFilm, c.p4, c.club].join('')}</div>`; };

// The real Feeds tab card (SearchTab.tsx FeedCard), as the reference the owner likes.
const realFeed = (bg, name, desc, h, subs, saved) => `<div class="relative flex items-center gap-3 p-2.5 rounded-xl border ${saved ? 'bg-white/5 border-white/10' : 'bg-black/20 border-white/5'}"><span class="w-9 h-9 rounded-xl flex-shrink-0" style="background:${bg}"></span><div class="min-w-0 flex-1"><div class="text-[13px] font-bold truncate leading-tight ${saved ? 'text-white' : 'text-gray-200'}">${name}</div><div class="text-[10px] text-gray-400 truncate leading-tight mt-0.5">${desc}</div><div class="flex items-center gap-1.5 mt-1 text-[9px] font-medium text-gray-600 uppercase tracking-wide"><span class="text-blue-400">@${h}</span><span class="w-0.5 h-0.5 bg-gray-600 rounded-full"></span><span>${subs} subs</span></div></div>${feedBtns(saved)}</div>`;
const feedsTab = `<div class="space-y-1.5">${[realFeed(PH[2], 'Photography', 'The best photos on Bluesky, no text-only posts.', 'bob.bsky.social', '12K', true), realFeed(PH[7], 'Film Photography', 'Analog only: 35 mm, medium format, instant.', 'analog.club', '3.2K', false), realFeed(PH[4], 'Sky & Weather', 'Clouds, storms and auroras.', 'skywatch.bsky.social', '980', false)].join('')}</div>`;

const glass = 'h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center shadow-[0_8px_30px_rgba(0,0,0,0.45)]';
const bar = `<div class="grid grid-cols-[1fr_auto_1fr] items-center px-3"><span></span><div class="${glass} p-1 gap-0.5"><span class="h-full px-3 rounded-full bg-white text-black flex items-center gap-1 text-[11px] font-bold">${I('Layers', 14)}All</span>${['Users', 'GalleryVerticalEnd', 'Rss'].map((n) => `<span class="h-full w-9 flex items-center justify-center text-white/60">${I(n, 15)}</span>`).join('')}</div><span></span></div>`;
const pageOf = (q, content, b = bar) => `${topbar(q)}${body(`<div class="px-3 pt-2.5 h-full overflow-hidden">${content}</div>${b ? `<div class="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 via-black/40 to-transparent"></div><div class="absolute bottom-3 inset-x-0 z-10">${b}</div>` : ''}`)}`;

// Recent searches with the app's pill.
const recentOf = (O, title) => {
  const x = `<span class="text-zinc-600">${I('X', 13)}</span>`;
  const person = (a, name, h) => `<div class="flex items-center gap-3 px-3 py-2.5">${AVS(a, 36)}<div class="flex-1 min-w-0 flex flex-col gap-1"><div class="truncate text-[${title}px] font-bold leading-tight">${name}</div><div class="flex">${uh(h, { size: 20 })}</div></div>${x}</div>`;
  const term = (t) => `<div class="flex items-center gap-3 px-3 py-3"><span class="w-9 flex justify-center text-zinc-500">${I('History', 16)}</span><span class="flex-1 truncate text-[${title - 0.5}px] font-semibold text-zinc-200">${t}</span>${x}</div>`;
  const tag = (t) => `<div class="flex items-center gap-3 px-3 py-3"><span class="w-9 flex justify-center text-zinc-500">${I('Hash', 16)}</span><span class="flex-1"><span class="inline-flex items-center h-[22px] rounded-full bg-blue-500/15 text-blue-300 px-2.5 text-[12px] font-bold">#${t}</span></span>${x}</div>`;
  return `<div class="pt-1 space-y-2"><div class="flex justify-between items-center px-1"><span class="text-[10px] font-black text-white/35 uppercase tracking-[0.18em]">Recent searches</span><span class="text-[10px] font-bold text-blue-400">Clear all</span></div>
  <div class="rounded-xl bg-black/20 border border-white/5 overflow-hidden divide-y divide-white/5">${[term('film photography'), person(0, 'Lucía Photo', 'lucia.bsky.social'), tag('sunset'), person(2, 'Mateo', 'mateo.ar'), term('night street tips'), person(3, 'Sky Watch', 'skywatch.bsky.social'), tag('aurora'), term('portra 400')].join('')}</div></div>`;
};

const zoomRow = (O, label, lines) => { const c = cardsOf(O); return `<div class="flex items-start gap-10"><div class="w-[330px] scale-[1.3] origin-top-left space-y-2 mb-[120px]">${c.lucia}${c.fPhoto}${c.p1}${c.p2}</div><div class="ml-[110px] pt-2 text-[12px] text-zinc-400 leading-relaxed max-w-[520px]"><b class="text-zinc-100 text-[15px]">${label}</b><br>${lines}</div></div>`; };
const note = (t) => `<div class="text-[12.5px] text-zinc-400 leading-relaxed max-w-[1150px]">${t}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1490px]"><div class="text-[26px] font-black">Search results · round 7 · colours and spacing</div>
${note('Same order inside each card as today. What changes: the frame and spacing (taken from the Feeds tab), bigger titles, and the @handle shown with the app’s own username pill (name in white · server in green · blue check, the same as on posts in the feed and in comments). A post’s author name becomes its title, with the pill under it. “Follows you” moves next to a person’s name (there’s no room for it beside the bigger pill). Three options for the frame: <b class="text-zinc-200">A</b> just like the Feeds tab · <b class="text-zinc-200">B</b> roomier, bigger pictures and titles · <b class="text-zinc-200">C</b> no boxes, rows with a thin line between them.')}
<div class="mt-7 text-[19px] font-black mb-3">Reference · today’s search cards and the Feeds tab cards</div>
<div class="flex gap-12 items-start"><div class="w-[330px] scale-[1.15] origin-top-left space-y-1.5 mb-10">${(() => { const t = today; return [t.user(0, 'Lucía Photo', 'lucia.bsky.social', '1.8K', '12.4K', 310, { rel: true }), t.feed(PH[2], 'Photography', 'The best photos on Bluesky, no text-only posts.', 1, 'bob.bsky.social', '12K', true), t.post(sqr(PH[4], 44, 'lg', nb(2)), 0, 'Lucía Photo', 'lucia.bsky.social', 'Dec 9 · 2h', 'Morning fog over the harbour, shot on the way to work.')].join(''); })()}<div class="text-[11px] text-zinc-500 pt-1">Search today</div></div>
<div class="w-[330px] scale-[1.15] origin-top-left ml-[40px]">${feedsTab}<div class="text-[11px] text-zinc-500 pt-2">Feeds tab (the one you like)</div></div></div>
<div class="mt-10 text-[19px] font-black mb-4">The cards up close</div>
<div class="space-y-6 pl-1">
${zoomRow(A, 'A · like the Feeds tab', 'The Feeds tab frame as it is: dark, a thin line, rounded 12 px, 6 px between cards. Titles 13.5 px (now 12). Pictures 40 px. The username pill 20 px high.')}
${zoomRow(B, 'B · roomier', 'The same look with more air: 12 px inside each card, 8 px between them, titles 15 px, pictures 48 px, the username pill at full size (22 px, as on posts). Fewer results fit on screen.')}
${zoomRow(C, 'C · no boxes', 'Each result is a row with a thin line under it, no card around it (like a list in Settings). Titles 14 px, pictures 44 px. The cleanest, but results run together more.')}
</div>
<div class="mt-6 text-[19px] font-black mb-1">On the page (All)</div>
<div class="flex gap-[22px] mt-3">${phone(pageOf('photography', listOf(A)), 'A · like the Feeds tab')}${phone(pageOf('photography', listOf(B)), 'B · roomier')}${phone(pageOf('photography', listOf(C)), 'C · no boxes')}${phone(pageOf('', recentOf(A, 14), ''), 'Recent searches', 'Same frame as A, people with the username pill')}</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1540, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-7.png'), fullPage: true });
  await browser.close();
})();
