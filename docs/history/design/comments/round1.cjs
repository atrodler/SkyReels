// Comments drawer, round 1 (owner 2026-12-08): keep today's layout (today.png), but show everything a
// reply can carry on Bluesky — photos as a thumbnail on the right of the text, a photo-only reply bigger
// and centred —, the actions in a new order (likes count · ♥ · 💬 without a number · ⋯), and a ⋯ menu
// whose options all work and are the ones AT Protocol offers. Plus suggestions.
// Run: node docs/history/design/comments/round1.cjs → options-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const AV = {
  bob: 'radial-gradient(circle at 35% 30%,#fde68a,#f59e0b 55%,#9a3412)',
  lucia: 'radial-gradient(circle at 35% 30%,#fecaca,#ef4444)',
  mateo: 'radial-gradient(circle at 35% 30%,#bbf7d0,#16a34a)',
  sky: 'radial-gradient(circle at 35% 30%,#bae6fd,#0284c7)',
  sofi: 'radial-gradient(circle at 35% 30%,#ddd6fe,#7c3aed)',
  me: 'radial-gradient(circle at 35% 30%,#a5f3fc,#0891b2)',
};
const PH = {
  port: 'linear-gradient(160deg,#7c2d12,#fb923c 55%,#fde68a)',
  storm: 'linear-gradient(160deg,#0f172a,#334155 50%,#94a3b8)',
  dog: 'linear-gradient(200deg,#422006,#a16207 45%,#fef3c7)',
  leaf: 'linear-gradient(140deg,#052e16,#16a34a 55%,#d9f99d)',
  sea: 'linear-gradient(170deg,#082f49,#0ea5e9 60%,#e0f2fe)',
  gif: 'linear-gradient(130deg,#4c1d95,#db2777 50%,#facc15)',
};

const face = (av, s = 26) => `<span class="inline-block rounded-full flex-shrink-0 border border-black/40" style="width:${s}px;height:${s}px;background:${av}"></span>`;
const pill = (h) => `<span class="h-[18px] inline-flex items-center rounded-full border bg-black/60 border-white/10 px-2 text-[9px] font-bold text-white">${h}</span>`;
const badge = (txt, cls = 'bg-black/60') => `<span class="absolute text-[7.5px] font-black rounded px-1 py-px ${cls}">${txt}</span>`;

/* Actions, new order (owner): likes count · heart · comment (no number) · menu. */
const actions = (likes, liked) => `<div class="flex items-center flex-shrink-0 text-zinc-600">
  <span class="flex items-center gap-1 pl-2 pr-1.5 py-2 ${liked ? 'text-pink-600' : ''}">${likes ? `<span class="text-[9.5px] font-black tabular-nums">${likes}</span>` : ''}${I('Heart', 13, 2, liked ? 'fill-current' : '')}</span>
  <span class="px-1.5 py-2">${I('MessageCircle', 13)}</span>
  <span class="pl-1.5 pr-1 py-2">${I('Ellipsis', 13)}</span></div>`;
/* Today's actions, for the before/after. */
const actionsToday = (likes, replies) => `<div class="flex items-center flex-shrink-0 text-zinc-600 gap-0.5">
  <span class="flex items-center gap-1 px-2 py-2">${I('MessageCircle', 13)}${replies ? `<span class="text-[9.5px] font-black">${replies}</span>` : ''}</span>
  <span class="flex items-center gap-1 px-2 py-2">${I('Heart', 13)}<span class="text-[9.5px] font-black">${likes}</span></span>
  <span class="px-2 py-2">${I('Ellipsis', 13)}</span></div>`;

/* A media thumbnail on the right of the text (56 px, like today's code). */
const thumb = (bg, { n, video, gif, alt, warn } = {}) => `<div class="relative w-14 h-14 rounded-lg overflow-hidden flex-shrink-0 border border-white/5" style="background:${bg}">
  ${warn ? `<div class="absolute inset-0 backdrop-blur-md bg-black/40 flex items-center justify-center text-zinc-300">${I('EyeOff', 15)}</div>` : ''}
  ${video ? `<span class="absolute inset-0 flex items-center justify-center"><span class="w-5 h-5 rounded-full bg-black/50 flex items-center justify-center">${I('Play', 9, 3, 'fill-white')}</span></span>` : ''}
  ${n ? badge(`1/${n}`, 'bg-black/60 top-1 right-1') : ''}${gif ? badge('GIF', 'bg-black/60 bottom-1 left-1') : ''}${alt ? badge('ALT', 'bg-black/60 bottom-1 left-1') : ''}</div>`;

/* A photo-only reply, bigger. mode 'center' (A) or 'left' (B). */
const bigMedia = (bg, { w = 190, h = 230, video, n, mode = 'center', dur } = {}) => `<div class="mt-1 mb-1.5 flex ${mode === 'center' ? 'justify-center pr-6' : ''}">
  <div class="relative rounded-xl overflow-hidden border border-white/5" style="width:${w}px;height:${h}px;background:${bg}">
    ${video ? `<span class="absolute inset-0 flex items-center justify-center"><span class="w-9 h-9 rounded-full bg-black/50 backdrop-blur flex items-center justify-center">${I('Play', 15, 3, 'fill-white')}</span></span>${badge(dur || '0:14', 'bg-black/60 bottom-1.5 right-1.5 text-[8.5px]')}` : ''}
    ${n ? badge(`1/${n}`, 'bg-black/60 top-1.5 right-1.5 text-[8.5px]') : ''}</div></div>`;
/* Several photos, no text: a small row (B) — each tap opens the viewer at that photo. */
const strip = (bgs, mode) => `<div class="mt-1 mb-1.5 flex gap-1 ${mode === 'center' ? 'justify-center pr-6' : ''}">${bgs.map((b) => `<div class="w-[78px] h-[96px] rounded-lg border border-white/5" style="background:${b}"></div>`).join('')}</div>`;

/* One reply — today's CommentItem: 26 px face, handle pill + time, actions on the right, text 12.5 px. */
const reply = ({ av, h, time, text, likes = 0, liked, media = '', right = '', after = '', op, focused, indent }) => `<div class="relative flex gap-2 pt-1 pb-1 ${indent ? 'pl-0' : ''}">
  ${focused ? '<div class="absolute -inset-x-2 inset-y-0 rounded-xl bg-blue-500/10 ring-1 ring-blue-400/30"></div>' : ''}
  <div class="relative z-10">${face(av)}</div>
  <div class="relative flex-1 min-w-0">
    <div class="flex items-center justify-between h-5 mb-1"><div class="flex items-center gap-1.5 min-w-0">${pill(h)}${op ? '<span class="text-[8px] font-black uppercase tracking-wide text-blue-400 bg-blue-500/15 rounded px-1 py-px">Author</span>' : ''}<span class="text-[9px] text-zinc-600 font-bold whitespace-nowrap">${time}</span></div>${actions(likes, liked)}</div>
    ${text ? `<div class="flex gap-2.5 items-start mb-1 pr-1"><div class="text-zinc-300 leading-snug text-[12.5px] flex-1">${text}</div>${right}</div>` : ''}
    ${media}${after}
  </div></div>`;

const linkCard = (host, title, bg) => `<div class="mb-1.5 mr-1 flex items-center gap-2 rounded-lg bg-white/[0.04] border border-white/5 overflow-hidden">
  <div class="w-11 h-11 flex-shrink-0" style="background:${bg}"></div><div class="min-w-0 py-1 pr-2"><div class="text-[11px] font-bold text-zinc-200 truncate">${title}</div><div class="text-[9.5px] text-zinc-500 flex items-center gap-1">${I('Link', 9)}${host}</div></div></div>`;
const quote = (av, who, text, bg) => `<div class="mb-1.5 mr-1 rounded-lg bg-white/[0.04] border border-white/5 p-2 flex gap-2">
  <div class="flex-1 min-w-0"><div class="flex items-center gap-1 text-[10px]">${face(av, 13)}<b class="text-zinc-300">${who}</b></div><div class="text-[11px] text-zinc-400 leading-snug mt-0.5" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${text}</div></div>
  ${bg ? `<div class="w-9 h-9 rounded-md flex-shrink-0" style="background:${bg}"></div>` : ''}</div>`;

/* The drawer as it is today: header, list, composer. */
const drawer = (body, { top = 64, title = 'Comments', count = 6, depth = 0, composer = '' } = {}) => `
  <div class="absolute inset-0" style="background:${PH.sea}"></div><div class="absolute inset-0 bg-black/60"></div>
  <div class="absolute inset-x-0 bottom-0 bg-[#121212] rounded-t-[35px] border-t border-white/10 flex flex-col overflow-hidden" style="top:${top}px">
    <div class="flex-shrink-0 pt-3 pb-1 bg-[#1a1a1a] border-b border-white/5"><div class="w-10 h-1 bg-white/20 rounded-full mb-3 mx-auto"></div>
      <div class="px-5 h-8 flex items-center justify-between"><div class="flex items-center gap-2">
        ${depth ? `<span class="text-zinc-400 -ml-1">${I('ChevronLeft', 20)}</span>` : ''}
        <span class="text-[10px] font-black text-white/50 uppercase tracking-[0.2em]">${title}</span>
        ${depth ? `<span class="flex items-center gap-1 bg-zinc-800 border border-white/5 px-2 py-0.5 rounded-full">${I('Layers', 8, 3, 'text-zinc-500')}<span class="w-[1.5px] h-[7px] bg-blue-500 rounded-full"></span></span>` : `<span class="bg-white/5 px-1.5 py-0.5 rounded text-white/20 text-[9px] font-bold">[${count}]</span>`}</div>
        <div class="flex gap-2"><span class="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-zinc-400">${I('ChevronUp', 18)}</span><span class="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-zinc-400">${I('X', 15, 3)}</span></div></div></div>
    <div class="flex-1 overflow-hidden px-4 pt-1.5 flex flex-col gap-1">${body}</div>
    <div class="px-2.5 py-2 bg-[#0a0a0a] border-t border-white/5 pb-6 flex-shrink-0">${composer}
      <div class="flex items-center gap-2"><span class="p-2 text-yellow-400">${I('Smile', 22)}</span>
      <div class="flex-1 bg-zinc-900 border border-white/10 rounded-[22px] px-4 h-[42px] flex items-center text-[14px] text-zinc-700">Join the discussion...</div>
      <span class="h-10 w-10 rounded-full bg-white/5 border border-white/5 text-zinc-800 flex items-center justify-center">${I('SendHorizontal', 17, 2.5)}</span></div></div>
  </div>`;
const phone = (inner, label, h = 780) => `<div><div class="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1.5">${label}</div>
  <div class="relative w-[340px] rounded-[34px] overflow-hidden bg-black border border-white/10 text-white" style="height:${h}px">${inner}</div></div>`;

// The same seven replies in A and B; only the photo-only / video-only ones differ.
const mediaReplies = (mode) => [
  reply({ av: AV.lucia, h: 'lucia.bsky.social', time: '2h', likes: 12, text: 'Golden hour at the port today 🦒 the cranes looked like giraffes', right: thumb(PH.port, { alt: true }) }),
  reply({ av: AV.mateo, h: 'mateo.ar', time: '3h', likes: 48, liked: true, text: 'Three from my walk this morning, the fog was unreal.', right: thumb(PH.leaf, { n: 3 }) }),
  reply({ av: AV.sky, h: 'skywatch.bsky.social', time: '4h', likes: 230, media: bigMedia(PH.dog, { mode, w: mode === 'center' ? 170 : 180, h: 200 }) }),
  reply({ av: AV.sofi, h: 'sofi.bsky.social', time: '5h', likes: 7, text: 'Storm rolling over the river ⛈️', right: thumb(PH.storm, { video: true }) }),
  reply({ av: AV.bob, h: 'bob.rivera.dev', time: '6h', likes: 19, media: bigMedia(PH.sea, { mode, video: true, w: mode === 'center' ? 200 : 210, h: 120, dur: '0:32' }) }),
  reply({ av: AV.mateo, h: 'mateo.ar', time: '1d', likes: 3, media: strip([PH.port, PH.leaf, PH.storm], mode) }),
].join('');

// Everything else a reply can carry on Bluesky, plus suggestions marked ✦.
const others = [
  reply({ av: AV.bob, h: 'bob.rivera.dev', time: '1h', likes: 31, op: true, text: 'Thanks everyone! Full set is on my site 👇', after: linkCard('bobrivera.dev', 'Harbour at golden hour — 24 photos', PH.port) }),
  reply({ av: AV.lucia, h: 'lucia.bsky.social', time: '2h', likes: 5, text: 'Same spot, ten years ago:', after: quote(AV.sky, 'Sky Watch', 'The old harbour before the new cranes went up. Nobody remembers it like this.', PH.storm) }),
  reply({ av: AV.sofi, h: 'sofi.bsky.social', time: '3h', likes: 64, text: 'me looking at this photo', right: thumb(PH.gif, { gif: true }) }),
  reply({ av: AV.mateo, h: 'mateo.ar', time: '4h', likes: 2, text: 'Not for everyone, but here’s the injury from the shoot 😅', right: thumb(PH.dog, { warn: true }) }),
  `<div class="flex items-center gap-2 py-1.5 pl-[34px] text-[10.5px] text-zinc-500">${I('EyeOff', 12)}Reply from an account you muted<span class="ml-auto text-blue-400 font-bold">Show</span></div>`,
  `<div class="mt-1 flex items-center gap-2 text-zinc-600"><div class="flex-1 h-px bg-zinc-800"></div><span class="text-[9px] font-black uppercase tracking-[0.18em] flex items-center gap-1.5">${I('EyeOff', 10)}2 replies hidden by the author</span>${I('ChevronDown', 10)}<div class="flex-1 h-px bg-zinc-800"></div></div>`,
].join('');
const composerWithPhoto = `<div class="mb-2 flex items-center gap-2 px-1"><div class="relative w-12 h-12 rounded-lg" style="background:${PH.leaf}"><span class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-zinc-800 border border-white/10 flex items-center justify-center">${I('X', 10, 3)}</span>${badge('+ALT', 'bg-black/70 bottom-1 left-1')}</div><span class="text-[10px] text-zinc-500">Photo added · tap ALT to describe it</span></div>`;
const composerRow = (inner) => inner.replace(`<span class="p-2 text-yellow-400">${I('Smile', 22)}</span>`, `<span class="p-2 pr-0 text-zinc-400">${I('ImagePlus', 21)}</span><span class="p-2 pl-1 text-yellow-400">${I('Smile', 22)}</span>`);

// The ⋯ menu: the post menu's look (glass, 60 px tiles, rows), the drawer dimmed behind.
const tile = (icon, label, on) => `<div class="flex flex-col items-center justify-center gap-1.5 h-[60px] rounded-xl border ${on ? 'bg-blue-500/15 border-blue-400/30 text-blue-300' : 'bg-white/5 border-white/5 text-gray-300'}"><span class="${on ? 'text-blue-400' : 'text-white/90'}">${I(icon, 16)}</span><span class="text-[10px] font-bold leading-none">${label}</span></div>`;
const row = (icon, label, { danger, sub, value } = {}) => `<div class="flex items-center gap-3 px-3.5 h-[42px] border-b border-white/5 last:border-0">
  <span class="${danger ? 'text-red-500/80' : 'text-zinc-500'}">${I(icon, 16)}</span>
  <div class="flex-1 min-w-0"><div class="text-[12.5px] font-bold ${danger ? 'text-red-500' : 'text-zinc-200'} truncate">${label}</div>${sub ? `<div class="text-[9.5px] text-zinc-500 -mt-px truncate">${sub}</div>` : ''}</div>
  ${value ? `<span class="text-[10.5px] font-bold text-zinc-500">${value}</span>` : ''}<span class="text-white/20">${I('ChevronRight', 12)}</span></div>`;
const rows = (...r) => `<div class="bg-white/5 rounded-xl border border-white/5 overflow-hidden">${r.join('')}</div>`;
const handle = (h) => `<span class="text-zinc-400">@${h}</span>`;
const previewOf = (av, h, text, bg) => `<div class="flex items-center gap-2.5 px-1 pb-1">${face(av, 22)}<div class="min-w-0 flex-1"><div class="text-[10.5px] font-bold text-zinc-400">@${h}</div><div class="text-[11.5px] text-zinc-300 truncate">${text}</div></div>${bg ? `<div class="w-8 h-8 rounded-md" style="background:${bg}"></div>` : ''}</div>`;
const menu = (content, behind) => `${behind}<div class="absolute inset-0 z-40 bg-black/60 backdrop-blur-sm"></div>
  <div class="absolute z-50 inset-x-0 bottom-0 bg-[#0a0a0a]/80 backdrop-blur-3xl rounded-t-[35px] border-t border-white/10 px-3 pb-6">
    <div class="w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-3"></div><div class="flex flex-col gap-2.5">${content}</div></div>`;
const behind = drawer(mediaReplies('center'));

const menuOthers = menu([
  previewOf(AV.lucia, 'lucia.bsky.social', 'Golden hour at the port today 🦒 the cranes looked like…', PH.port),
  `<div class="grid grid-cols-4 gap-1.5">${tile('Bookmark', 'Save')}${tile('Languages', 'Translate')}${tile('Clipboard', 'Copy text')}${tile('Share', 'Share')}</div>`,
  rows(row('BellOff', 'Mute this thread'), row('ListFilter', 'Mute words & tags'), row('EyeOff', 'Hide reply for me')),
  rows(row('UserPlus', `Follow ${handle('lucia.bsky.social')}`), row('ListPlus', 'Add to a list', { sub: 'Your lists of accounts' })),
  rows(row('VolumeX', `Mute ${handle('lucia.bsky.social')}`), row('UserX', `Block ${handle('lucia.bsky.social')}`, { danger: true }), row('Flag', 'Report reply', { danger: true })),
].join(''), behind);

const menuOnMyPost = menu([
  previewOf(AV.mateo, 'mateo.ar', 'Not for everyone, but here’s the injury from the shoot 😅'),
  `<div class="grid grid-cols-4 gap-1.5">${tile('Bookmark', 'Saved', true)}${tile('Languages', 'Translate')}${tile('Clipboard', 'Copy text')}${tile('Share', 'Share')}</div>`,
  `<div class="rounded-xl border border-blue-400/20 bg-blue-500/[0.07] overflow-hidden">${row('MessageSquareOff', 'Hide reply for everyone', { sub: 'On your post: it moves under “Hidden replies” for all' })}</div>`,
  rows(row('BellOff', 'Mute this thread'), row('ListFilter', 'Mute words & tags'), row('EyeOff', 'Hide reply for me')),
  rows(row('UserCheck', `Following ${handle('mateo.ar')}`, { sub: 'Tap to unfollow' }), row('ListPlus', 'Add to a list')),
  rows(row('VolumeX', `Mute ${handle('mateo.ar')}`), row('UserX', `Block ${handle('mateo.ar')}`, { danger: true }), row('Flag', 'Report reply', { danger: true })),
].join(''), behind);

const menuMine = menu([
  previewOf(AV.me, 'alice.bsky.social', 'Three from my walk this morning, the fog was unreal.', PH.leaf),
  `<div class="grid grid-cols-4 gap-1.5">${tile('Bookmark', 'Save')}${tile('Languages', 'Translate')}${tile('Clipboard', 'Copy text')}${tile('Share', 'Share')}</div>`,
  rows(row('Quote', 'Allow quote posts', { value: 'On' }), row('BellOff', 'Mute this thread')),
  rows(row('Trash2', 'Delete reply', { danger: true, sub: 'Asks first' })),
].join(''), behind);

// Before / after of the actions (zoomed ×2).
const beforeAfter = `<div class="flex gap-6 items-end">
  <div><div class="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1.5">Today</div><div class="bg-[#121212] rounded-2xl px-4 py-2 border border-white/10" style="zoom:2">${actionsToday(345, 1)}</div></div>
  <div><div class="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1.5">New order</div><div class="bg-[#121212] rounded-2xl px-4 py-2 border border-white/10" style="zoom:2">${actions(345)}</div></div>
  <div><div class="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1.5">Liked</div><div class="bg-[#121212] rounded-2xl px-4 py-2 border border-white/10" style="zoom:2">${actions(346, true)}</div></div></div>`;

// Tapping a photo: the viewer, swipe between the reply's photos, its ALT text under it.
const viewer = `<div class="absolute inset-0 bg-black/95"></div>
  <div class="absolute top-6 right-6 w-10 h-10 rounded-full bg-white/10 border border-white/10 flex items-center justify-center">${I('X', 20, 2.5)}</div>
  <div class="absolute left-5 top-7 text-[11px] font-black text-white/70">1 / 3</div>
  <div class="absolute left-4 right-4 top-[110px] h-[400px] rounded-2xl" style="background:${PH.leaf}"></div>
  <div class="absolute left-0 right-0 top-[526px] flex justify-center gap-1.5"><span class="w-1.5 h-1.5 rounded-full bg-white"></span><span class="w-1.5 h-1.5 rounded-full bg-white/30"></span><span class="w-1.5 h-1.5 rounded-full bg-white/30"></span></div>
  <div class="absolute left-5 right-5 top-[552px] rounded-xl bg-white/10 border border-white/10 p-3"><div class="text-[8.5px] font-black text-white/50 tracking-widest mb-1">ALT</div><div class="text-[12px] text-zinc-200 leading-snug">A path between tall pine trees disappearing into thick morning fog.</div></div>
  <div class="absolute left-0 right-0 bottom-8 flex justify-center gap-5 text-zinc-300 text-[11px] font-bold"><span class="flex items-center gap-1.5">${I('Heart', 15)}48</span><span class="flex items-center gap-1.5">${I('Download', 15)}Save</span><span class="flex items-center gap-1.5">${I('Share', 15)}Share</span></div>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1520px]"><div class="text-[26px] font-black">Comments drawer · round 1</div>
<div class="text-[14px] text-zinc-400 mt-1 mb-7 max-w-[1200px]">Today’s layout stays exactly as it is (header, 26 px faces, the handle pill, 12.5 px text, the levels sliding sideways, the composer). What changes: what a reply can show, the order of its buttons, and its ⋯ menu.</div>

<div class="text-[19px] font-black mb-1">1 · Photos and videos in a reply</div>
<div class="text-[12.5px] text-zinc-400 mb-3 max-w-[1250px]">With text: the photo is a 56 px thumbnail on the right of the text (“1/3” when there are several, ▶ on a video, “ALT” when it has a description). Without text: bigger. A and B differ only there — <b class="text-zinc-200">A</b> centres it (your idea), <b class="text-zinc-200">B</b> lines it up with the text, under the name. Several photos without text: a small row of the photos. A tap opens the viewer.</div>
<div class="flex gap-[26px] flex-wrap">
  ${phone(drawer(mediaReplies('center')), 'A · Photo-only replies centred', 1010)}
  ${phone(drawer(mediaReplies('left')), 'B · Lined up with the text', 1010)}
  ${phone(drawer(others, { composer: composerWithPhoto }).replace(/<span class="p-2 text-yellow-400">/, `<span class="p-2 pr-0 text-zinc-400">${I('ImagePlus', 21)}</span><span class="p-2 pl-1 text-yellow-400">`), 'Everything else Bluesky allows · ✦ suggestions', 1010)}
  <div class="w-[340px] text-[12px] text-zinc-300 leading-relaxed pt-6">
    <div class="font-black text-white text-[13px] mb-2">In the third phone</div>
    <ul class="list-disc pl-4 space-y-1.5 text-zinc-400">
      <li><b class="text-zinc-200">Link card</b>: a link with a preview shows as a small card (picture, title, site).</li>
      <li><b class="text-zinc-200">Quoted post</b>: a small card with its author, 2 lines and its picture; a tap opens it.</li>
      <li><b class="text-zinc-200">GIF</b>: plays by itself, muted, with a “GIF” tag.</li>
      <li><b class="text-zinc-200">Content warning</b>: a photo Bluesky labels (adult, graphic) is blurred until tapped, following your Settings.</li>
      <li>✦ <b class="text-zinc-200">“Author”</b> tag next to the name when the post’s author replies.</li>
      <li>✦ <b class="text-zinc-200">Muted accounts</b>: their reply folds into one line with “Show”.</li>
      <li>✦ <b class="text-zinc-200">Replies the author hid</b> (Bluesky lets the author of a post hide replies for everyone) go at the end, folded.</li>
      <li>✦ <b class="text-zinc-200">Reply with a photo</b>: a photo button next to the emoji; the photo appears above the field with “+ALT” to describe it (up to 4 photos, or one video).</li>
    </ul>
    <div class="font-black text-white text-[13px] mt-5 mb-2">Other suggestions</div>
    <ul class="list-disc pl-4 space-y-1.5 text-zinc-400">
      <li>✦ <b class="text-zinc-200">Double tap</b> a reply = like (like posts in the feed); <b class="text-zinc-200">long press</b> = its ⋯ menu.</li>
      <li>✦ The ⋯ menu shows the reply it belongs to on top, so it’s clear which one you’re acting on.</li>
      <li>✦ Times short (“2h”, not “10m ago”), like the rest of the app.</li>
    </ul>
  </div>
</div>

<div class="mt-12 text-[19px] font-black mb-1">2 · The buttons of a reply</div>
<div class="text-[12.5px] text-zinc-400 mb-3">Your order, left to right: number of likes · ♥ · 💬 (no number: the “View n replies” line below already says it) · ⋯.</div>
${beforeAfter}

<div class="mt-12 text-[19px] font-black mb-1">3 · The ⋯ menu of a reply — every option works and comes from Bluesky</div>
<div class="text-[12.5px] text-zinc-400 mb-3 max-w-[1250px]">The post menu’s look (the same glass, tiles and rows). It changes with whose reply it is. Gone: “Mute conversation” (the same as Mute thread), “Copy link” as its own tile (inside Share, as a bsky.app link), and the made-up actions that only showed a message (Mute words, Hide reply, Add to list now really work).</div>
<div class="flex gap-[26px] flex-wrap">
  ${phone(menuOthers, 'Someone’s reply')}
  ${phone(menuOnMyPost, 'Someone’s reply on MY post')}
  ${phone(menuMine, 'My own reply')}
  <div class="w-[340px] text-[12px] text-zinc-400 leading-relaxed pt-6">
    <div class="font-black text-white text-[13px] mb-2">What each one does</div>
    <ul class="list-disc pl-4 space-y-1.5">
      <li><b class="text-zinc-200">Save</b>: Bluesky’s bookmarks (the Library’s Saved tab).</li>
      <li><b class="text-zinc-200">Translate · Copy text · Share</b>: like on posts; Share opens the Share drawer with the reply.</li>
      <li><b class="text-zinc-200">Mute this thread</b>: no more notifications from the whole conversation.</li>
      <li><b class="text-zinc-200">Mute words & tags</b>: opens that page of Settings.</li>
      <li><b class="text-zinc-200">Hide reply for me</b>: only you stop seeing it (the same list as Hide post; Settings can bring it back).</li>
      <li><b class="text-zinc-200">Hide reply for everyone</b>: only on <i>your</i> posts — Bluesky moves it under “hidden replies” for everybody.</li>
      <li><b class="text-zinc-200">Follow / Following</b>: shows the real state.</li>
      <li><b class="text-zinc-200">Add to a list</b>: your lists of accounts, tick the ones you want.</li>
      <li><b class="text-zinc-200">Mute / Block / Report</b>: the account and the report drawer, as today.</li>
      <li><b class="text-zinc-200">My reply</b>: Allow quote posts (on/off) and Delete (asks first). Bluesky doesn’t let you edit posts.</li>
    </ul>
  </div>
</div>

<div class="mt-12 text-[19px] font-black mb-1">4 · Tapping a photo</div>
<div class="text-[12.5px] text-zinc-400 mb-3">The viewer you have today (pinch / double tap to zoom), plus: swipe between the reply’s photos, “1 / 3”, and the ALT description under the photo when it has one.</div>
${phone(viewer, 'Photo viewer', 720)}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1580, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-1.png'), fullPage: true });
  await browser.close();
})();
