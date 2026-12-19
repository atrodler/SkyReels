// Final design: Home feed and a post (docs/specs/feed.md). Run: node docs/design/feed/final.cjs
const K = require('../kit.cjs');
const { I, P, av, scene, topBar, homePill, dock, page, actions, postInfo, shade, sheet, phone, col, render } = K;

const home = (inner, opts) => phone(page(inner) + dock(0, opts));
const header = topBar(homePill('Photos'));

const photo = home(`${scene('sunset')}${shade}${header}${actions({ likes: '1,204', comments: '48', reposts: '31' })}
  ${postInfo(P.nora, 'Última luz sobre la sierra. Subimos a las 6 y valió la pena cada paso 🌄', { time: '2h', social: 'Liked by Lucía, Mateo and 3 others you follow' })}`);

const video = home(`${scene('city')}${shade}${header}${actions({ likes: '3,870', comments: '112', reposts: '64', bottom: 34 })}
  ${postInfo(P.kai, 'Night walk through the old town, 4K. Sound on 🔊', { time: '5h', social: 'You follow · 18.2K followers', bottom: 34 })}
  <div class="absolute inset-x-0 bottom-[8px] h-[3px] bg-white/20 z-30"><div class="h-full w-[38%] bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]"></div></div>
  <div class="absolute left-1/2 -translate-x-1/2 bottom-[50px] z-30 hidden"></div>`);

const scrub = home(`${scene('city')}<div class="absolute inset-0 bg-black/20"></div>
  <div class="absolute inset-x-0 bottom-[8px] h-[6px] bg-white/25 z-30"><div class="h-full w-[62%] bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)] relative"><span class="absolute -right-2 -top-[5px] w-4 h-4 rounded-full bg-white"></span></div></div>
  <div class="absolute left-1/2 -translate-x-1/2 bottom-[50px] z-30 bg-black/90 backdrop-blur-xl px-5 py-2.5 rounded-full border border-white/10 shadow-[0_12px_48px_rgba(0,0,0,0.9)] flex items-center gap-2 min-w-[120px] justify-center">
    <span class="text-[16px] font-bold mono tabular-nums tracking-tighter">0:26</span><span class="text-white/20 text-[16px] mono">/</span><span class="text-[16px] font-bold text-white/40 mono tabular-nums tracking-tighter">0:42</span></div>`);

const gallery = home(`${scene('ocean')}${shade}${header}
  <div class="absolute top-[64px] left-1/2 -translate-x-1/2 z-30 h-[22px] px-1.5 rounded-full bg-black/40 backdrop-blur-xl border border-white/10 flex items-center gap-1.5">
    <span class="h-[14px] min-w-[14px] px-1 rounded-full bg-white text-black text-[9px] font-black flex items-center justify-center">1</span><span class="w-1 h-1 rounded-full bg-white/50"></span><span class="w-1 h-1 rounded-full bg-white/50"></span></div>
  ${actions({ likes: '642', comments: '19', reposts: '8' })}${postInfo(P.sofi, 'Tres días en la costa. Desliza → para ver las otras dos.', { time: '1d', social: 'Followed by Ana, Tomás and 12 others you follow' })}`);

const thread = home(`${scene('forest')}${shade}${header}
  <div class="absolute top-[64px] left-1/2 -translate-x-1/2 z-30 h-[22px] px-1.5 rounded-full bg-black/40 backdrop-blur-xl border border-white/10 flex items-center gap-1.5">
    <span class="w-1 h-1 rounded-full bg-white/50"></span><span class="h-[14px] min-w-[14px] px-1 rounded-full bg-blue-500 text-white text-[9px] font-black flex items-center justify-center">2</span><span class="w-1 h-1 rounded-full bg-white/50"></span><span class="w-1 h-1 rounded-full bg-white/50"></span></div>
  ${actions({ likes: '211', comments: '6', reposts: '4' })}${postInfo(P.tomas, '2/4 · El sendero sigue por el bosque hasta el refugio. Acá paramos a comer.', { time: '3h', social: '1,310 followers' })}`);

const quoteCard = `<div class="mt-1 flex items-center gap-1 text-[11px] font-bold text-white/80">${I('CornerDownRight', 12)}${av(P.lucia, 12)}Quoting @luciaf</div>
  <div class="mt-2 rounded-[14px] bg-white/10 backdrop-blur border border-white/10 px-3 py-2 flex items-center gap-2"><div class="flex-1 text-[12px] leading-[16px] text-white/85">Primera vez que veo una aurora con mis propios ojos. No hay foto que le haga justicia.</div>${I('ChevronRight', 14, 2, 'text-white/50')}</div>`;
const quote = home(`${scene('aurora')}${shade}${header}${actions({ likes: '980', comments: '33', reposts: '27' })}
  ${postInfo(P.mateo, 'Esto es exactamente lo que quiero ver este invierno.', { time: '4h', social: '2,468 followers', quote: quoteCard })}`);

const textPost = home(`<div class="absolute inset-0 bg-[#18191c]"></div>
  <div class="absolute inset-x-6 top-[120px] bottom-[220px] flex items-center"><div class="text-[34px] leading-[40px] font-semibold tracking-tight text-[#f4f5f7]">Hot take: the best camera is the one you actually carry with you.</div></div>
  <div class="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/70 to-transparent z-10"></div>${header}${actions({ likes: '402', comments: '87', reposts: '15' })}
  ${postInfo(P.ana, '', { time: '6h', social: '' })}`);

// The post's ⋯ menu.
const tile = (ic, t) => `<div class="flex-1 h-[60px] rounded-[16px] bg-white/[.05] border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold">${I(ic, 17)}${t}</div>`;
const mrow = (ic, t, red = false) => `<div class="flex items-center gap-3 px-4 h-[44px] text-[13px] font-semibold ${red ? 'text-red-400' : ''}">${I(ic, 17, 1.75)}<span class="flex-1">${t}</span>${I('ChevronRight', 15, 2, 'opacity-40')}</div>`;
const menu = home(`${scene('sunset')}${header}${sheet(`<div class="px-3 pt-4 pb-4 space-y-2.5">
  <div class="flex gap-2">${tile('Bookmark', 'Save')}${tile('Languages', 'Translate')}${tile('Clipboard', 'Copy text')}${tile('EyeOff', 'Hide')}</div>
  <div class="rounded-[16px] bg-white/[.04] border border-white/10 p-2.5 flex gap-3">
    <div class="flex-1"><div class="text-[10px] font-bold text-zinc-500 flex items-center gap-1 mb-1.5">${I('Timer', 11)}After 6 seconds</div><div class="h-[34px] rounded-full bg-black/40 border border-white/10 flex items-center justify-between px-1"><span class="h-[28px] px-3 rounded-full bg-white/10 text-blue-300 text-[12px] font-bold flex items-center gap-1.5">${I('Timer', 14)}Stay</span><span class="px-2 text-zinc-400">${I('ChevronsDown', 15)}</span></div></div>
    <div class="flex-1"><div class="text-[10px] font-bold text-zinc-500 flex items-center gap-1 mb-1.5">${I('Image', 11)}Picture</div><div class="flex gap-1.5"><div class="flex-1 h-[34px] rounded-full bg-black/40 border border-white/10 flex items-center px-1 gap-1"><span class="h-[28px] px-3 rounded-full bg-white/10 text-blue-300 text-[12px] font-bold flex items-center gap-1.5">${I('Smartphone', 14)}Fill</span><span class="px-2 text-zinc-400">${I('PanelsTopLeft', 15)}</span></div><span class="w-[34px] h-[34px] rounded-full bg-black/40 border border-white/10 flex items-center justify-center">${I('Maximize', 15)}</span></div></div></div>
  <div class="rounded-[16px] bg-white/[.04] border border-white/10 flex divide-x divide-white/10 text-[12px] font-semibold"><span class="flex-1 h-[40px] flex items-center justify-center gap-2">${I('SmilePlus', 15)}Show more like this</span><span class="flex-1 h-[40px] flex items-center justify-center gap-2">${I('Frown', 15)}Show less like this</span></div>
  <div class="rounded-[16px] bg-white/[.04] border border-white/10 divide-y divide-white/[.06]">${mrow('BellOff', 'Mute this thread')}${mrow('Funnel', 'Mute words & tags')}${mrow('VolumeX', 'Mute <span class="text-blue-400">@nora.walks.social</span>')}</div>
  <div class="rounded-[16px] bg-red-500/[.06] border border-red-500/20 divide-y divide-red-500/10">${mrow('UserX', 'Block @nora.walks.social', true)}${mrow('TriangleAlert', 'Report post', true)}</div></div>`)}`);

const repost = home(`${scene('sunset')}<div class="absolute inset-0 bg-black/55 backdrop-blur-[2px] z-30"></div>${header}
  <div class="absolute left-1/2 top-[300px] -translate-x-1/2 w-[280px] rounded-[26px] bg-[#111113]/95 border border-white/10 p-5 z-40 shadow-2xl">
    <div class="flex items-center gap-3"><span class="w-12 h-12 rounded-full bg-green-500/15 border border-green-400/20 text-green-400 flex items-center justify-center">${I('Repeat', 22)}</span><div><div class="text-[17px] font-bold">Repost or Quote</div><div class="text-[12px] text-zinc-400">Share this with your followers</div></div></div>
    <div class="mt-4 h-[42px] rounded-[12px] bg-green-500 text-white text-[13px] font-bold flex items-center justify-center gap-2">${I('Repeat', 16)}Repost</div>
    <div class="mt-2 h-[42px] rounded-[12px] bg-blue-600 text-white text-[13px] font-bold flex items-center justify-center gap-2">${I('Quote', 16, 2, '', { fill: 'currentColor' })}Quote Post</div>
    <div class="mt-2 h-[42px] rounded-[12px] bg-white/[.05] text-[13px] font-bold flex items-center justify-center">Cancel</div></div>`);

// The feed pill's list (tap the chosen feed again): "Pinned Feeds", each with its icon and ⓘ, "Manage Feeds".
const feedRow = (ic, t, on = false) => `<div class="flex items-center gap-3.5 px-5 py-2 border-l-[3px] ${on ? 'bg-blue-500/10 border-blue-500' : 'border-transparent'}"><span class="${on ? 'text-blue-400' : 'text-zinc-500'}">${I(ic, 17, on ? 3 : 2)}</span><span class="flex-1 text-[13px] font-bold ${on ? 'text-blue-400' : 'text-zinc-300'}">${t}</span><span class="p-1 ${on ? 'text-blue-700' : 'text-zinc-700'}">${I('Info', 15)}</span></div>`;
const pillList = home(`${scene('sunset')}${header}
  <div class="absolute left-1/2 -translate-x-1/2 top-[54px] min-w-[240px] rounded-xl bg-black/95 backdrop-blur-3xl border border-white/20 shadow-[0_20px_60px_rgba(0,0,0,1)] overflow-hidden z-[60]">
    <div class="px-4 py-1.5 bg-black text-[8px] font-black text-zinc-400 uppercase tracking-[0.2em] text-center border-b border-white/5">Pinned Feeds</div>
    <div class="py-0.5">${feedRow('Sparkles', 'For You')}${feedRow('Camera', 'Photos', true)}${feedRow('Hash', 'Discover')}${feedRow('Film', 'Video')}${feedRow('Leaf', 'Nature')}</div>
    <div class="flex items-center justify-center gap-2 py-2.5 bg-black border-t border-white/5">${I('Settings', 13, 2, 'text-zinc-500')}<span class="text-[9px] font-black uppercase tracking-[0.2em] text-zinc-400">Manage Feeds</span></div></div>`);
const sortList = home(`${scene('forest')}${topBar(homePill('Photos', true))}
  <div class="absolute left-[64px] top-[54px] min-w-[140px] rounded-2xl bg-[#1a1a1a]/95 backdrop-blur-xl border border-white/10 shadow-2xl p-1.5 z-[60]">
    <div class="flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-bold bg-white/10">Time${I('Check', 14, 2, 'text-blue-500')}</div>
    <div class="px-3 py-2.5 rounded-xl text-[13px] font-bold text-gray-400">Relevance</div></div>
  ${shade}${actions({ likes: '88', comments: '4', reposts: '2' })}${postInfo(P.lucia, 'Domingo de feria en el barrio 🌿', { time: '12m', social: 'You follow · 640 followers' })}`);

render(__dirname, {
  posts: ['Home: a post', 'One post fills the screen: header (menu · Following | feed · bolt · bell), the buttons column, author, text and the social pill, the dock. Photos pan slowly; videos have the time bar at the bottom.', [
    col('Photo', 'Social pill P1: people you follow who liked it.', photo),
    col('Video', 'Thin white time bar at the bottom; tap = pause.', video),
    col('Dragging the time bar', 'The bar grows and the time shows above it.', scrub),
    col('Several photos', 'White pill under the header: the photo on screen.', gallery),
  ]],
  'posts-2': ['Home: threads, quotes and text posts', 'A thread by one author moves sideways like a carousel (blue pill = the post). A quote shows under the author; a text-only post gets the big text card.', [
    col('Thread', 'Blue number = this post of the thread.', thread),
    col('Quote', '"Quoting @x" under the handle and the quoted words in a card.', quote),
    col('Text-only post (Sans, Graphite)', 'Style, font, size and background in Settings → Text Posts.', textPost),
  ]],
  menus: ['Home: the post menu, repost and the feed list', 'The ⋯ above the buttons opens the post menu; the repost button asks first; the header pill lists your pinned feeds and the order of Following.', [
    col('Post ⋯ menu', 'Quick tiles, "After 6 seconds" and Picture, feedback, mute, block and report.', menu),
    col('Repost', 'Repost or Quote Post, or Cancel.', repost),
    col('Pinned feeds', 'Tap the chosen feed: your pinned feeds, ⓘ for details, Manage Feeds.', pillList),
    col('Following: order', 'Tap Following again: Time (newest first) or Relevance.', sortList),
  ]],
});
