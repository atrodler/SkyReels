// Desktop layout, round 1 (owner 2026-12-18: "cómo se vería la app adaptada para desktop… usar todo el espacio
// disponible de una pantalla grande"). Three options at 1440×900, in the app's look (black, glass, Inter, the
// username pill). Pictures are placeholder gradients.
// Run: node docs/history/design/desktop/round1.cjs → option-A.png, option-B.png, option-C.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 18, sw = 2, cls = '') => {
  if (!icons[n]) throw new Error('icon ' + n);
  return S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));
};

const G = [
  'radial-gradient(circle at 70% 30%,#5eead4,#0f766e 45%,#042f2e)',
  'radial-gradient(circle at 30% 70%,#fda4af,#9f1239 50%,#1c0610)',
  'linear-gradient(160deg,#fde68a,#d97706 45%,#451a03)',
  'radial-gradient(circle at 60% 40%,#a5b4fc,#3730a3 50%,#0b0b25)',
  'linear-gradient(200deg,#86efac,#15803d 50%,#052e16)',
  'radial-gradient(circle at 40% 30%,#f0abfc,#86198f 50%,#1a0420)',
  'linear-gradient(170deg,#7dd3fc,#0369a1 50%,#04192b)',
  'radial-gradient(circle at 50% 60%,#fdba74,#c2410c 50%,#2a0d02)',
  'linear-gradient(150deg,#e2e8f0,#64748b 50%,#0f172a)',
  'radial-gradient(circle at 30% 40%,#bef264,#4d7c0f 50%,#141f04)',
  'linear-gradient(190deg,#fca5a5,#b91c1c 50%,#250606)',
  'radial-gradient(circle at 70% 70%,#99f6e4,#0d9488 50%,#022c22)',
];
const av = (i, s = 36) => `<span class="inline-block rounded-full flex-shrink-0 border border-white/10" style="width:${s}px;height:${s}px;background:${G[i % G.length]}"></span>`;
const pill = (name, server = 'bsky.social') => `<span class="inline-flex items-center h-[24px] rounded-full bg-black/40 border border-white/10 backdrop-blur text-[11.5px] font-bold overflow-hidden"><span class="px-2 text-white">${name}</span><span class="px-2 h-full flex items-center bg-white/5 border-l border-white/10 text-emerald-400">${server}</span></span>`;
const glassBtn = (ic, n, sz = 44, isz = 20) => `<div class="flex flex-col items-center gap-1"><span class="rounded-full bg-white/[.06] border border-white/15 flex items-center justify-center" style="width:${sz}px;height:${sz}px">${I(ic, isz)}</span>${n !== undefined ? `<span class="text-[11px] font-bold">${n}</span>` : ''}</div>`;
const morePill = `<span class="w-[34px] h-[22px] rounded-full bg-white/[.06] border border-white/15 flex items-center justify-center">${I('Ellipsis', 18)}</span>`;

// ── Shared: the left sidebar (what is the side menu + dock on the phone) ────────────────────────────────────────
const navRow = (ic, t, on = false, badge = '') => `<div class="flex items-center gap-3.5 px-3.5 h-[44px] rounded-2xl text-[14.5px] ${on ? 'bg-white/[.08] font-bold text-white' : 'font-medium text-zinc-300'}">${I(ic, 21, on ? 2.25 : 1.75)}<span class="flex-1">${t}</span>${badge ? `<span class="min-w-[20px] h-5 px-1.5 rounded-full bg-blue-500 text-[10px] font-bold flex items-center justify-center">${badge}</span>` : ''}</div>`;
const cat = (t) => `<div class="flex items-center gap-2 px-3.5 mt-5 mb-1.5"><span class="text-[9.5px] font-black tracking-[.18em] text-zinc-500">${t}</span><span class="flex-1 h-px bg-white/5"></span></div>`;
const logo = `<div class="flex items-center gap-2.5 px-3.5 h-[52px]"><span class="w-8 h-8 rounded-[10px] bg-gradient-to-br from-sky-400 to-blue-700 flex items-center justify-center">${I('Play', 15, 2.5, 'fill-white')}</span><span class="text-[19px] font-black tracking-tight">SkyReels</span></div>`;
const accountCard = `<div class="mx-1 mt-auto h-[56px] flex items-center gap-2.5 p-[5px] pr-3 rounded-full bg-white/5 border border-white/10">${av(0, 44)}<div class="min-w-0 flex-1"><div class="text-[13.5px] font-bold truncate">Alejandro</div><div class="text-[11.5px] text-zinc-400 truncate">@alejandro.bsky.social</div></div></div>`;
const sidebar = (active = 'Home') => `<aside class="w-[264px] flex-shrink-0 h-full flex flex-col px-3 py-4 border-r border-white/[.07] bg-[#050505]">
  ${logo}
  <div class="mt-3 space-y-0.5">${navRow('House', 'Home', active === 'Home')}${navRow('Compass', 'Explore', active === 'Explore')}${navRow('Bell', 'Notifications', false, '3')}${navRow('MessageCircle', 'Messages', false, '1')}${navRow('User', 'Profile')}</div>
  ${cat('LIBRARY')}<div class="space-y-0.5">${navRow('Bookmark', 'Saved')}${navRow('Heart', 'Likes')}${navRow('Clock', 'History')}</div>
  <div class="mx-1 mt-5 h-12 rounded-full bg-white text-black flex items-center justify-center gap-2 text-[15px] font-bold">${I('Plus', 19, 2.5)} New post</div>
  <div class="flex-1"></div>
  ${navRow('Settings', 'Settings')}
  <div class="mt-2">${accountCard}</div>
</aside>`;
const feedPills = (on = 'Following') => `<div class="inline-flex flex-shrink-0 items-center gap-1 p-1 rounded-full bg-white/[.05] border border-white/10">${['Following', 'Discover', 'Popular with friends', 'Mock Photos'].map((f) => `<span class="px-3 h-8 rounded-full flex items-center whitespace-nowrap text-[13px] font-semibold ${f === on ? 'bg-white text-black' : 'text-zinc-300'}">${f}</span>`).join('')}<span class="w-8 h-8 rounded-full flex items-center justify-center text-zinc-400">${I('Plus', 16)}</span></div>`;
const search = (w = 320) => `<div class="h-10 rounded-full bg-white/[.05] border border-white/10 flex items-center gap-2.5 px-4 text-[13.5px] text-zinc-500" style="width:${w}px">${I('Search', 17)} Search posts, people, feeds</div>`;

const COMMENTS = [
  ['Marina', 'Where is this? The light is unreal 😍', '2h', 24],
  ['Tomás', 'Saving this for my next trip', '1h', 8],
  ['Photo Walks', 'Shot on film or digital?', '58m', 5, 'eurosky.social'],
  ['Lucía', 'This is the kind of post I joined Bluesky for', '40m', 12],
  ['Iván', 'The colours on the left side 👌', '22m', 3],
  ['Nico', 'Followed, more of these please', '9m', 1],
];
const comment = ([n, t, ago, likes, server], i) => `<div class="flex gap-3 py-3">${av(i + 3, 34)}<div class="min-w-0 flex-1"><div class="flex items-center gap-2">${pill(n, server)}<span class="text-[11px] text-zinc-500">${ago}</span></div><div class="text-[13.5px] text-zinc-200 mt-1.5 leading-snug">${t}</div><div class="flex gap-4 mt-1.5 text-[11.5px] text-zinc-500 font-semibold"><span>Reply</span></div></div><div class="flex flex-col items-center text-zinc-500 pt-1">${I('Heart', 15)}<span class="text-[10.5px] mt-0.5">${likes}</span></div></div>`;
const commentBox = `<div class="h-12 rounded-full bg-white/[.05] border border-white/10 flex items-center gap-3 px-2 text-[13.5px] text-zinc-500">${av(0, 34)}<span class="flex-1">Add a comment…</span><span class="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-zinc-300">${I('Image', 18)}</span></div>`;

const head = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com/3.4.16"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,sans-serif}</style></head>`;
const page = (body) => `${head}<body class="m-0 bg-black text-white"><div class="w-[1440px] h-[900px] flex overflow-hidden">${body}</div></body></html>`;

// ── A · "Feed + comments": the vertical post in the middle at full height, the actions beside it, the comments always
// open on the right. Up/down arrows (and the mouse wheel / keyboard) move between posts.
const A = page(`${sidebar('Home')}
<main class="flex-1 min-w-0 h-full flex flex-col">
  <div class="h-[68px] flex-shrink-0 flex items-center justify-between px-7">${feedPills('Following')}<div class="flex items-center gap-3">${search(260)}</div></div>
  <div class="flex-1 min-h-0 flex items-stretch justify-center gap-4 pb-5 px-6">
    <div class="relative h-full aspect-[9/16] rounded-[22px] overflow-hidden border border-white/10" style="background:${G[0]}">
      <div class="absolute top-4 inset-x-0 flex justify-center"><span class="px-2.5 h-6 rounded-full bg-black/40 backdrop-blur text-[11px] font-bold flex items-center gap-1.5">${I('Images', 13)} 1 / 4</span></div>
      <div class="absolute bottom-0 inset-x-0 h-1/3 bg-gradient-to-t from-black/80 via-black/30 to-transparent"></div>
      <div class="absolute bottom-5 left-5 right-5">
        <div class="flex items-center gap-2">${av(1, 40)}${pill('marina')}<span class="text-[12px] text-zinc-300">2h</span></div>
        <div class="text-[14px] mt-3 leading-snug">Golden hour over the old harbour. Four shots, no filters — swipe through 🌊</div>
        <div class="mt-3 inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full bg-black/40 border border-white/10 text-[11.5px] font-semibold">${I('Users', 13)} Liked by Tomás and 12 others you follow</div>
      </div>
    </div>
    <div class="flex flex-col justify-end items-center gap-4 pb-1">
      ${morePill}${glassBtn('Heart', '345')}${glassBtn('MessageCircle', '28')}${glassBtn('Repeat', '12')}${glassBtn('Share2', undefined)}
      <div class="h-6"></div>
      <div class="flex flex-col gap-2">${glassBtn('ChevronUp', undefined, 40, 20)}${glassBtn('ChevronDown', undefined, 40, 20)}</div>
    </div>
  </div>
</main>
<section class="w-[400px] flex-shrink-0 h-full border-l border-white/[.07] bg-[#070707] flex flex-col">
  <div class="h-[68px] flex items-center justify-between px-5 border-b border-white/[.06]"><div class="text-[16px] font-bold">Comments <span class="text-zinc-500 font-semibold ml-1">28</span></div><div class="flex items-center gap-1 p-1 rounded-full bg-white/[.05] text-[12px] font-semibold"><span class="px-3 h-7 rounded-full bg-white/10 flex items-center">Top</span><span class="px-3 h-7 flex items-center text-zinc-400">Newest</span></div></div>
  <div class="flex-1 min-h-0 overflow-hidden px-5 divide-y divide-white/[.05]">${COMMENTS.map(comment).join('')}</div>
  <div class="p-4 border-t border-white/[.06]">${commentBox}</div>
</section>`);

// ── B · "Grid": the home feed as a grid of tiles that fills the screen; a click opens the post (in option A or C's
// view). Notifications and trends on the right.
const tile = (i, tall) => `<div class="relative rounded-[18px] overflow-hidden border border-white/10 ${tall ? 'row-span-2' : ''}" style="background:${G[i % G.length]}">
  ${i % 3 === 1 ? `<span class="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/40 backdrop-blur flex items-center justify-center">${I('Play', 13, 2.5, 'fill-white')}</span>` : ''}
  ${i % 4 === 2 ? `<span class="absolute top-2.5 right-2.5 px-2 h-6 rounded-full bg-black/40 backdrop-blur text-[10.5px] font-bold flex items-center gap-1">${I('Images', 12)} 3</span>` : ''}
  <div class="absolute bottom-0 inset-x-0 h-1/2 bg-gradient-to-t from-black/75 to-transparent"></div>
  <div class="absolute bottom-2.5 left-2.5 right-2.5 flex items-center gap-2">${av(i + 2, 24)}<span class="text-[12px] font-bold truncate flex-1">${['marina', 'tomas', 'lucia', 'photowalks', 'ivan', 'nico', 'sol', 'kai'][i % 8]}</span><span class="flex items-center gap-1 text-[11px] font-bold">${I('Heart', 12)} ${[345, 1200, 87, 56, 2300, 410, 19, 760][i % 8]}</span></div></div>`;
const notif = (i, ic, color, t, ago) => `<div class="flex gap-3 py-2.5"><span class="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${color}">${I(ic, 16)}</span><div class="min-w-0 flex-1 text-[13px] leading-snug"><b>${t[0]}</b> <span class="text-zinc-400">${t[1]}</span><div class="text-[11px] text-zinc-500 mt-0.5">${ago}</div></div><span class="w-10 h-10 rounded-lg flex-shrink-0 border border-white/10" style="background:${G[i]}"></span></div>`;
const B = page(`${sidebar('Home')}
<main class="flex-1 min-w-0 h-full flex flex-col">
  <div class="h-[68px] flex-shrink-0 flex items-center justify-between px-7">${feedPills('Discover')}<div class="flex items-center gap-1 p-1 rounded-full bg-white/[.05] border border-white/10 text-zinc-400">${'<span class="w-8 h-8 rounded-full bg-white/10 text-white flex items-center justify-center">' + I('LayoutGrid', 16) + '</span>'}<span class="w-8 h-8 rounded-full flex items-center justify-center">${I('RectangleVertical', 16)}</span></div></div>
  <div class="flex-1 min-h-0 px-7 pb-6 grid grid-cols-4 grid-rows-3 gap-3">
    ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => tile(i, i === 0 || i === 5)).join('')}
  </div>
</main>
<section class="w-[340px] flex-shrink-0 h-full border-l border-white/[.07] bg-[#070707] flex flex-col px-5 py-4">
  ${search(300)}
  <div class="mt-6 flex items-center justify-between"><div class="text-[15px] font-bold">Notifications</div><span class="text-[12px] text-blue-400 font-semibold">See all</span></div>
  <div class="mt-1 divide-y divide-white/[.05]">
    ${notif(1, 'Heart', 'bg-red-500/15 text-red-400', ['Marina', 'and 4 others liked your post'], '5m')}
    ${notif(3, 'Repeat', 'bg-emerald-500/15 text-emerald-400', ['Tomás', 'reposted your photo'], '18m')}
    ${notif(6, 'UserPlus', 'bg-blue-500/15 text-blue-400', ['Photo Walks', 'followed you'], '1h')}
    ${notif(4, 'MessageCircle', 'bg-sky-500/15 text-sky-400', ['Lucía', 'replied: “This is so good”'], '2h')}
  </div>
  <div class="mt-6 text-[15px] font-bold">Trending</div>
  <div class="mt-2 space-y-1">${['Northern lights', 'Film photography', 'Street food', 'Climbing', 'Rainy Tokyo'].map((t, i) => `<div class="flex items-center gap-3 h-10"><span class="w-6 text-[12px] font-bold text-zinc-500">${i + 1}</span><span class="flex-1 text-[13.5px] font-semibold">${t}</span><span class="text-[11.5px] text-zinc-500">${[12, 8, 6, 4, 3][i]}k posts</span></div>`).join('')}</div>
</section>`);

// ── C · "Theatre": the post as big as the screen allows (a landscape photo fills the width), with a slim icon rail
// on the left and the post's details + comments in a panel on the right. Up/down moves between posts.
const rail = `<aside class="w-[76px] flex-shrink-0 h-full flex flex-col items-center py-4 gap-2 border-r border-white/[.07] bg-[#050505]">
  <span class="w-10 h-10 rounded-[12px] bg-gradient-to-br from-sky-400 to-blue-700 flex items-center justify-center mb-3">${I('Play', 17, 2.5, 'fill-white')}</span>
  ${[['House', 1], ['Compass'], ['Bell', 0, '3'], ['MessageCircle', 0, '1'], ['User'], ['Bookmark']].map(([ic, on, b]) => `<span class="relative w-12 h-12 rounded-2xl flex items-center justify-center ${on ? 'bg-white/[.08] text-white' : 'text-zinc-400'}">${I(ic, 22, on ? 2.25 : 1.75)}${b ? `<span class="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-blue-500 text-[9px] font-bold text-white flex items-center justify-center">${b}</span>` : ''}</span>`).join('')}
  <span class="w-12 h-12 mt-2 rounded-full bg-white text-black flex items-center justify-center">${I('Plus', 22, 2.5)}</span>
  <div class="flex-1"></div>
  <span class="w-12 h-12 rounded-2xl flex items-center justify-center text-zinc-400">${I('Settings', 21, 1.75)}</span>
  ${av(0, 40)}
</aside>`;
const C = page(`${rail}
<main class="flex-1 min-w-0 h-full relative" style="background:#000">
  <div class="absolute inset-0 opacity-50 blur-3xl scale-110" style="background:${G[3]}"></div>
  <div class="absolute top-5 left-6 right-6 flex items-center justify-between z-10">${feedPills('Following')}${search(280)}</div>
  <div class="absolute inset-x-10 top-[84px] bottom-[84px] flex items-center justify-center">
    <div class="relative w-full aspect-[3/2] max-h-full rounded-[22px] overflow-hidden border border-white/10 shadow-2xl" style="background:${G[3]}">
      <div class="absolute bottom-0 inset-x-0 h-1/3 bg-gradient-to-t from-black/70 to-transparent"></div>
    </div>
  </div>
  <div class="absolute right-6 top-1/2 -translate-y-1/2 flex flex-col gap-2 z-10">${glassBtn('ChevronUp', undefined, 44, 22)}${glassBtn('ChevronDown', undefined, 44, 22)}</div>
  <div class="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3 z-10">
    ${['Heart:345', 'MessageCircle:28', 'Repeat:12'].map((x) => { const [ic, n] = x.split(':'); return `<span class="h-11 px-4 rounded-full bg-black/40 border border-white/15 backdrop-blur flex items-center gap-2 text-[13px] font-bold">${I(ic, 18)} ${n}</span>`; }).join('')}
    <span class="w-11 h-11 rounded-full bg-black/40 border border-white/15 backdrop-blur flex items-center justify-center">${I('Share2', 18)}</span>
    <span class="w-11 h-11 rounded-full bg-black/40 border border-white/15 backdrop-blur flex items-center justify-center">${I('Ellipsis', 18)}</span>
  </div>
</main>
<section class="w-[420px] flex-shrink-0 h-full border-l border-white/[.07] bg-[#070707] flex flex-col">
  <div class="p-5 border-b border-white/[.06]">
    <div class="flex items-center gap-3">${av(5, 46)}<div class="min-w-0 flex-1"><div>${pill('photowalks', 'eurosky.social')}</div><div class="text-[12px] text-zinc-500 mt-1">3h · 2,468 followers</div></div><span class="px-4 h-9 rounded-full bg-white text-black text-[13px] font-bold flex items-center">Follow</span></div>
    <div class="text-[14.5px] mt-4 leading-relaxed text-zinc-100">Blue hour in the valley. The fog came in ten minutes after this and the whole view was gone. Worth the 5 am alarm.</div>
    <div class="flex gap-2 mt-3">${['#landscape', '#bluehour', '#photography'].map((t) => `<span class="px-2.5 h-7 rounded-full bg-white/[.05] border border-white/10 text-[12px] text-sky-300 font-semibold flex items-center">${t}</span>`).join('')}</div>
  </div>
  <div class="px-5 pt-4 flex items-center justify-between"><div class="text-[15px] font-bold">Comments <span class="text-zinc-500 font-semibold ml-1">28</span></div><span class="text-[12px] text-zinc-400 font-semibold flex items-center gap-1">Top ${I('ChevronDown', 14)}</span></div>
  <div class="flex-1 min-h-0 overflow-hidden px-5 divide-y divide-white/[.05]">${COMMENTS.slice(0, 5).map(comment).join('')}</div>
  <div class="p-4 border-t border-white/[.06]">${commentBox}</div>
</section>`);

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  for (const [name, html] of [['A', A], ['B', B], ['C', C]]) {
    await p.setContent(html, { waitUntil: 'networkidle' });
    await p.waitForTimeout(600);
    await p.screenshot({ path: path.join(__dirname, `option-${name}.png`) });
  }
  await b.close();
})();
