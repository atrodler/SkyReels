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
  me: { name: 'Alice Mock', handle: 'alice.mock.test', av: AV_ME, posts: 78, followers: '1,234', following: 56, bio: 'Landscapes and short videos. Patagonia → wherever the light is good. 📷' },
  bob: { name: 'Bob Rivera', handle: 'bob.rivera.dev', av: AV_BOB, posts: 412, followers: '8,902', following: 311, bio: 'Street photography, Buenos Aires. Film & digital. Prints in the link 👇' },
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

// ---- Layouts -------------------------------------------------------------------------------------
const L = {
  // 0 · Today
  today: (p, mine) => `${topBar(mine)}<div class="pt-[58px] px-4 space-y-3">
    <div class="flex justify-between items-start"><div><div class="text-[22px] font-black tracking-tight">${p.name}</div><div class="mt-1">${handlePill(p.handle)}</div></div>${avatar(p, 62)}</div>
    ${statsBox(p)}${actions(mine)}${bio(p)}</div>
    <div class="mt-3 space-y-0">${tabs()}<div class="mt-2">${grid()}</div></div>`,

  // A · Banner
  banner: (p, mine) => `${topBar(mine)}<div class="relative h-[150px]" style="${p === P.me ? BANNER : 'background:linear-gradient(160deg,#0c4a6e,#0e7490 40%,#facc15)'}"><div class="absolute inset-0" style="background:linear-gradient(to bottom,transparent 40%,#000)"></div></div>
    <div class="px-4 -mt-[46px] relative space-y-2.5">
      <div class="flex items-end justify-between">${avatar(p, 84, 'p-[3px] bg-black')}${mine ? '' : `<div class="mb-1">${followsYou}</div>`}</div>
      <div><div class="text-[22px] font-black tracking-tight leading-tight">${p.name}</div><div class="mt-1">${handlePill(p.handle)}</div></div>
      ${statsInline(p)}${bio(p)}${mine ? '' : followedBy}${actions(mine)}</div>
    <div class="mt-3">${tabs()}<div class="mt-2">${grid({ pin: true })}</div></div>`,

  // B · Glow
  glow: (p, mine) => `<div class="absolute -top-10 -left-10 -right-10 h-[300px] opacity-70 blur-[50px]" style="${p === P.me ? BANNER : 'background:linear-gradient(160deg,#0c4a6e,#0e7490 40%,#facc15)'}"></div><div class="absolute inset-x-0 top-[180px] h-[140px]" style="background:linear-gradient(to bottom,transparent,#000)"></div>
    ${topBar(mine)}<div class="relative pt-[58px] px-4 space-y-3">
    <div class="flex justify-between items-start"><div><div class="text-[22px] font-black tracking-tight">${p.name}</div><div class="mt-1 flex items-center gap-1.5">${handlePill(p.handle)}${mine ? '' : followsYou}</div></div>${avatar(p, 62)}</div>
    ${statsBox(p).replace('bg-white/5', 'bg-black/30 backdrop-blur-xl')}${actions(mine)}${bio(p)}${mine ? '' : followedBy}</div>
    <div class="relative mt-3">${tabs()}<div class="mt-2">${grid({ pin: true })}</div></div>`,

  // C · Centered
  centered: (p, mine) => `${topBar(mine)}<div class="pt-[58px] px-5 flex flex-col items-center gap-2.5">
    ${avatar(p, 92)}<div class="text-center"><div class="text-[21px] font-black tracking-tight">${p.name}</div><div class="mt-1 flex items-center justify-center gap-1.5">${handlePill(p.handle)}${mine ? '' : followsYou}</div></div>
    ${statsCenter(p)}<div class="w-full">${actions(mine, { center: true })}</div>${bio(p, true)}${mine ? '' : `<div class="flex justify-center">${followedBy.replace('and 14 others you follow', '+14')}</div>`}</div>
    <div class="mt-3">${tabs('line')}<div>${grid({ pin: true })}</div></div>`,

  // D · Compact + pinned
  compact: (p, mine) => `${topBar(mine)}<div class="pt-[58px] px-4 space-y-2.5">
    <div class="flex items-center gap-3">${avatar(p, 58)}<div class="min-w-0"><div class="text-[19px] font-black tracking-tight leading-tight">${p.name}</div><div class="mt-0.5 flex items-center gap-1.5">${handlePill(p.handle, true)}${mine ? '' : followsYou}</div></div></div>
    ${statsInline(p)}${bio(p)}${mine ? '' : followedBy}${actions(mine)}
    <div class="relative h-[86px] rounded-2xl overflow-hidden border border-white/10" style="background:${TILES[3]}"><div class="absolute inset-0 bg-gradient-to-r from-black/70 to-transparent"></div>
      <div class="absolute left-3 top-2.5 flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-white/80">${I('Pin', 11, 3)}Pinned</div>
      <div class="absolute left-3 bottom-2.5 right-20 text-[12.5px] font-bold leading-snug">Torres del Paine at sunrise — 40 seconds, no edit</div>
      <div class="absolute right-3 bottom-2.5 flex items-center gap-1 text-[11px] font-bold">${I('Heart', 12, 2.5)}2.4k</div></div></div>
    <div class="mt-3">${tabs()}<div class="mt-2">${grid()}</div></div>`,

  // E · Reels grid
  reels: (p, mine) => `${topBar(mine)}<div class="pt-[58px] px-4 space-y-3">
    <div class="flex justify-between items-start"><div><div class="text-[22px] font-black tracking-tight">${p.name}</div><div class="mt-1 flex items-center gap-1.5">${handlePill(p.handle)}${mine ? '' : followsYou}</div></div>${avatar(p, 62)}</div>
    ${statsInline(p)}${actions(mine)}${bio(p)}</div>
    <div class="mt-3 px-[3px]">${grid({ ratio: '9/16', gap: 3, pin: true, rounded: true })}</div>
    <div class="absolute bottom-[64px] inset-x-0 z-20">${tabs('icons')}</div>`,
};

const OPTIONS = [
  ['0', 'Today', 'For comparison: name + handle left, photo right, stats in a box, actions, bio, tabs and the 3-column grid.', 'today'],
  ['A', 'Banner', 'The profile’s Bluesky banner on top, fading to black; a big photo over its edge. Stats as one line of text. Someone else’s: “Follows you” and “Followed by” with faces of people you follow. Pinned post marked in the grid.', 'banner'],
  ['B', 'Glow', 'Today’s layout, but the banner’s colors glow blurred behind the top (like Explore), so the header is never plain black. Stats box in glass. “Follows you” next to the handle, “Followed by” under the bio.', 'glow'],
  ['C', 'Centered', 'TikTok / Instagram style: big photo in the middle, name, handle, three numbers without a box, buttons, bio centred. Tabs as a simple underline.', 'centered'],
  ['D', 'Compact + pinned', 'Small photo next to the name, one line of numbers; more room for posts. The pinned post becomes a wide card above the tabs.', 'compact'],
  ['E', 'Reels grid', 'Today’s header with stats as one line; the grid uses tall 9:16 tiles with rounded corners (like the reels themselves). The tabs float as a glass pill above the dock, like Explore’s topic bar.', 'reels'],
];

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8"><div class="text-[26px] font-black">Profile · round 1</div>
<div class="text-[14px] text-zinc-400 mt-1 mb-7 max-w-[1500px]">Each option: my own profile (left) and someone else’s (right). Only things Bluesky really has: banner, photo, name, handle, counts, bio, “follows you”, “followed by” people you follow, pinned post.</div>
<div class="grid grid-cols-3 gap-x-12 gap-y-12">${OPTIONS.map(([id, title, note, k]) => `<div class="w-[690px]">
  <div class="text-[19px] font-black">${id} · ${title}</div><div class="text-[12.5px] text-zinc-400 mt-1 leading-snug h-[54px]">${note}</div>
  <div class="flex gap-[30px] mt-2">${phone(L[k](P.me, true), 'My profile')}${phone(L[k](P.bob, false), 'Someone else’s')}</div></div>`).join('')}</div></body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 2300, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-1.png'), fullPage: true });
  await browser.close();
})();
