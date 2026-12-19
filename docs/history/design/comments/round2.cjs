// Comments drawer, round 2 (owner 2026-12-08) — helpers from round1.cjs; see the round 2 notes below.
// Run: node docs/history/design/comments/round2.cjs → options-2.png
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

// ---- Round 2 (owner 2026-12-08): B for photo-only replies + everything from the third phone; the handle
// pills exactly as today (UserHandle "comment": scaled 0.8, a public server split off in green, a blue check
// segment on custom domains); "View n replies" as today, with a small arrow in its colour coming out of the
// reply and pointing at it; menu without Follow / Add to list; my reply: Pin to profile + Edit interaction settings.

const PUBLIC = ['bsky.social'];
/** Today's UserHandle pill, variant "comment", inside CommentItem's `scale-[0.8] origin-left`. */
const realPill = (h) => {
  const server = PUBLIC.find((s) => h.endsWith(s));
  const text = 'text-[11px] font-bold leading-none tracking-wide text-white pb-px';
  const check = `<div class="h-full px-1.5 bg-blue-600 flex items-center justify-center"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" class="text-white"><path d="M20 6L9 17l-5-5"/></svg></div>`;
  const inner = server
    ? `<div class="pl-2.5 pr-1.5 h-full flex items-center"><span class="${text}">${h.replace('.' + server, '')}</span></div><div class="h-full w-px bg-white/10"></div><div class="pl-1.5 pr-2.5 h-full flex items-center"><span class="text-[11px] font-bold leading-none tracking-wide text-emerald-400 pb-px">${server}</span></div>`
    : `<div class="pl-2.5 pr-2.5 h-full flex items-center"><span class="${text}">${h}</span></div>${check}`;
  return `<div class="scale-[0.8] origin-left flex-shrink-0"><div class="h-[22px] inline-flex items-center rounded-full border bg-black/60 border-white/10 shadow-sm overflow-hidden">${inner}</div></div>`;
};

/** "View n replies" as today (blue, 9.5 px, black, uppercase) with the chosen arrow. */
const VIEW = (n) => `<span class="text-[9.5px] font-black uppercase tracking-tight text-blue-500">View ${n} ${n === 1 ? 'reply' : 'replies'}</span>`;
const viewToday = (n) => `<div class="mt-1 mb-1 flex items-center gap-2"><div class="w-4 h-px bg-blue-900"></div>${VIEW(n)}</div>`;
// A · a curve out of the photo: down from under the face, round corner, arrowhead at the words.
// B · the same curve, thinner, and an open chevron instead of a filled head.
// C · no line from the photo: a small ↳ arrow right before the words, where today's dash is.
const head = (style) => style === 'A'
  ? `<svg width="6" height="8" viewBox="0 0 6 8" class="absolute -right-[5px] -bottom-[4.25px] text-blue-500"><path d="M0 0 L6 4 L0 8 Z" fill="currentColor"/></svg>`
  : `<svg width="6" height="8" viewBox="0 0 6 8" class="absolute -right-[4px] -bottom-[4.25px] text-blue-500"><path d="M1 1 L5 4 L1 7" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const curve = (style) => `<div class="flex-1 w-full relative min-h-[14px]"><div class="absolute left-[12.5px] top-1 bottom-[8px] w-[15px] ${style === 'A' ? 'border-l-[1.5px] border-b-[1.5px]' : 'border-l border-b'} border-blue-500/70 rounded-bl-[9px]">${head(style)}</div></div>`;
const viewLink = (n, style) => style === 'today' ? viewToday(n) : style === 'C'
  ? `<div class="mt-1 mb-1 flex items-center gap-1 h-[14px]"><span class="text-blue-500">${I('CornerDownRight', 12, 2.25)}</span>${VIEW(n)}</div>`
  : `<div class="mt-1 mb-1 flex items-center h-[14px]">${VIEW(n)}</div>`;

/** One reply, today's CommentItem with round 2's changes. */
const reply2 = ({ av, h, time, text, likes = 0, liked, media = '', right = '', after = '', op, view, arrow = 'A' }) => `<div class="relative flex gap-2 pt-1 pb-1">
  <div class="relative z-10 flex flex-col items-center flex-shrink-0">${face(av)}${view && (arrow === 'A' || arrow === 'B') ? curve(arrow) : ''}</div>
  <div class="relative flex-1 min-w-0">
    <div class="flex items-center justify-between h-5 mb-1"><div class="flex items-center min-w-0">${realPill(h)}${op ? '<span class="-ml-[14px] mr-[22px] text-[8px] font-black uppercase tracking-wide text-blue-400 bg-blue-500/15 rounded px-1 py-px">Author</span>' : ''}<span class="text-[9px] text-zinc-600 font-bold whitespace-nowrap pt-px -ml-[18px]">${time}</span></div>${actions(likes, liked)}</div>
    ${text ? `<div class="flex gap-2.5 items-start mt-0.5 mb-1 pr-1"><div class="text-zinc-300 leading-snug text-[12.5px] flex-1">${text}</div>${right}</div>` : ''}
    ${media}${after}${view ? viewLink(view, arrow) : ''}
  </div></div>`;

const list1 = (arrow = 'A') => [
  reply2({ av: AV.lucia, h: 'lucia.bsky.social', time: '2h', likes: 12, text: 'Golden hour at the port today 🦒 the cranes looked like giraffes', right: thumb(PH.port, { alt: true }), view: 3, arrow }),
  reply2({ av: AV.bob, h: 'bob.rivera.dev', time: '2h', likes: 31, op: true, text: 'Thanks everyone! Full set is on my site 👇', after: linkCard('bobrivera.dev', 'Harbour at golden hour — 24 photos', PH.port), view: 1, arrow }),
  reply2({ av: AV.sky, h: 'skywatch.bsky.social', time: '4h', likes: 230, media: bigMedia(PH.dog, { mode: 'left', w: 180, h: 200 }) }),
  reply2({ av: AV.sofi, h: 'sofi.bsky.social', time: '5h', likes: 7, text: 'Storm rolling over the river ⛈️', right: thumb(PH.storm, { video: true }), view: 12, arrow }),
  reply2({ av: AV.mateo, h: 'mateo.ar', time: '1d', likes: 3, media: strip([PH.port, PH.leaf, PH.storm], 'left') }),
].join('');
const list2 = [
  reply2({ av: AV.lucia, h: 'lucia.bsky.social', time: '2h', likes: 5, text: 'Same spot, ten years ago:', after: quote(AV.sky, 'Sky Watch', 'The old harbour before the new cranes went up. Nobody remembers it like this.', PH.storm) }),
  reply2({ av: AV.sofi, h: 'sofi.bsky.social', time: '3h', likes: 64, liked: true, text: 'me looking at this photo', right: thumb(PH.gif, { gif: true }), view: 2 }),
  reply2({ av: AV.bob, h: 'bob.rivera.dev', time: '6h', likes: 19, op: true, media: bigMedia(PH.sea, { mode: 'left', video: true, w: 200, h: 112, dur: '0:32' }) }),
  reply2({ av: AV.mateo, h: 'mateo.ar', time: '1d', likes: 2, text: 'Not for everyone, but here’s the injury from the shoot 😅', right: thumb(PH.dog, { warn: true }) }),
  `<div class="flex items-center gap-2 py-1.5 pl-[34px] text-[10.5px] text-zinc-500">${I('EyeOff', 12)}Reply from an account you muted<span class="ml-auto text-blue-400 font-bold">Show</span></div>`,
  `<div class="mt-1 flex items-center gap-2 text-zinc-600"><div class="flex-1 h-px bg-zinc-800"></div><span class="text-[9px] font-black uppercase tracking-[0.18em] flex items-center gap-1.5">${I('EyeOff', 10)}2 replies hidden by the author</span>${I('ChevronDown', 10)}<div class="flex-1 h-px bg-zinc-800"></div></div>`,
].join('');
const withPhotoButton = (s) => s.replace(/<span class="p-2 text-yellow-400">/, `<span class="p-2 pr-0 text-zinc-400">${I('ImagePlus', 21)}</span><span class="p-2 pl-1 text-yellow-400">`);

// Close-ups of the arrow (×2): today, A, B, C — the same reply.
const closeReply = (arrow) => reply2({ av: AV.lucia, h: 'lucia.bsky.social', time: '2h', likes: 12, text: 'Golden hour at the port today 🦒 the cranes looked like giraffes', right: thumb(PH.port), view: 3, arrow });
const closeUp = (arrow, label, note) => `<div class="w-[350px]"><div class="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1.5">${label}</div>
  <div class="bg-[#121212] rounded-2xl px-3 py-2 border border-white/10 overflow-hidden" style="zoom:1.0"><div style="width:310px">${closeReply(arrow)}</div></div>
  <div class="text-[11.5px] text-zinc-400 mt-2 leading-snug">${note}</div></div>`;
const big = (arrow) => `<div class="bg-[#121212] rounded-2xl px-3 py-2 border border-white/10 overflow-hidden"><div style="zoom:1.55;width:310px">${closeReply(arrow)}</div></div>`;

// Menus.
const behind2 = drawer(list1());
const ROW_MUTE_CONVO = row('BellOff', 'Mute conversation', { sub: 'No notifications from this thread' });
const menuOthers2 = menu([
  previewOf(AV.lucia, 'lucia.bsky.social', 'Golden hour at the port today 🦒 the cranes looked like…', PH.port),
  `<div class="grid grid-cols-4 gap-1.5">${tile('Bookmark', 'Save')}${tile('Languages', 'Translate')}${tile('Clipboard', 'Copy text')}${tile('Share', 'Share')}</div>`,
  rows(ROW_MUTE_CONVO, row('ListFilter', 'Mute words & tags'), row('EyeOff', 'Hide reply for me')),
  rows(row('VolumeX', `Mute ${handle('lucia.bsky.social')}`), row('UserX', `Block ${handle('lucia.bsky.social')}`, { danger: true }), row('Flag', 'Report reply', { danger: true })),
].join(''), behind2);
const menuOnMyPost2 = menu([
  previewOf(AV.mateo, 'mateo.ar', 'Not for everyone, but here’s the injury from the shoot 😅'),
  `<div class="grid grid-cols-4 gap-1.5">${tile('Bookmark', 'Saved', true)}${tile('Languages', 'Translate')}${tile('Clipboard', 'Copy text')}${tile('Share', 'Share')}</div>`,
  `<div class="rounded-xl border border-blue-400/20 bg-blue-500/[0.07] overflow-hidden">${row('MessageSquareOff', 'Hide reply for everyone', { sub: 'Your post: it moves to “Hidden replies” for all' })}</div>`,
  rows(ROW_MUTE_CONVO, row('ListFilter', 'Mute words & tags'), row('EyeOff', 'Hide reply for me')),
  rows(row('VolumeX', `Mute ${handle('mateo.ar')}`), row('UserX', `Block ${handle('mateo.ar')}`, { danger: true }), row('Flag', 'Report reply', { danger: true })),
].join(''), behind2);
const menuMine2 = menu([
  previewOf(AV.me, 'alice.bsky.social', 'Three from my walk this morning, the fog was unreal.', PH.leaf),
  `<div class="grid grid-cols-4 gap-1.5">${tile('Bookmark', 'Save')}${tile('Languages', 'Translate')}${tile('Clipboard', 'Copy text')}${tile('Share', 'Share')}</div>`,
  rows(row('Pin', 'Pin to profile', { sub: 'It shows first on your profile' }), row('SlidersHorizontal', 'Edit interaction settings', { sub: 'Who can quote this reply' }), ROW_MUTE_CONVO),
  rows(row('Trash2', 'Delete reply', { danger: true, sub: 'Asks first' })),
].join(''), behind2);

// "Edit interaction settings": a view of the same sheet (like Share's sub views: ← title ×).
const seg = (opts, chosen) => `<div class="flex gap-1 p-1 rounded-xl bg-black/70 border border-white/5">${opts.map(([ic, name], i) => i === chosen
  ? `<div class="flex-[2.2] h-9 rounded-lg bg-white text-black flex items-center justify-center gap-1.5 text-[11.5px] font-bold">${I(ic, 15, 2.25)}${name}</div>`
  : `<div class="flex-1 h-9 rounded-lg flex items-center justify-center text-zinc-500">${I(ic, 15)}</div>`).join('')}</div>`;
const interaction = (onRoot) => menu(`<div class="flex items-center justify-between px-1 -mt-1"><span class="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-zinc-300">${I('ArrowLeft', 16)}</span><span class="text-[13px] font-bold">Interaction settings</span><span class="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-zinc-300">${I('X', 15)}</span></div>
  ${previewOf(AV.me, 'alice.bsky.social', onRoot ? 'Golden hour at the port today 🦒' : 'Three from my walk this morning, the fog was unreal.', onRoot ? PH.port : PH.leaf)}
  <div class="bg-white/5 rounded-xl border border-white/5 p-3">
    <div class="flex items-center gap-2 text-[12.5px] font-bold">${I('MessageSquare', 15, 2, 'text-zinc-500')}Who can reply</div>
    ${onRoot ? `<div class="mt-2.5">${seg([['Globe', 'Everyone'], ['UserCheck', 'Followed'], ['AtSign', 'Mentioned'], ['Ban', 'Nobody']], 0)}</div><div class="text-[10.5px] text-zinc-500 mt-2">Anyone on Bluesky can reply.</div>`
      : `<div class="mt-2 flex items-start gap-2 text-[11px] text-zinc-400 leading-snug">${I('Lock', 13, 2, 'text-zinc-500 mt-px flex-shrink-0')}<span>Chosen by <b class="text-zinc-200">@lucia.bsky.social</b> for the whole conversation: <b class="text-zinc-200">Everyone</b>. Only the author of the first post can change it.</span></div>`}
  </div>
  <div class="bg-white/5 rounded-xl border border-white/5 p-3">
    <div class="flex items-center gap-2 text-[12.5px] font-bold">${I('Quote', 15, 2, 'text-zinc-500')}Quote posts</div>
    <div class="mt-2.5">${seg([['Check', 'Allow'], ['Ban', 'Don’t allow']], 0)}</div>
    <div class="text-[10.5px] text-zinc-500 mt-2">Anyone can quote this ${onRoot ? 'post' : 'reply'}. Quotes already made stay, but you can detach them.</div>
  </div>`, behind2);

const html2 = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1520px]"><div class="text-[26px] font-black">Comments drawer · round 2</div>
<div class="text-[14px] text-zinc-400 mt-1 mb-7 max-w-[1250px]">B for replies with only a photo or video (lined up with the text), everything from the third phone, the new buttons. The handle pills are today’s exactly (the server in green, the blue check on custom domains). “View n replies” stays as it was, with a small arrow in its colour.</div>

<div class="text-[19px] font-black mb-1">1 · The arrow to “View n replies”</div>
<div class="text-[12.5px] text-zinc-400 mb-3 max-w-[1250px]">Same blue as the words. Today on the left; three ways for the arrow. Below, the same bigger.</div>
<div class="flex gap-[22px]">
  ${closeUp('today', 'Today', 'A short dark dash before the words.')}
  ${closeUp('A', 'A · Curve from the photo', 'A line comes down from under the photo, turns with a round corner and ends in a small filled arrowhead at the words.')}
  ${closeUp('B', 'B · Thin curve + chevron', 'The same path, thinner, ending in an open chevron ›. Lighter.')}
  ${closeUp('C', 'C · Small ↳ next to the words', 'No line from the photo: a ↳ arrow takes the dash’s place.')}
</div>
<div class="flex gap-[22px] mt-5">${['A', 'B', 'C'].map((a) => `<div><div class="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1.5">${a} · bigger</div>${big(a)}</div>`).join('')}</div>

<div class="mt-12 text-[19px] font-black mb-1">2 · The drawer</div>
<div class="text-[12.5px] text-zinc-400 mb-3 max-w-[1250px]">Two screens of the same drawer, with arrow A. Photos on the right of the text; a reply that is only a photo or video shows it bigger, lined up with the text (B); several photos as a small row. Tapping any of them opens today’s viewer.</div>
<div class="flex gap-[26px] flex-wrap">
  ${phone(drawer(list1('A')), 'Drawer · photos and videos', 900)}
  ${phone(withPhotoButton(drawer(list2, { composer: composerWithPhoto })), 'Drawer · quotes, GIF, warnings, hidden', 900)}
  ${phone(drawer(list1('B')), 'The same with arrow B', 900)}
  ${phone(drawer(list1('C')), 'The same with arrow C', 900)}
</div>

<div class="mt-12 text-[19px] font-black mb-1">3 · The ⋯ menu</div>
<div class="text-[12.5px] text-zinc-400 mb-3 max-w-[1250px]">Without Follow / Add to list. <b class="text-zinc-200">“Mute conversation”</b> is there: in Bluesky muting a conversation and muting a thread are the same thing (one option, <i>mute thread</i>), so it’s one row with that name. On my own reply: <b class="text-zinc-200">Pin to profile</b> and <b class="text-zinc-200">Edit interaction settings</b>.</div>
<div class="flex gap-[26px] flex-wrap">
  ${phone(menuOthers2, 'Someone’s reply', 780)}
  ${phone(menuOnMyPost2, 'Someone’s reply on MY post', 780)}
  ${phone(menuMine2, 'My own reply', 780)}
  ${phone(interaction(false), 'My reply → Edit interaction settings', 780)}
</div>
<div class="text-[12.5px] text-zinc-400 mt-4 max-w-[1250px] leading-relaxed"><b class="text-zinc-200">Why “Who can reply” is locked on a reply:</b> Bluesky sets who can reply for the <i>whole conversation</i>, and only the author of the first post chooses it. A reply can choose only who may quote it. On my own first post (the post menu) both can be changed — like this:</div>
<div class="flex gap-[26px] mt-3">${phone(interaction(true), 'My own post → Interaction settings (for comparison)', 780)}</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1580, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html2, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-2.png'), fullPage: true });
  await browser.close();
})();
