// Profile pages, round 4 (owner 2026-12-08: line 1 = name and handle pill taking turns with a vertical slide,
// both open the identity drawer; right under it the stats box, numbers a bit bigger; the photo on the right as
// tall as the line + the box).
// Profile pages, round 3 (owner 2026-12-08: row 1 = name over the standard handle pill, photo on the right as
// tall as that row; row 2 = the stats box, full width, compact; row 3 = Follow + buttons, compact; then the
// real bio, smallish, links/tags kept; today's tabs, only the active one with its name; no glow).
// Profile pages, round 2 (owner 2026-12-08: name + handle pill + stats on one side, bigger photo on the
// right; compact tabs (icon only, icon + name when active); thinner Follow row; real bio ending in "..."
// that opens on tap; pinned post first in the grid; no "followed by"; at most a very soft tint).
// Profile pages, round 1 (owner 2026-12-08: "¿Cómo reharías las páginas de perfil? Propio y ajeno").
// Today's layout (0) and five options, each as my own profile and someone else's. Only data Bluesky
// really has: banner, avatar, name, handle, counts, bio, "follows you", "followed by", pinned post.
// Run: node docs/history/design/profile/round1.cjs → options-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const BANNER = 'background:radial-gradient(60% 80% at 80% 10%,#fbcfe8 0%,transparent 60%),linear-gradient(160deg,#1e3a8a 0%,#7c3aed 45%,#f97316 100%)';
const AV_ME = 'background:radial-gradient(circle at 35% 30%,#a5f3fc,#0891b2 60%,#164e63)';
const AV_BOB = 'background:radial-gradient(circle at 35% 30%,#fde68a,#f59e0b 55%,#9a3412)';
const TILES = [
  'linear-gradient(160deg,#0f766e,#5eead4)', 'linear-gradient(160deg,#1e3a8a,#60a5fa)', 'linear-gradient(160deg,#3f6212,#a3e635)',
  'linear-gradient(160deg,#7c2d12,#fb923c)', 'linear-gradient(160deg,#581c87,#c084fc)', 'linear-gradient(160deg,#164e63,#22d3ee)',
  'linear-gradient(160deg,#831843,#f472b6)', 'linear-gradient(160deg,#334155,#cbd5e1)', 'linear-gradient(160deg,#14532d,#4ade80)',
];
const FACES = ['radial-gradient(circle at 35% 30%,#fecaca,#ef4444)', 'radial-gradient(circle at 35% 30%,#bbf7d0,#16a34a)', 'radial-gradient(circle at 35% 30%,#ddd6fe,#7c3aed)'];

const P = {
  me: { name: 'Alice Mock', handle: 'alice.bsky.social', av: AV_ME, posts: 78, followers: '1,234', following: 56, bio: '' },
  bob: { name: 'Bob Rivera', handle: 'bob.rivera.dev', av: AV_BOB, posts: 412, followers: '8,902', following: 311, bio: 'Street photography in Buenos Aires, film and digital. Prints and zines at <a class="text-blue-400">bobrivera.com</a> — new series every month about the city at night, its bars, buses and the people who keep it awake. <a class="text-blue-400">#streetphotography</a> <a class="text-blue-400">#35mm</a>' },
};

const glassBtn = (icon, extra = '') => `<div class="w-10 h-10 rounded-full bg-black/40 backdrop-blur-xl border border-white/15 flex items-center justify-center text-white ${extra}">${I(icon, 18)}</div>`;
const topBar = (mine, { transparent = false } = {}) => `<div class="absolute top-0 inset-x-0 h-[54px] z-20 ${transparent ? '' : 'bg-black/0'}">
  <div class="absolute left-3 top-[7px]">${glassBtn('Menu')}</div>
  ${mine ? '' : `<div class="absolute left-[60px] top-[7px]">${glassBtn('ArrowLeft')}</div>`}
  <div class="absolute right-[60px] top-[7px]">${glassBtn('Ellipsis')}</div>
  <div class="absolute right-3 top-[7px]">${glassBtn('Bell')}<span class="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-red-500 border-2 border-black"></span></div>
</div>`;
const ACT = 'h-11 rounded-xl bg-white/5 border border-white/10 text-white flex items-center justify-center';
const square = (icon) => `<div class="${ACT} w-11">${I(icon, 19)}</div>`;
const actions = (mine, { center = false } = {}) => mine
  ? `<div class="flex gap-2 ${center ? 'justify-center' : ''}"><div class="${ACT} flex-1 font-bold text-[13px]">Edit profile</div>${square('Share2')}</div>`
  : `<div class="flex gap-2 ${center ? 'justify-center' : ''}">${square('MessageCircle')}<div class="h-11 flex-1 rounded-xl bg-white text-black font-bold text-[13px] flex items-center justify-center shadow-[0_0_15px_rgba(255,255,255,.15)]">Follow</div>${square('Link')}${square('Share2')}</div>`;
const handlePill = (h, small = false) => `<span class="inline-flex items-center gap-1 ${small ? 'text-[11px]' : 'text-[12px]'} font-bold text-white/90 bg-white/10 rounded-full pl-2 pr-1 py-[2px]">${h}<span class="w-[14px] h-[14px] rounded-full bg-blue-500 flex items-center justify-center">${I('Check', 9, 4)}</span></span>`;
const followsYou = `<span class="text-[10px] font-bold text-white/80 bg-white/10 rounded-md px-1.5 py-[2px]">Follows you</span>`;
const followedBy = `<div class="flex items-center gap-2 text-[11.5px] text-zinc-400"><div class="flex">${FACES.map((f, i) => `<div class="w-5 h-5 rounded-full border-2 border-black ${i ? '-ml-1.5' : ''}" style="background:${f}"></div>`).join('')}</div><span>Followed by <b class="text-zinc-200">Lucía</b>, <b class="text-zinc-200">Mateo</b> and 14 others you follow</span></div>`;
const statsBox = (p) => `<div class="flex items-center bg-white/5 rounded-2xl p-2.5 border border-white/5 h-[58px]">${[[p.posts, 'Posts'], [p.followers, 'Followers'], [p.following, 'Following']].map(([v, l], i) => `<div class="flex-1 text-center ${i < 2 ? 'border-r border-white/5' : ''}"><div class="text-[15px] font-black">${v}</div><div class="text-[8.5px] uppercase font-bold text-zinc-500">${l}</div></div>`).join('')}</div>`;
const statsInline = (p, center = false) => `<div class="flex gap-4 text-[12.5px] ${center ? 'justify-center' : ''}">${[[p.followers, 'followers'], [p.following, 'following'], [p.posts, 'posts']].map(([v, l]) => `<span><b class="text-white font-black">${v}</b> <span class="text-zinc-500">${l}</span></span>`).join('')}</div>`;
const statsCenter = (p) => `<div class="flex justify-center gap-7">${[[p.following, 'Following'], [p.followers, 'Followers'], [p.posts, 'Posts']].map(([v, l]) => `<div class="text-center"><div class="text-[16px] font-black">${v}</div><div class="text-[10.5px] text-zinc-500 font-semibold">${l}</div></div>`).join('')}</div>`;
const avatar = (p, s, ring = 'border border-white/10 p-[2px] bg-gradient-to-tr from-white/20 to-white/5') => `<div class="rounded-full ${ring} flex-shrink-0" style="width:${s}px;height:${s}px"><div class="w-full h-full rounded-full" style="${p.av}"></div></div>`;
const bio = (p, center = false) => `<p class="text-[12.5px] text-zinc-300 leading-relaxed ${center ? 'text-center' : ''}">${p.bio}</p>`;
const tabs = (style = 'pill') => style === 'icons'
  ? `<div class="flex justify-center"><div class="flex items-center gap-1 p-1 rounded-full bg-black/55 backdrop-blur-xl border border-white/15">${[['Grid3x3', 'Posts'], ['MessageCircle'], ['Image'], ['Hash'], ['List']].map(([ic, name], i) => i === 0 ? `<div class="h-8 px-3 rounded-full bg-white text-black flex items-center gap-1.5 text-[12px] font-bold">${I(ic, 15, 2.5)}${name}</div>` : `<div class="w-9 h-8 flex items-center justify-center text-zinc-400">${I(ic, 16)}</div>`).join('')}</div></div>`
  : style === 'line'
    ? `<div class="flex border-b border-white/10">${['Posts', 'Replies', 'Media', 'Feeds', 'Lists'].map((t, i) => `<div class="flex-1 text-center pb-2 text-[12.5px] font-bold ${i ? 'text-zinc-500' : 'text-white border-b-2 border-white -mb-px'}">${t}</div>`).join('')}</div>`
    : `<div class="flex items-center gap-1 px-2 overflow-hidden whitespace-nowrap">${[['Grid3x3', 'Posts'], ['MessageCircle', 'Replies'], ['Image', 'Media'], ['Hash', 'Feeds'], ['List', 'Lists']].map(([ic, t], i) => `<div class="h-8 px-3 rounded-full flex items-center gap-1.5 text-[13px] font-bold ${i ? 'text-zinc-500' : 'bg-white text-black'}">${I(ic, 14, 2.5)}${t}</div>`).join('')}</div>`;
const grid = ({ ratio = '3/4', gap = 1, pin = false, rounded = false, likes = true } = {}) => `<div class="grid grid-cols-3" style="gap:${gap}px">${TILES.map((t, i) => `<div class="relative ${rounded ? 'rounded-lg overflow-hidden' : ''}" style="aspect-ratio:${ratio};background:${t}">
  ${pin && i === 0 ? `<span class="absolute top-1.5 left-1.5 flex items-center gap-1 text-[9px] font-black bg-black/50 backdrop-blur rounded-full px-1.5 py-[2px]">${I('Pin', 9, 3)}Pinned</span>` : ''}
  ${likes ? `<span class="absolute bottom-1 left-1.5 flex items-center gap-1 text-[9.5px] font-bold drop-shadow">${I(i % 3 === 1 ? 'Play' : 'Heart', 10, 2.5)}${[345, '1.2k', 87, 940, 52, '2.4k', 118, 63, 410][i]}</span>` : ''}</div>`).join('')}</div>`;

// The dock as it is now (design S1), Profile active.
const dock = () => { const thin = (n) => `<span class="text-zinc-500">${I(n, 22, 1.75)}</span>`;
  return `<div class="absolute bottom-0 inset-x-0 h-[52px] bg-black z-30"><div class="absolute -top-7 left-0 w-7 h-7 bg-black" style="-webkit-mask-image:radial-gradient(circle at 100% 0%,transparent 28px,black 28.5px)"></div><div class="absolute -top-7 right-0 w-7 h-7 bg-black" style="-webkit-mask-image:radial-gradient(circle at 0% 0%,transparent 28px,black 28.5px)"></div>
  <div class="flex justify-between items-center px-5 h-full">${thin('House')}${thin('Compass')}<div class="w-11 h-9 bg-white rounded-[13px] flex items-center justify-center text-black">${I('Plus', 20, 2.75)}</div>${thin('MessageCircle')}<div class="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center"><svg width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="7.5" r="4.5" fill="#fff"/><path d="M3.5 21a8.5 7 0 0 1 17 0z" fill="#fff"/></svg></div></div></div>`; };

const phone = (inner, label) => `<div><div class="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1.5">${label}</div>
  <div class="relative w-[330px] h-[690px] rounded-[34px] overflow-hidden bg-black border border-white/10 text-white">${inner}${dock()}</div></div>`;

// ---- Round 2 parts --------------------------------------------------------------------------------
// The app's own handle pill (components/UserHandle.tsx): 22 px, #1a1a1a, name | server in green on public
// servers, a blue check segment on own domains.
const pill = (h, max = 999) => { const pub = h.endsWith('.bsky.social'); const name = pub ? h.replace('.bsky.social', '') : h;
  return `<span class="h-[22px] inline-flex items-center rounded-full border border-white/10 bg-[#1a1a1a] shadow-md overflow-hidden max-w-full" style="max-width:${max}px">
    <span class="pl-2.5 ${pub ? 'pr-1.5' : 'pr-2.5'} text-[11px] font-bold tracking-wide truncate">${name}</span>
    ${pub ? '<span class="h-full w-px bg-white/10 flex-shrink-0"></span><span class="pl-1.5 pr-2.5 text-[11px] font-bold tracking-wide text-emerald-400 flex-shrink-0">bsky.social</span>'
      : `<span class="h-full px-1.5 bg-blue-600 flex items-center flex-shrink-0">${I('Check', 12, 4)}</span>`}</span>`; };
const stats2 = (p, style) => { const cells = [[p.posts, 'Posts'], [p.followers, 'Followers'], [p.following, 'Following']];
  if (style === 'box') return `<div class="flex items-center bg-white/5 rounded-xl border border-white/5 h-[46px]">${cells.map(([v, l], i) => `<div class="flex-1 text-center ${i < 2 ? 'border-r border-white/5' : ''}"><div class="text-[13.5px] font-black leading-tight">${v}</div><div class="text-[7.5px] uppercase font-bold text-zinc-500">${l}</div></div>`).join('')}</div>`;
  return `<div class="flex gap-3.5">${cells.map(([v, l]) => `<div><div class="text-[14px] font-black leading-tight">${v}</div><div class="text-[9px] uppercase font-bold text-zinc-500">${l}</div></div>`).join('')}</div>`; };
const pic = (p, s, shape = 'circle') => `<div class="flex-shrink-0 p-[2px] border border-white/10 bg-gradient-to-tr from-white/20 to-white/5 ${shape === 'circle' ? 'rounded-full' : 'rounded-[30px]'}" style="width:${s}px;height:${s}px"><div class="w-full h-full ${shape === 'circle' ? 'rounded-full' : 'rounded-[28px]'}" style="${p.av}"></div></div>`;
const head2 = (p, { size = 104, stats = 'box', shape = 'circle', nameSize = 20 } = {}) => `<div class="flex items-center gap-3">
  <div class="flex-1 min-w-0 flex flex-col gap-1.5"><div class="font-black tracking-tight leading-tight truncate" style="font-size:${nameSize}px">${p.name}</div><div class="flex">${pill(p.handle)}</div><div class="mt-1">${stats2(p, stats)}</div></div>
  ${pic(p, size, shape)}</div>`;
const BTN = 'h-9 rounded-xl bg-white/5 border border-white/10 text-white flex items-center justify-center';
const sq = (icon) => `<div class="${BTN} w-9 flex-shrink-0">${I(icon, 17)}</div>`;
const actions2 = (mine) => mine
  ? `<div class="flex gap-2"><div class="${BTN} flex-1 font-bold text-[12.5px]">Edit profile</div>${sq('Share2')}</div>`
  : `<div class="flex gap-2">${sq('MessageCircle')}<div class="h-9 flex-1 rounded-xl bg-white text-black font-bold text-[12.5px] flex items-center justify-center">Follow</div>${sq('Link')}${sq('Share2')}</div>`;
const bio2 = (p) => p.bio ? `<p class="text-[12.5px] text-zinc-300 leading-relaxed" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${p.bio}</p>` : '';
const TABS = [['Grid3x3', 'Posts'], ['MessageCircle', 'Replies'], ['Image', 'Media'], ['Hash', 'Feeds'], ['List', 'Lists']];
const tabs2 = (style) => {
  if (style === 'glass') return `<div class="px-3"><div class="flex items-center justify-between p-1 rounded-full bg-white/5 border border-white/10">${TABS.map(([ic, t], i) => i === 0 ? `<div class="h-8 px-3.5 rounded-full bg-white text-black flex items-center gap-1.5 text-[12.5px] font-bold">${I(ic, 14, 2.5)}${t}</div>` : `<div class="w-12 h-8 flex items-center justify-center text-zinc-500">${I(ic, 17)}</div>`).join('')}</div></div>`;
  if (style === 'line') return `<div class="flex items-end justify-around border-b border-white/10 px-2">${TABS.map(([ic, t], i) => i === 0 ? `<div class="pb-2 flex items-center gap-1.5 text-[12.5px] font-bold border-b-2 border-white -mb-px">${I(ic, 15, 2.5)}${t}</div>` : `<div class="pb-2 text-zinc-500">${I(ic, 17)}</div>`).join('')}</div>`;
  return `<div class="flex items-center gap-1.5 px-3">${TABS.map(([ic, t], i) => i === 0 ? `<div class="h-8 px-3 rounded-full bg-white text-black flex items-center gap-1.5 text-[12.5px] font-bold">${I(ic, 14, 2.5)}${t}</div>` : `<div class="w-10 h-8 rounded-full bg-white/5 flex items-center justify-center text-zinc-400">${I(ic, 16)}</div>`).join('')}</div>`; };
const pinGrid = (badge = 'label') => grid({ pin: false }).replace('<div class="relative "', `<div class="relative "`).replace(/(<div class="relative [^"]*" style="aspect-ratio:3\/4;background:[^"]*">)/, `$1${badge === 'label'
  ? `<span class="absolute top-1.5 left-1.5 flex items-center gap-1 text-[9px] font-black bg-black/55 backdrop-blur rounded-full px-1.5 py-[2px]">${I('Pin', 9, 3)}Pinned</span>`
  : `<span class="absolute top-1.5 right-1.5 w-[18px] h-[18px] rounded-full bg-black/55 backdrop-blur flex items-center justify-center rotate-45">${I('Pin', 10, 3)}</span>`}`);
const tint = (p) => `<div class="absolute inset-x-0 top-0 h-[230px] pointer-events-none" style="background:linear-gradient(to bottom, ${p === P.me ? 'rgba(8,145,178,.16)' : 'rgba(245,158,11,.14)'}, transparent)"></div>`;

// Today's tabs (white pill on the active one), only the active one named (as built).
const tabs3 = () => `<div class="flex items-center gap-1 px-2 py-1.5 border-b border-white/5">${TABS.map(([ic, t], i) => i === 0
  ? `<div class="h-8 px-3.5 rounded-full bg-white text-black flex items-center gap-1.5 text-[13px] font-bold">${I(ic, 16, 2.5)}${t}</div>`
  : `<div class="flex-1 h-8 flex items-center justify-center text-zinc-500">${I(ic, 16, 2)}</div>`).join('')}</div>`;

// Row 1: the name and the handle pill take turns in the same line, sliding up (state: 0 = name, 0.5 = halfway, 1 = pill).
const nameRow = (p, o, state) => { const y = state * 100; return `<div class="relative h-6 overflow-hidden">
  <div class="absolute inset-x-0 top-0 h-6 flex items-center" style="transform:translateY(${-y}%);opacity:${1 - state}"><span class="text-[20px] font-black tracking-tight leading-6 truncate">${p.name}</span></div>
  <div class="absolute inset-x-0 top-0 h-6 flex items-center gap-1" style="transform:translateY(${100 - y}%);opacity:${state}">${pill(p.handle)}<span class="text-white/30">${I('ChevronRight', 12)}</span></div></div>`; };
const stats4 = (p, o) => `<div class="flex items-stretch bg-white/5 rounded-xl border border-white/5 overflow-hidden" style="height:${o.statsH}px">${[[p.posts, 'Posts'], [p.followers, 'Followers'], [p.following, 'Following']].map(([v, l], i) => `<div class="flex-1 flex flex-col items-center justify-center ${i < 2 ? 'border-r border-white/5' : ''}">
  <div class="font-black leading-tight" style="font-size:${o.num}px">${v}</div><div class="uppercase font-bold text-zinc-500 leading-none" style="font-size:${o.label}px">${l}</div></div>`).join('')}</div>`;
const AH = (o) => 24 + o.gap + o.statsH;
const header4 = (p, o, state) => `<div class="flex items-stretch gap-3"><div class="flex-1 min-w-0 flex flex-col" style="gap:${o.gap}px">${nameRow(p, o, state)}${stats4(p, o)}</div>${pic(p, AH(o))}</div>`;
const actions4 = (mine, more) => { const b = 'rounded-xl bg-white/5 border border-white/10 text-white flex items-center justify-center'; const sqr = (ic) => `<div class="${b} w-8 h-8 flex-shrink-0">${I(ic, 16)}</div>`;
  return mine ? `<div class="flex gap-2"><div class="${b} flex-1 h-8 font-bold text-[12px]">Edit profile</div>${sqr('Share2')}</div>`
    : `<div class="flex gap-2">${sqr('MessageCircle')}<div class="flex-1 h-8 rounded-xl bg-white text-black font-bold text-[12px] flex items-center justify-center">Follow</div>${sqr('Link')}${sqr('Share2')}${more ? sqr('Ellipsis') : ''}</div>`; };
const bio4 = (p) => p.bio ? `<p class="text-[11.5px] text-zinc-300 leading-snug" style="display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${p.bio}</p>` : '';
const page4 = (p, mine, o, state) => `${topBar(mine)}<div class="relative pt-[60px] px-6 flex flex-col gap-2.5">${header4(p, o, state)}${actions4(mine)}${bio4(p)}</div>
  <div class="relative mt-4">${tabs3()}${pinGrid('label')}</div>`;
// The profile card (drawer) over the feed: same header.
const card4 = (p, o, state) => `<div class="absolute inset-0" style="background:${TILES[1]}"></div><div class="absolute inset-0 bg-black/40"></div>
  <div class="absolute inset-x-0 bottom-0 top-[250px] rounded-t-[35px] bg-[#0a0a0a]/80 backdrop-blur-3xl border-t border-white/15 px-6 pt-[14px]">
    <div class="mx-auto w-10 h-1.5 rounded-full bg-white/25 mb-[20px]"></div>
    <div class="flex flex-col gap-2.5">${header4(p, o, state)}${actions4(false, true)}${bio4(p)}
    <div class="rounded-2xl bg-white/5 border border-white/5 h-[92px] flex items-center px-3 text-[11px] text-zinc-500">Identity box (DID, server) as today</div></div></div>`;
// The animation, frame by frame: just the header.
const strip = (p, o) => `<div class="flex flex-col gap-2 w-[330px] flex-shrink-0 pt-[18px]">${[[0, 'Name'], [0.5, 'Sliding up'], [1, 'Pill'], [0.5, 'Sliding up'], [0, 'Name again']].map(([st, l], i) => `<div><div class="text-[9px] font-black uppercase tracking-widest text-zinc-500 mb-1">${i + 1} · ${l}</div>
  <div class="rounded-2xl bg-black border border-white/10 px-6 py-3">${i === 3 ? header4(p, o, st).replace(/translateY\(-50%\);opacity:0.5/, 'TMP1').replace(/translateY\(50%\);opacity:0.5/, 'translateY(-50%);opacity:0.5').replace('TMP1', 'translateY(50%);opacity:0.5') : header4(p, o, st)}</div></div>`).join('')}</div>`;

const OPTIONS4 = [
  ['A', 'Tight', 'Name ⟷ pill in one 24 px line; 6 px below, the stats box (numbers 14 px, labels 8 px, 40 px tall). The photo spans both: 70 px.', { gap: 6, statsH: 40, num: 14, label: 8 }],
  ['B', 'A bit more air', 'Same, 8 px between the line and the box, numbers 15 px, labels 8.5 px, box 44 px. The photo: 76 px.', { gap: 8, statsH: 44, num: 15, label: 8.5 }],
];
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8"><div class="text-[26px] font-black">Profile · round 4</div>
<div class="text-[14px] text-zinc-400 mt-1 mb-7 max-w-[1100px]">Line 1: the name, and in the same place the handle pill, taking turns with a short slide up (every few seconds). A tap on either opens the network identity drawer. Right under it, the stats box with slightly bigger numbers. The photo on the right, as tall as both together. Everything else as built today. Each option: my profile (name showing), someone else’s (pill showing), the profile card, and the animation frame by frame.</div>
${OPTIONS4.map(([id, title, note, o]) => `<div class="mb-12 w-[1110px]">
  <div class="text-[19px] font-black">${id} · ${title}</div><div class="text-[12.5px] text-zinc-400 mt-1 leading-snug">${note}</div>
  <div class="flex gap-[30px] mt-3">${phone(page4(P.me, true, o, 0), 'My profile · name')}${phone(page4(P.bob, false, o, 1), 'Someone else’s · pill')}${phone(card4(P.bob, o, 0), 'Profile card')}${strip(P.bob, o)}</div></div>`).join('')}</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1340, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-4.png'), fullPage: true });
  await browser.close();
})();
