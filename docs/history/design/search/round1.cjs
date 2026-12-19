// Search page, round 1 (owner 2026-12-09: "how could the app's general search page be improved?").
// Run: node docs/history/design/search/round1.cjs → options-1.png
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

// ── Today (for comparison) ──
const todayEmpty = `${topbar('').replace('Search Bluesky', 'Search protocol...')}${body(`<div class="px-4 pt-4">
  <div class="flex justify-between">${cap('Recent')}<span class="text-[10px] font-black text-blue-500 tracking-widest">CLEAR</span></div>
  <span class="inline-block mt-3 px-3 py-1.5 bg-white/5 rounded-lg text-[11px] font-bold text-gray-400 border border-white/5">Cyberpunk aesthetics</span>
  <div class="mt-5">${cap('Protocol Pulse')}</div>
  <div class="relative h-[400px] mt-2">${[['photography', 30, 40, 70], ['music', 160, 90, 22], ['art', 60, 160, 40], ['news', 200, 220, 18], ['dogs', 30, 280, 26], ['coffee', 150, 330, 15]].map(([w, x, y, s]) => `<span class="absolute font-black text-white/40" style="left:${x}px;top:${y}px;font-size:${s}px">${w}</span>`).join('')}</div>
  <div class="mt-1 text-[10.5px] text-red-300/80 leading-snug">“Recent” is a made-up example and “Clear” does nothing.</div></div>`)}`;
const todayResults = `${topbar('photo').replace('Search Bluesky', 'Search protocol...')}${body(`<div class="flex gap-1 px-4 py-2 border-b border-white/5">${['ALL', 'FEEDS', 'USERS', 'POSTS'].map((c, i) => `<span class="px-3 py-1.5 rounded-lg text-[11px] font-bold border ${i ? 'bg-white/5 text-gray-400 border-white/5' : 'bg-white text-black border-white'}">${c}</span>`).join('')}</div>
  <div class="px-3 pt-3 space-y-3">
  <div class="flex items-center gap-2"><span class="w-1 h-3.5 rounded bg-emerald-400"></span><span class="text-[11px] font-black tracking-[0.15em]">FEED GENERATORS</span><span class="text-[9px] bg-white/10 rounded px-1">1</span><span class="ml-auto text-[9px] font-black text-blue-400">SEE ALL</span></div>
  <div class="rounded-xl bg-white/[0.04] border border-white/10 p-2.5 flex items-center gap-3"><span class="w-10 h-10 rounded-lg" style="background:${PH[2]}"></span><div class="flex-1"><div class="text-[13px] font-bold">Photography</div><div class="text-[10px] text-zinc-500">@BOB.BSKY.SOCIAL · 12K SUBS</div></div><span class="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center">${I('Bookmark', 15)}</span></div>
  <div class="flex items-center gap-2"><span class="w-1 h-3.5 rounded bg-violet-400"></span><span class="text-[11px] font-black tracking-[0.15em]">COMMUNITY</span><span class="ml-auto text-[9px] font-black text-blue-400">SEE ALL</span></div>
  ${[0, 1].map((i) => `<div class="rounded-xl bg-white/[0.04] border border-white/10 p-2.5 flex items-center gap-3">${face(AV[i], 40)}<div class="flex-1"><div class="text-[13px] font-bold">${['Lucía Photo', 'Mateo R.'][i]}</div>${pill(['lucia.bsky.social', 'mateo.ar'][i])}</div><span class="px-3 py-1.5 rounded-full bg-white text-black text-[11px] font-bold">Follow</span></div>`).join('')}
  <div class="flex items-center gap-2"><span class="w-1 h-3.5 rounded bg-amber-400"></span><span class="text-[11px] font-black tracking-[0.15em]">PUBLIC POSTS</span><span class="ml-auto text-[9px] font-black text-blue-400">SEE ALL</span></div>
  ${[0, 1].map((i) => `<div class="rounded-xl bg-white/[0.04] border border-white/10 p-2.5 flex gap-3"><span class="w-12 h-12 rounded-lg" style="background:${PH[i + 3]}"></span><div class="flex-1 min-w-0"><div class="flex text-[10px]"><span class="text-blue-400">@lucia</span><span class="ml-auto text-zinc-500">2026-12-09T11:30:00.000Z</span></div><div class="text-[12px] text-zinc-300">Morning fog over the harbour</div></div></div>`).join('')}
  <div class="text-[10.5px] text-red-300/80 leading-snug">The date is shown raw; names like “Feed generators”, “Community”, “Protocol” are technical; only 5 of each; no Top / Latest.</div></div>`)}`;

// ── A · Tidy list (like Bluesky, in SkyReels' glass) ──
const row = (inner, last) => `<div class="flex items-center gap-3 px-3 h-[46px] ${last ? '' : 'border-b border-white/5'}">${inner}</div>`;
const box = (rows) => `<div class="rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden">${rows.join('')}</div>`;
const person = (i, name, h, rel, last) => row(`${face(AV[i], 32)}<div class="flex-1 min-w-0"><div class="text-[12.5px] font-bold leading-tight">${name}</div><div class="text-[10px] text-zinc-500">@${h}${rel ? ` · <span class="text-zinc-400">${rel}</span>` : ''}</div></div><span class="px-3 py-1.5 rounded-full bg-white text-black text-[10.5px] font-bold">Follow</span>`, last);
const trend = (n, name, posts, hot, avs, last) => row(`<span class="w-4 text-[11px] font-black text-zinc-500 text-center">${n}</span><div class="flex-1 min-w-0"><div class="text-[12.5px] font-bold leading-tight flex items-center gap-1.5">${name}${hot ? '<span class="text-[8px] font-black text-orange-300 bg-orange-500/15 rounded px-1 py-px">HOT</span>' : ''}</div><div class="text-[10px] text-zinc-500">${posts} posts</div></div><div class="flex -space-x-1.5">${avs.map((a) => face(AV[a], 18)).join('')}</div>`, last);
const aEmpty = `${topbar('')}${body(`<div class="px-3 pt-3 space-y-2">
  <div class="flex justify-between items-center px-1">${cap('Recent searches')}<span class="text-[10px] font-bold text-blue-400">Clear all</span></div>
  ${box([['photography', 'Search'], ['@lucia.bsky.social', 'User'], ['#sunset', 'Hash']].map(([t, k], i, a) => row(`<span class="text-zinc-500">${I(k === 'User' ? 'User' : k === 'Hash' ? 'Hash' : 'History', 15)}</span><span class="flex-1 text-[12.5px] font-semibold text-zinc-200">${t}</span><span class="text-zinc-600">${I('X', 13)}</span>`, i === a.length - 1)))}
  <div class="px-1 pt-2">${cap('Trending on Bluesky')}</div>
  ${box([trend(1, 'Northern lights', '18.2K', true, [0, 3, 4]), trend(2, 'World Cup draw', '9.4K', true, [1, 2]), trend(3, 'Film photography', '3.1K', false, [5, 0, 2]), trend(4, 'Snow day', '2.7K', false, [3], true)])}
  <div class="px-1 pt-2">${cap('People to follow')}</div>
  ${box([person(4, 'Sofía Ruiz', 'sofi.bsky.social', 'Follows you'), person(2, 'Mateo R.', 'mateo.ar', '', true)])}
</div>`)}`;
const tabs = (list, on) => `<div class="flex px-3 border-b border-white/5">${list.map((t, i) => `<div class="flex-1 text-center py-2.5 text-[12px] font-bold relative ${i === on ? 'text-white' : 'text-zinc-500'}">${t}${i === on ? '<span class="absolute bottom-0 left-1/2 -translate-x-1/2 w-8 h-[2.5px] rounded-full bg-white"></span>' : ''}</div>`).join('')}</div>`;
const postRow = (i, name, h, time, text, ph, likes, replies, extra = '') => `<div class="flex gap-2.5 px-3 py-2.5 border-b border-white/5">${face(AV[i], 32)}<div class="flex-1 min-w-0"><div class="flex items-center gap-1.5 text-[11px] min-w-0"><b class="whitespace-nowrap">${name}</b><span class="text-zinc-500 truncate">@${h} · ${time}</span></div><div class="text-[12.5px] text-zinc-300 leading-snug mt-0.5">${text}</div>${extra}<div class="flex gap-4 mt-1.5 text-zinc-500 text-[10px] font-bold"><span class="flex items-center gap-1">${I('MessageCircle', 12)}${replies}</span><span class="flex items-center gap-1">${I('Heart', 12)}${likes}</span></div></div>${ph != null ? `<span class="w-[58px] h-[58px] rounded-lg flex-shrink-0" style="background:${PH[ph]}"></span>` : ''}</div>`;
const aResults = `${topbar('photography')}${body(`${tabs(['Top', 'Latest', 'People', 'Feeds'], 0)}
  <div class="px-3 pt-2.5 pb-1 flex justify-between items-center">${cap('People')}<span class="text-[10px] font-bold text-blue-400">See all</span></div>
  <div class="flex gap-3 px-3 pb-2.5 border-b border-white/5">${[[0, 'Lucía'], [3, 'Sky Watch'], [2, 'Mateo'], [4, 'Sofía'], [5, 'Analog']].map(([a, n]) => `<div class="w-[54px] text-center">${face(AV[a], 50)}<div class="text-[9.5px] font-bold text-zinc-300 truncate mt-1">${n}</div></div>`).join('')}</div>
  ${postRow(0, 'Lucía', 'lucia.bsky.social', '2h', 'Morning fog over the harbour. #photography', 4, '1.2K', 48)}
  ${postRow(3, 'Sky Watch', 'skywatch.bsky.social', '5h', 'Tonight’s aurora from the lake, 8 s exposure.', 6, 860, 31)}
  ${postRow(2, 'Mateo R.', 'mateo.ar', '1d', 'Any tips for street photography at night? My shots always come out blurry.', null, 94, 57)}
  ${postRow(5, 'Analog Club', 'analog.club', '1d', 'Portra 400 vs Ektar for snow?', 2, 210, 12)}`)}`;

// ── B · Visual (the Explore look: photos and videos first) ──
const tile = (ph, { likes, video, h = 150, txt } = {}) => `<div class="relative rounded-xl overflow-hidden border border-white/5" style="height:${h}px;background:${txt ? '#121214' : PH[ph]}">
  ${txt ? `<div class="p-2 text-[10.5px] text-zinc-300 leading-snug">${txt}</div>` : ''}
  ${video ? `<span class="absolute top-1.5 right-1.5 text-white/90">${I('Play', 12, 3, 'fill-white')}</span>` : ''}
  <span class="absolute bottom-1.5 left-1.5 right-1.5 flex items-center gap-1 text-[9px] font-bold">${face(AV[ph % 6], 13)}<span class="flex-1"></span>${I('Heart', 10)}${likes}</span></div>`;
const bEmpty = `${topbar('')}${body(`<div class="px-3 pt-3">
  <div class="flex justify-between items-center px-1 mb-2">${cap('Recent')}<span class="text-[10px] font-bold text-blue-400">Clear all</span></div>
  <div class="flex flex-wrap gap-1.5">${['photography', '#sunset', 'lucia', 'aurora'].map((t) => `<span class="h-7 pl-3 pr-2 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-bold text-zinc-300 flex items-center gap-1.5">${t}<span class="text-zinc-600">${I('X', 11)}</span></span>`).join('')}</div>
  <div class="px-1 mt-4 mb-2">${cap('Trending now')}</div>
  <div class="grid grid-cols-2 gap-2">${[['Northern lights', '18.2K', 6, true], ['World Cup draw', '9.4K', 1, true], ['Film photography', '3.1K', 2], ['Snow day', '2.7K', 4]].map(([n, p, ph, hot]) => `<div class="relative h-[92px] rounded-2xl overflow-hidden" style="background:${PH[ph]}"><div class="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent"></div><div class="absolute bottom-2 left-2.5 right-2"><div class="text-[12.5px] font-black leading-tight">${n}</div><div class="text-[9.5px] text-white/70 font-bold">${p} posts${hot ? ' · 🔥' : ''}</div></div></div>`).join('')}</div>
  <div class="px-1 mt-4 mb-2">${cap('Suggested for you')}</div>
  <div class="flex gap-2.5">${[[4, 'Sofía'], [2, 'Mateo'], [3, 'Sky Watch'], [5, 'Analog']].map(([a, n]) => `<div class="w-[72px] rounded-2xl bg-white/[0.04] border border-white/10 py-2 flex flex-col items-center">${face(AV[a], 40)}<div class="text-[10px] font-bold mt-1 truncate w-full text-center">${n}</div><span class="mt-1 px-2 py-0.5 rounded-full bg-white text-black text-[9px] font-bold">Follow</span></div>`).join('')}</div>
</div>`)}`;
const bResults = `${topbar('photo', { sort: 'Top' })}${body(`<div class="flex gap-2.5 px-3 pt-2.5 pb-2.5 overflow-hidden">${[[0, 'Lucía'], [3, 'Sky Watch'], [2, 'Mateo'], [4, 'Sofía'], [5, 'Analog']].map(([a, n]) => `<div class="w-[54px] text-center flex-shrink-0">${face(AV[a], 50)}<div class="text-[9.5px] font-bold text-zinc-300 truncate mt-1">${n}</div></div>`).join('')}</div>
  <div class="mx-3 mb-2 h-[42px] rounded-xl bg-white/[0.04] border border-white/10 flex items-center gap-2.5 px-2"><span class="w-7 h-7 rounded-lg" style="background:${PH[2]}"></span><div class="flex-1"><div class="text-[11.5px] font-bold leading-tight">Photography <span class="text-zinc-500 font-normal">feed</span></div><div class="text-[9.5px] text-zinc-500">by @bob.bsky.social · 12K likes</div></div><span class="text-[10px] font-bold text-blue-400">+1 more</span></div>
  <div class="grid grid-cols-3 gap-1 px-1">${tile(4, { likes: '1.2K' })}${tile(6, { likes: 860, video: true })}${tile(0, { likes: 412 })}${tile(3, { likes: 95 })}${tile(1, { likes: 77, txt: 'Any tips for street photography at night?' })}${tile(7, { likes: 303, video: true })}${tile(8, { likes: 51 })}${tile(5, { likes: 640 })}${tile(2, { likes: 210 })}</div>
  <div class="absolute bottom-3 left-1/2 -translate-x-1/2 h-[38px] rounded-full bg-black/60 backdrop-blur border border-white/15 flex items-center p-1 gap-0.5 shadow-2xl">${['All', 'Photos', 'Videos', 'Text', 'People', 'Feeds'].map((t, i) => `<span class="h-full px-2.5 rounded-full flex items-center text-[10.5px] font-bold ${i ? 'text-white/60' : 'bg-white text-black'}">${t}</span>`).join('')}</div>`)}`;

// ── C · Live suggestions while typing, results in plain sections ──
const cTyping = `${topbar('phot')}${body(`<div class="px-3 pt-2">
  ${box([row(`<span class="text-zinc-400">${I('Search', 15)}</span><span class="flex-1 text-[12.5px] text-zinc-200">Search for “<b>phot</b>”</span><span class="text-zinc-600">${I('ArrowUpLeft', 14)}</span>`),
    row(`<span class="text-zinc-400">${I('Hash', 15)}</span><span class="flex-1 text-[12.5px] text-zinc-200"><b>#phot</b>ography</span><span class="text-[10px] text-zinc-500">Tag</span>`),
    row(`<span class="text-zinc-400">${I('Hash', 15)}</span><span class="flex-1 text-[12.5px] text-zinc-200"><b>#phot</b>ooftheday</span><span class="text-[10px] text-zinc-500">Tag</span>`, true)])}
  <div class="px-1 pt-3 pb-1.5">${cap('People')}</div>
  ${box([[0, 'Lucía Photo', 'lucia.bsky.social', 'You follow'], [3, 'Photon Sky', 'photonsky.net', ''], [5, 'Photo Club BA', 'photoclub.ar', 'Follows you']].map(([a, n, h, rel], i, arr) => row(`${face(AV[a], 30)}<div class="flex-1 min-w-0"><div class="text-[12.5px] font-bold leading-tight">${n.replace('Phot', '<span class="text-blue-300">Phot</span>')}</div><div class="text-[10px] text-zinc-500">@${h}</div></div>${rel ? `<span class="text-[9px] font-bold text-zinc-400 bg-white/5 rounded px-1.5 py-0.5">${rel}</span>` : ''}`, i === arr.length - 1)))}
  <div class="px-1 pt-3 pb-1.5">${cap('Feeds')}</div>
  ${box([row(`<span class="w-[30px] h-[30px] rounded-lg" style="background:${PH[2]}"></span><div class="flex-1"><div class="text-[12.5px] font-bold leading-tight"><span class="text-blue-300">Phot</span>ography</div><div class="text-[10px] text-zinc-500">by @bob.bsky.social · 12K likes</div></div><span class="text-zinc-500">${I('Bookmark', 14)}</span>`, true)])}
  <div class="mt-3 text-center text-[10px] text-zinc-600">The keyboard would be open here</div>
</div>`)}`;
const sec = (title, n) => `<div class="flex items-center justify-between px-4 pt-3 pb-1.5"><div class="flex items-baseline gap-2"><span class="text-[13px] font-black">${title}</span><span class="text-[10px] text-zinc-500 font-bold">${n}</span></div><span class="text-[10.5px] font-bold text-blue-400 flex items-center">See all${I('ChevronRight', 12)}</span></div>`;
const cResults = `${topbar('photography')}${body(`<div class="flex gap-1.5 px-3 py-2 border-b border-white/5">${['All', 'Posts', 'People', 'Feeds'].map((c, i) => `<span class="px-3 h-7 flex items-center rounded-full text-[11px] font-bold ${i ? 'bg-white/[0.06] text-zinc-400 border border-white/10' : 'bg-white text-black'}">${c}</span>`).join('')}<span class="ml-auto px-2.5 h-7 flex items-center gap-1 rounded-full text-[10.5px] font-bold bg-white/[0.06] text-zinc-300 border border-white/10">${I('ArrowDownUp', 11)}Top</span></div>
  ${sec('People', '')}<div class="px-3">${box([person(0, 'Lucía Photo', 'lucia.bsky.social', 'Follows you'), person(3, 'Sky Watch', 'skywatch.bsky.social', '', true)])}</div>
  ${sec('Feeds', '')}<div class="px-3">${box([row(`<span class="w-8 h-8 rounded-lg" style="background:${PH[2]}"></span><div class="flex-1"><div class="text-[12.5px] font-bold leading-tight">Photography</div><div class="text-[10px] text-zinc-500">by @bob.bsky.social · 12K likes</div></div><span class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">${I('Plus', 15)}</span>`, true)])}</div>
  ${sec('Posts', '')}${postRow(0, 'Lucía', 'lucia.bsky.social', '2h', 'Morning fog over the harbour. #photography', 4, '1.2K', 48)}${postRow(3, 'Sky Watch', 'skywatch.bsky.social', '5h', 'Tonight’s aurora from the lake.', 6, 860, 31)}`)}`;

const note = (t) => `<div class="text-[12px] text-zinc-400 leading-relaxed max-w-[1450px]">${t}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1520px]"><div class="text-[26px] font-black">Search page · round 1</div>
${note('The page the 🔍 in Explore opens. Everything shown would come from Bluesky (people, posts, feeds, trends with their real post counts, suggested people) or from your own phone (your recent searches). Bluesky doesn’t say how many results there are in total, so no totals are shown. Names and photos here are examples.')}
<div class="mt-6 text-[19px] font-black mb-2">Today</div>
<div class="flex gap-[26px]">${phone(todayEmpty, 'Today · before typing', 'A made-up “Recent” and a word cloud.')}${phone(todayResults, 'Today · results', 'Four boxes, technical names, raw dates.')}</div>
<div class="mt-10 text-[19px] font-black mb-1">A · Tidy list</div>
${note('Close to Bluesky’s own search, in SkyReels’ glass. Before typing: your real recent searches (each with ×), Bluesky’s trends numbered with their post count, people to follow. Results in tabs <b class="text-zinc-200">Top · Latest · People · Feeds</b>: a row of people on top, then posts as a list with short times (“2h”) and their photo on the right.')}
<div class="flex gap-[26px] mt-3">${phone(aEmpty, 'A · before typing')}${phone(aResults, 'A · results (Top)')}</div>
<div class="mt-10 text-[19px] font-black mb-1">B · Visual, like Explore</div>
${note('The app is about photos and videos, so results are a grid like Explore’s (a tap opens the post full screen, swiping between results). People as round photos on top, the best feed in one line. A glass pill at the bottom chooses <b class="text-zinc-200">All · Photos · Videos · Text · People · Feeds</b> (like Explore’s topic bar); Top / Latest is the small button inside the search field. Before typing: recent searches as chips, trends as tiles with a photo from a post about them.')}
<div class="flex gap-[26px] mt-3">${phone(bEmpty, 'B · before typing')}${phone(bResults, 'B · results (All, Top)')}</div>
<div class="mt-10 text-[19px] font-black mb-1">C · Live suggestions</div>
${note('While you type, suggestions appear at once (people, tags, feeds whose names match, with what you typed in blue, and “You follow” / “Follows you”); a tap goes straight there. Enter shows the results in plain sections (People, Feeds, Posts with how many there are and “See all”), filters as chips and Top / Latest. Before typing it could look like A or B.')}
<div class="flex gap-[26px] mt-3">${phone(cTyping, 'C · while typing “phot”')}${phone(cResults, 'C · results')}</div>
${note('<br>They can be mixed: e.g. C’s live suggestions + B’s results + A’s “before typing”.')}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1580, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-1.png'), fullPage: true });
  await browser.close();
})();
