// Final design: Explore, Feeds, Trends and Search (docs/specs/explore-feeds.md). Run: node docs/design/explore-feeds/final.cjs
const K = require('../kit.cjs');
const { I, P, av, scene, topBar, explorePill, glassBtn, dock, page, phone, col, render } = K;

const ex = (inner, active) => phone(page(inner) + dock(1));
const head = (active) => `<div class="absolute inset-x-0 top-0 h-[60px] bg-[#0a0a0a]/60 backdrop-blur-xl z-20"></div>${topBar(explorePill(active))}`;

// Explore: a mosaic of photos and videos from community feeds; the topic bar above the dock.
const tile = (sc, x, y, w, h, feed, likes, extra = '') => `<div class="absolute rounded-[14px] overflow-hidden" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${scene(sc, w, h)}
  <div class="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent"></div>
  <span class="absolute top-1.5 left-1.5 h-[18px] max-w-[85%] px-1.5 rounded-full bg-black/50 backdrop-blur text-[8.5px] font-bold flex items-center gap-1 truncate">${I('Rss', 8)}${feed}</span>${extra}
  <span class="absolute bottom-1.5 left-1.5 text-[9.5px] font-bold flex items-center gap-1">${I('Heart', 10)}${likes}</span></div>`;
const multi = (n) => `<span class="absolute top-1.5 right-1.5 h-[18px] px-1.5 rounded-full bg-black/50 text-[9px] font-bold flex items-center gap-1">${I('Copy', 9)}${n}</span>`;
const vid = '<span class="absolute top-1.5 right-1.5 w-[18px] h-[18px] rounded-full bg-black/50 flex items-center justify-center">' + I('Play', 9, 2, '', { fill: '#fff' }) + '</span>';
const topics = [['Shuffle', 'Mix'], ['PawPrint'], ['Palette'], ['Utensils'], ['Leaf'], ['Camera'], ['FlaskConical'], ['Plane']];
const topicBar = `<div class="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,.5)] flex items-center p-1 gap-0.5">
  ${topics.map(([ic, n], i) => i === 0 ? `<span class="h-[34px] px-3 rounded-full bg-white text-black text-[13px] font-bold flex items-center gap-1.5">${I(ic, 15, 2.25)}${n}</span>` : `<span class="w-[34px] h-[34px] flex items-center justify-center text-zinc-300">${I(ic, 16)}</span>`).join('')}
  <span class="w-px h-5 bg-white/15 mx-0.5"></span><span class="w-[34px] h-[34px] flex items-center justify-center text-zinc-300">${I('SlidersHorizontal', 16)}</span></div>`;
const explore = ex(`<div class="absolute inset-0" style="background:radial-gradient(ellipse at 50% 0%,rgba(244,114,182,.25),transparent 60%),#000"></div>
  ${tile('sunset', 6, 56, 250, 262, 'Nature Photography', '1.2K')}${tile('ocean', 262, 56, 122, 128, 'Seascapes', '340')}${tile('forest', 262, 190, 122, 128, 'Trees & Forests', '88', multi(3))}
  ${tile('city', 6, 324, 122, 128, 'Night Cities', '2.4K', vid)}${tile('desert', 134, 324, 250, 262, 'Desert Light', '612')}${tile('snow', 6, 458, 122, 128, 'Alpine', '95')}
  ${tile('aurora', 6, 592, 250, 150, 'Sky & Space', '3.1K')}${tile('coffee', 262, 592, 122, 150, 'Food Photos', '41')}
  ${topicBar}${topBar(explorePill('Explore'))}`);

// Feeds tab: Featured / Popular, each feed with ⓘ and the save square; the topic island above the dock.
const sec = (c, t, n) => `<div class="flex items-center gap-3 px-3 h-[52px] border-b border-white/5"><span class="w-1 h-4 rounded-full ${c}"></span><span class="text-[12px] font-black tracking-[.2em]">${t}</span><span class="text-[10px] font-bold mono px-1.5 py-0.5 rounded bg-white/10 text-zinc-300">${n}</span><span class="ml-auto w-8 h-8 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-zinc-400">${I('ChevronUp', 15)}</span></div>`;
const feed = (g, n, d, by, subs, saved) => `<div class="mx-3 mt-2 rounded-[14px] bg-white/[.04] border border-white/10 px-3 py-3 flex items-center gap-3">
  <span class="w-11 h-11 rounded-xl flex-shrink-0" style="background:linear-gradient(135deg,${g})"></span>
  <div class="flex-1 min-w-0"><div class="text-[14px] font-bold">${n}</div><div class="text-[11px] text-zinc-400 truncate">${d}</div><div class="text-[9.5px] mt-0.5"><span class="text-blue-400 font-bold">@${by.toUpperCase()}</span><span class="text-zinc-500"> · ${subs} SUBS</span></div></div>
  <span class="text-zinc-500">${I('Info', 16)}</span><span class="w-9 h-9 rounded-[10px] flex items-center justify-center ${saved ? 'bg-blue-600 text-white' : 'bg-white/5 border border-white/10 text-zinc-400'}">${I(saved ? 'Bookmark' : 'Plus', 17, 2, '', saved ? { fill: '#fff' } : {})}</span></div>`;
const feeds = ex(`<div class="absolute inset-0 overflow-hidden pt-[60px]">${sec('bg-cyan-400', 'FEATURED', 3)}
  ${feed('#f59e0b,#b45309', 'Photos', 'Only photos from people you follow and their friends.', 'nora.walks.social', '12.4K', true)}
  ${feed('#4ade80,#15803d', 'Nature', 'Landscapes, plants and wildlife from all over Bluesky.', 'kai.photo', '8,210', false)}
  ${feed('#a78bfa,#6d28d9', 'Night Cities', 'Long exposures and city lights.', 'mateoruiz.bsky.social', '3,034', false)}
  <div class="mt-3">${sec('bg-fuchsia-400', 'POPULAR', 24)}</div>
  ${feed('#22d3ee,#1d4ed8', 'Discover', 'Trending content from your personal network.', 'bsky.app', '410K', true)}
  ${feed('#f472b6,#be185d', 'Art & Illustration', 'Drawings, paintings and comics.', 'ana.ilustra.art', '52K', false)}</div>
  <div class="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 h-[40px] px-1.5 pr-3.5 rounded-full bg-black/60 backdrop-blur-xl border border-white/10 flex items-center gap-2 text-[13px] font-bold"><span class="w-7 h-7 rounded-full bg-white text-black flex items-center justify-center">${I('Sparkles', 14)}</span>All</div>
  ${head('Feeds')}`);

// Trends: real numbers only (network card, three signals, trending topics).
const bars = Array.from({ length: 24 }, (_, i) => 30 + Math.round(18 * Math.sin(i / 3.2) + (i % 5) * 4));
const sig = (t, ic, c, v, foot) => `<div class="flex-1 rounded-[14px] bg-white/[.03] border border-white/10 p-2.5"><div class="flex justify-between text-[9px] font-black tracking-[.14em] text-zinc-400">${t}<span class="${c}">${I(ic, 13)}</span></div><div class="mono text-[17px] font-bold mt-1.5">${v}</div><div class="text-[8px] font-black tracking-[.12em] mt-1 ${c}">${foot}</div></div>`;
const trend = (n, t, st, stc, posts, cat, ppl) => `<div class="flex items-center gap-3 px-4 py-3 border-b border-white/5"><span class="mono text-[12px] text-zinc-600 w-4">${n}</span><div class="flex-1 min-w-0"><div class="flex items-center gap-2"><span class="text-[14px] font-bold truncate">${t}</span><span class="h-[17px] px-1.5 rounded-full text-[9px] font-black flex items-center ${stc}">${st}</span></div><div class="text-[10.5px] text-zinc-500 mt-0.5">${posts} posts · ${cat}</div></div><div class="flex -space-x-2">${ppl.map((p) => av(p, 22, 'ring-2 ring-black')).join('')}</div></div>`;
const trends = ex(`<div class="absolute inset-0 pt-[60px] overflow-hidden bg-[#0b0b0c]">
  <div class="mx-1 rounded-[18px] border border-white/10 bg-[#0d0f14] p-4"><div class="flex justify-between items-center"><span class="text-[10px] font-black tracking-[.18em] text-zinc-400 flex items-center gap-2"><span class="w-2 h-2 rounded-full bg-orange-400 shadow-[0_0_8px_#fb923c]"></span>NETWORK ACTIVITY · 24H</span><span class="h-6 px-2 rounded-md border border-white/10 text-[10px] font-black text-blue-300 flex items-center gap-1">${I('Activity', 12)}LIVE</span></div>
    <div class="mono text-[38px] font-bold mt-2 leading-none">1,284</div><div class="text-[10px] font-black tracking-[.14em] text-zinc-500 mt-1.5">ACTIONS / SECOND, NOW <span class="text-emerald-400">↑ 6% VS 24H AVG</span></div>
    <div class="mt-4 h-[90px] flex items-end gap-[3px]">${bars.map((b, i) => `<span class="flex-1 rounded-t-sm ${i === 23 ? 'bg-orange-400' : 'bg-blue-500/50'}" style="height:${b + 30}%"></span>`).join('')}</div></div>
  <div class="flex gap-1.5 mx-1 mt-1.5">${sig('LATENCY', 'Zap', 'text-emerald-400', '23ms', 'YOUR SERVER')}${sig('SERVERS', 'Server', 'text-blue-400', '2,412', 'ACTIVE PDS')}${sig('ACCOUNTS', 'Users', 'text-violet-400', '38.1M', 'ON THE RELAY')}</div>
  <div class="mt-3 px-4 h-[44px] flex items-center gap-2 border-b border-white/5"><span class="text-[11px] font-black tracking-[.2em]">TRENDING TOPICS</span><span class="h-[17px] px-1.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[8px] font-black flex items-center gap-1"><span class="w-1 h-1 rounded-full bg-blue-400"></span>LIVE</span></div>
  ${trend(1, 'Aurora australis', 'Hot', 'bg-red-500/15 text-red-300', '12.8K', 'Science', [P.kai, P.nora, P.sofi])}${trend(2, 'Champions final', 'Peaking', 'bg-orange-500/15 text-orange-300', '48.1K', 'Sports', [P.mateo, P.tomas])}
  ${trend(3, 'Book fair', 'Rising', 'bg-emerald-500/15 text-emerald-300', '3,402', 'Culture', [P.ana, P.lucia, P.cine])}${trend(4, 'Rain in the city', 'Cooling', 'bg-sky-500/15 text-sky-300', '1,920', 'News', [P.diego])}</div>
  ${head('Trends')}`);

// Search: empty box = the history; typed = suggestions; Enter = results with the filters above the dock.
const searchHead = (text, blue = false) => `<div class="absolute inset-x-0 top-0 h-[60px] bg-[#0a0a0a]/60 backdrop-blur-xl z-20"></div><div class="absolute top-2 inset-x-3 h-[44px] flex items-center gap-2 z-30">${glassBtn(I('Menu', 20))}
  <div class="flex-1 h-[42px] rounded-full bg-black/40 backdrop-blur-xl border border-white/15 flex items-center gap-2 px-3.5 text-[14px]">${I('Search', 16, 2, 'text-zinc-400')}<span class="${text ? (blue ? 'text-blue-400' : 'text-white') : 'text-zinc-500'} flex-1">${text || 'Search Bluesky'}</span>${I('X', 16, 2, 'text-zinc-400')}</div></div>`;
const hrow = (ic, main, sub = '', right = '') => `<div class="flex items-center gap-3 px-4 h-[50px]"><span class="text-zinc-500">${ic}</span><div class="flex-1 min-w-0">${main}${sub}</div>${right}<span class="text-zinc-600">${I('X', 15)}</span></div>`;
const hpill = (h) => `<span class="inline-flex h-[18px] px-1.5 rounded-full bg-blue-500/10 text-blue-400 text-[10.5px] font-semibold items-center">@${h}</span>`;
const history = ex(`<div class="absolute inset-0 pt-[60px] bg-black">
  <div class="flex justify-between items-center px-4 h-[40px]"><span class="text-[10px] font-black tracking-[.18em] text-zinc-500">RECENT SEARCHES</span><span class="text-[11px] font-bold text-blue-400">Clear all</span></div>
  ${hrow(av(P.kai, 30), `<div class="text-[14px] font-semibold">${P.kai.name}</div>`, hpill(P.kai.handle))}
  ${hrow(I('Hash', 18), '<span class="inline-flex h-[24px] px-2.5 rounded-full bg-blue-500/15 text-blue-300 text-[13px] font-bold items-center">#streetphotography</span>')}
  ${hrow(I('Clock', 18), '<span class="text-[14px]">aurora australis</span>')}${hrow(I('Clock', 18), '<span class="text-[14px]">long exposure tips</span>')}
  ${hrow(av(P.ana, 30), `<div class="text-[14px] font-semibold">${P.ana.name}</div>`, hpill(P.ana.handle))}${hrow(I('Clock', 18), '<span class="text-[14px]">mercado san telmo</span>')}</div>
  ${searchHead('')}`);
const authorPill = (p) => `<span class="inline-flex items-center gap-1 h-[18px] pl-0.5 pr-1.5 rounded-full bg-white/[.06] text-[10.5px]">${av(p, 15)}<b>${p.name}</b><span class="text-blue-400">@${p.handle}</span></span>`;
const person = (p, extra) => `<div class="mx-3 mt-2 rounded-[14px] bg-white/[.04] border border-white/10 h-[60px] px-2.5 flex items-center gap-2.5">${av(p, 44)}<div class="flex-1 min-w-0"><div class="text-[12px] font-bold">${p.name}</div><div class="flex items-center gap-1 mt-0.5">${hpill(p.handle)}${extra}</div><div class="text-[9.5px] text-zinc-500 mt-0.5">412 posts · 18.2K followers · 380 following</div></div><span class="h-[28px] px-3 rounded-full bg-white text-black text-[11px] font-bold flex items-center">Follow</span></div>`;
const postCard = (p, sc, t, kind = '') => `<div class="mx-3 mt-2 rounded-[14px] bg-white/[.04] border border-white/10 h-[60px] px-2.5 flex items-center gap-2.5"><div class="relative w-11 h-11 rounded-lg overflow-hidden flex-shrink-0">${scene(sc, 44, 44)}${kind}</div><div class="flex-1 min-w-0"><div class="flex justify-between items-center">${authorPill(p)}<span class="text-[9.5px] text-zinc-500">Dec 12 · 1w</span></div><div class="text-[11px] text-zinc-300 leading-[14px] mt-1 line-clamp-2">${t}</div></div></div>`;
const filters = `<div class="absolute inset-x-0 bottom-0 h-[96px] bg-gradient-to-t from-black to-transparent z-20"></div>
  <div class="absolute bottom-3 inset-x-0 z-30 flex justify-center gap-1.5"><div class="h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center p-1 gap-0.5 shadow-[0_8px_30px_rgba(0,0,0,.5)]">
  <span class="h-[34px] px-3 rounded-full bg-white text-black text-[13px] font-bold flex items-center gap-1.5">${I('Layers', 15, 2.25)}All</span>${['Users', 'GalleryVerticalEnd', 'Rss'].map((ic) => `<span class="w-[34px] h-[34px] flex items-center justify-center text-zinc-300">${I(ic, 16)}</span>`).join('')}</div>
  <div class="h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center p-1 text-[12px] font-bold"><span class="h-[34px] px-3 rounded-full bg-white/15 flex items-center">Top</span><span class="h-[34px] px-3 flex items-center text-zinc-400">Latest</span></div></div>`;
const results = ex(`<div class="absolute inset-0 pt-[56px] bg-black">${person(P.kai, '<span class="h-[16px] px-1.5 rounded-full bg-blue-500/20 text-blue-300 text-[9px] font-bold flex items-center">Follows you</span>')}
  ${postCard(P.kai, 'aurora', 'Primera noche de aurora en la Patagonia. 30 segundos de exposición, ISO 3200.', `<span class="absolute bottom-0.5 left-0.5 h-[14px] px-1 rounded bg-black/60 text-[8px] font-bold flex items-center">1/3</span>`)}
  ${postCard(P.nora, 'snow', 'Volvimos al mirador: la aurora duró casi una hora.')}${postCard(P.sofi, 'city', 'Timelapse de la aurora desde la ciudad, se ve hasta con las luces.', `<span class="absolute inset-0 flex items-center justify-center">${I('Play', 14, 2, '', { fill: '#fff' })}</span>`)}
  <div class="mx-3 mt-2 rounded-[14px] bg-white/[.04] border border-white/10 h-[60px] px-2.5 flex items-center gap-2.5"><span class="w-11 h-11 rounded-xl" style="background:linear-gradient(135deg,#4ade80,#7c3aed)"></span><div class="flex-1 min-w-0"><div class="text-[12px] font-bold">Sky & Space</div><div class="text-[10.5px] text-zinc-400 truncate">Auroras, eclipses and the night sky.</div><div class="text-[9.5px] text-zinc-500">by <span class="text-blue-400">@kai.photo</span> · 2,140 likes</div></div><span class="text-zinc-500">${I('Info', 16)}</span><span class="w-9 h-9 rounded-[10px] bg-white/5 border border-white/10 flex items-center justify-center text-zinc-400">${I('Plus', 17)}</span></div>
  ${postCard(P.mateo, 'ocean', 'Nadie me avisó que hoy había aurora 😭')}</div>${filters}
  ${searchHead('aurora')}`);

render(__dirname, {
  explore: ['Explore page', 'One page with Explore · Feeds · Trends · People and the search (magnifier) in its header. Explore is a mosaic of photos and videos from community feeds, chosen by topic in the bar above the dock.', [
    col('Explore (Mix)', 'Tiles: the feed it comes from, likes, ▶ or the photo count. The topic bar: Mix, topics, topics list.', explore),
    col('Feeds', 'Featured and Popular (fold each one); ⓘ details, the blue square = saved. The island chooses a topic.', feeds),
    col('Trends', 'Only real numbers: actions per second now + 24 h, latency, servers, accounts; trending topics.', trends),
  ]],
  search: ['Search', 'The magnifier turns the header into the search box. Empty box: your recent searches; Enter: one list of people, posts and feeds, filtered with the pill above the dock.', [
    col('Recent searches', 'People, #tags and words, newest first; × removes one, Clear all.', history),
    col('Results (All)', 'Person cards with Follow, post cards (author pill, day · ago), feed cards; All · People · Posts · Feeds, Top / Latest.', results),
  ]],
});
