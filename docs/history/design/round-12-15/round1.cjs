// Owner's list of 2026-12-15, the design parts. Five mockups:
//  chat-glow.png      — a chat's background from both people's profile glows, each from a corner
//  profile-glow.png   — the profile glow reaching lower (into the grid) and never resizing with the description
//  replies.png        — the profile's Replies tab in the comments drawer's layout (counts top right)
//  carousel.png       — where a carousel says it has more pictures, when the post is open
//  links-pinned.png   — the Links drawer: what is in the description first, as "pinned"
// Run: node docs/history/design/round-12-15/round1.cjs
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const { chromium } = require('playwright');

const W = 390, H = 844;
const PH = {
  sea: 'radial-gradient(40% 18% at 70% 30%, #fff7d6 0%, transparent 70%), linear-gradient(180deg, #9ad7f5 0%, #5fb6e3 38%, #1479b8 40%, #0b5a8c 62%, #e9d6a6 63%, #d8bd85 100%)',
  sunset: 'radial-gradient(14% 9% at 50% 52%, #fff2c2, #ffb347 60%, transparent 100%), linear-gradient(180deg, #2b1b4d 0%, #8a3a7a 28%, #ff6f61 48%, #ffb26b 55%, #3a1f3d 57%, #1d0f24 100%)',
  forest: 'linear-gradient(180deg, #d9f2e4 0%, #9fd4b5 22%, transparent 23%), repeating-linear-gradient(90deg, #14532d 0 22px, #166534 22px 30px, #0f3d22 30px 46px), linear-gradient(#14532d, #052e16)',
  night: 'radial-gradient(3px 3px at 20% 60%, #fde68a, transparent), radial-gradient(3px 3px at 60% 70%, #fde68a, transparent), linear-gradient(180deg, #0b1026 0%, #1e1b4b 45%, #312e81 60%, #111827 61%, #f59e0b 92%, #78350f 100%)',
  flowers: 'radial-gradient(18% 14% at 30% 40%, #f472b6, transparent 70%), radial-gradient(16% 12% at 70% 55%, #fb7185, transparent 70%), radial-gradient(14% 11% at 45% 75%, #facc15, transparent 70%), linear-gradient(180deg, #bbf7d0, #4ade80 55%, #166534)',
  desert: 'radial-gradient(10% 7% at 75% 22%, #fffbe6, transparent 70%), linear-gradient(180deg, #fde4c3 0%, #f9c58d 35%, #e8935a 55%, #c2410c 56%, #9a3412 80%, #7c2d12 100%)',
};
// Lucía (the other person): warm pinks / oranges. Me (Alice): cool teal / blue / green.
const LUCIA = 'radial-gradient(28% 30% at 50% 42%, #f6c1a0 0%, #e79a72 60%, transparent 62%), radial-gradient(45% 30% at 50% 100%, #f97316 0%, #ea580c 60%, transparent 62%), radial-gradient(circle at 30% 20%, #f472b6, #db2777 45%, #7c2d12 85%)';
const ME = 'radial-gradient(28% 30% at 50% 42%, #e0c3a8 0%, #b98a6a 60%, transparent 62%), radial-gradient(45% 30% at 50% 100%, #0ea5e9 0%, #0369a1 60%, transparent 62%), radial-gradient(circle at 30% 20%, #34d399, #0d9488 45%, #1e3a8a 85%)';
const BOB = 'radial-gradient(28% 30% at 50% 42%, #f6c1a0 0%, #e79a72 60%, transparent 62%), radial-gradient(45% 30% at 50% 100%, #7c3aed 0%, #6d28d9 60%, transparent 62%), radial-gradient(circle at 30% 20%, #f472b6, #db2777 45%, #0e7490 85%)';

const svg = (d, s = 12, extra = '') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const I = {
  msg: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  more: '<circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/><circle cx="5" cy="12" r="1.2" fill="currentColor"/>',
  menu: '<line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  plus: '<path d="M5 12h14M12 5v14"/>', smile: '<circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" x2="9.01" y1="9" y2="9"/><line x1="15" x2="15.01" y1="9" y2="9"/>',
  up: '<path d="m5 12 7-7 7 7M12 19V5"/>',
  repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
  layers: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  at: '<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>',
  hash: '<line x1="4" x2="20" y1="9" y2="9"/><line x1="4" x2="20" y1="15" y2="15"/><line x1="10" x2="8" y1="3" y2="21"/><line x1="16" x2="14" y1="3" y2="21"/>',
  ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  chev: '<path d="m9 18 6-6-6-6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  newspaper: '<path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8M15 18h-5M10 6h8v4h-8V6Z"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
};
const round = (inner, x, top = 7, size = 40) => `<div class="absolute rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 flex items-center justify-center text-white" style="left:${x}px;top:${top}px;width:${size}px;height:${size}px">${inner}</div>`;
const handlePill = (h, s = 11) => `<span class="inline-flex items-stretch h-[22px] rounded-full overflow-hidden border border-white/15 bg-black/60"><span class="px-2 flex items-center font-bold text-white" style="font-size:${s}px">${h}</span><span class="w-[22px] flex items-center justify-center bg-blue-500 text-white">${svg(I.check, 10)}</span></span>`;
const dock = (active = 4) => `<div class="absolute inset-x-0 bottom-0 h-14 bg-black z-20 flex items-center justify-around text-white/80 text-[18px]">${['⌂', '◎', '+', '◌', '●'].map((c, i) => i === 2 ? `<span class="w-12 h-9 rounded-xl bg-white text-black flex items-center justify-center font-black">+</span>` : `<span class="w-12 h-10 rounded-xl flex items-center justify-center ${i === active ? 'bg-white/10 text-white' : ''}">${c}</span>`).join('')}</div>`;
const phone = (inner, label, sub, h = H) => `<div style="width:${W}px"><div class="text-[12px] font-black uppercase tracking-widest text-zinc-200">${label}</div><div class="text-[12px] text-zinc-500 mb-2 leading-tight min-h-[46px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${h}px">${inner}</div></div>`;
const page = (title, sub, phones) => `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 inline-block"><div class="text-[26px] font-black">${title}</div>
<div class="text-[14px] text-zinc-400 mt-1 mb-6 max-w-[1600px] leading-snug">${sub}</div>
<div class="flex gap-7 items-start">${phones.join('')}</div></body></html>`;
const note = (text, style) => `<div class="absolute z-40 text-[10px] font-bold text-amber-300 leading-tight" style="${style}">${text}</div>`;

// A picture blurred down to its colours (as the profile glow does), as a soft patch.
const patch = (bg, { x, y, w, h, blur = 30, op = 1 }) => `<div class="absolute rounded-[50%]" style="left:${x - w / 2}%;top:${y - h / 2}%;width:${w}%;height:${h}%;filter:blur(${blur}px) saturate(1.5);background:${bg};opacity:${op}"></div>`;

// ── 1 · Chat glow ────────────────────────────────────────────────────────────────────────────────────────────
const GRADIENT = 'linear-gradient(135deg, #3b82f6, #7c3aed)';
const GLOW_TODAY = 'radial-gradient(90% 55% at 15% 0%, rgba(59,130,246,.38), transparent 70%), radial-gradient(90% 55% at 90% 100%, rgba(124,58,237,.38), transparent 70%), #050507';
/** A profile's glow, coming out of one corner: its pictures (photo + first posts) as patches piled in that corner,
 *  fading out in a quarter circle. corner: 'tl' | 'tr' | 'bl' | 'br'. */
const cornerGlow = (pics, corner, { reach = 70, op = 0.8 } = {}) => {
  const top = corner[0] === 't', left = corner[1] === 'l';
  const at = `${left ? 0 : 100}% ${top ? 0 : 100}%`;
  const spots = [[10, 8, 60, 36], [36, 4, 46, 26], [6, 28, 40, 30], [30, 22, 38, 26]];
  const place = ([x, y, w, h]) => ({ x: left ? x : 100 - x, y: top ? y : 100 - y, w, h });
  return `<div class="absolute inset-0" style="opacity:${op};-webkit-mask-image:radial-gradient(${reach + 30}% ${reach * 0.55}% at ${at}, black 20%, transparent 100%)">
    ${spots.map((s, i) => patch(pics[i % pics.length], place(s))).join('')}</div>`;
};
const ROSE = 'radial-gradient(circle at 40% 40%, #fb7185, #be123c 60%, #4c0519)';
const LUCIA_PICS = [LUCIA, PH.sunset, PH.desert, ROSE];
const ME_PICS = [ME, PH.sea, PH.forest, PH.night];
const ringStyle = (bg) => `position:absolute;inset:0;border-radius:inherit;padding:1.5px;background:${bg};-webkit-mask:linear-gradient(#000 0 0) content-box,linear-gradient(#000 0 0);-webkit-mask-composite:xor;mask-composite:exclude`;
const theirs = (t, ring = GRADIENT) => `<div class="flex"><div class="relative max-w-[75%] px-3.5 py-2 rounded-[20px] rounded-bl-[6px] bg-white/[0.06] backdrop-blur text-[14px] leading-snug"><span style="${ringStyle(ring)}"></span>${t}</div></div>`;
const mine = (t, fill = GRADIENT) => `<div class="flex justify-end"><div class="max-w-[75%] px-3.5 py-2 rounded-[20px] rounded-br-[6px] text-[14px] leading-snug text-white" style="background:${fill}">${t}</div></div>`;
const time = (t, right) => `<div class="text-[10px] text-zinc-500 ${right ? 'text-right' : ''} px-1">${t}</div>`;
const chat = (bg, { ring, fill } = {}) => `${bg}
  <div class="absolute top-0 inset-x-0 h-[64px] z-10 bg-gradient-to-b from-black/75 to-transparent"></div>
  ${round(svg(I.menu, 18), 12)}${round(svg(I.back, 20), 60)}
  <div class="absolute z-20 top-[7px] left-[108px] h-10 pl-1 pr-4 rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 flex items-center gap-2"><div class="w-8 h-8 rounded-full" style="background:${LUCIA}"></div><div><div class="text-[13px] font-bold leading-tight">Lucía Fernández</div><div class="text-[10px] text-zinc-400 leading-tight">@lucia.mock.test</div></div></div>
  ${round(svg(I.bell, 18), W - 52)}
  <div class="absolute inset-x-0 top-[70px] px-3 flex flex-col gap-1.5 z-10">
    <div class="mx-auto text-[10px] font-bold text-zinc-400 px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 mb-1">Today</div>
    ${theirs('Holaa! cómo va?', ring)}${time('11:20 AM')}
    ${mine('Bien! recién llego de viaje', fill)}${mine('vos?', fill)}${time('11:22 AM', true)}
    ${theirs('Todo tranqui. ¿Viste el video que te mandé? 😂', ring)}
    <div class="w-[150px] h-[200px] rounded-[18px] overflow-hidden relative border border-white/10" style="background:${PH.night}"><div class="absolute bottom-0 inset-x-0 p-2.5 bg-gradient-to-t from-black/85 to-transparent text-[11px] font-bold">Cine Club<div class="font-normal text-zinc-300">The longest single take of the year</div></div></div>${time('11:55 AM')}
    ${mine('jajaja sí, lo vi tres veces', fill)}${time('11:56 AM', true)}
    ${theirs('Es buenísimo', ring)}${time('11:57 AM')}
  </div>
  <div class="absolute z-20 inset-x-3 bottom-[66px] h-12 rounded-full bg-white/[0.06] backdrop-blur-xl border border-white/10 flex items-center gap-3 px-1.5 text-zinc-300">
    <span class="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center">${svg(I.plus, 18)}</span>${svg(I.smile, 20)}<span class="flex-1 text-zinc-500 text-[14px]">Message...</span><span class="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-zinc-500">${svg(I.up, 18)}</span></div>
  ${dock(3)}`;
const bgToday = `<div class="absolute inset-0" style="background:${GLOW_TODAY}"></div>`;
const bgCorners = (peerCorner, meCorner) => `<div class="absolute inset-0 bg-[#050507]">${cornerGlow(LUCIA_PICS, peerCorner)}<div class="absolute inset-x-0 top-0" style="bottom:56px">${cornerGlow(ME_PICS, meCorner, { reach: 80, op: 0.9 })}</div></div>`;
const LUCIA_TONE = 'linear-gradient(135deg, #f97316, #db2777)';
const ME_TONE = 'linear-gradient(135deg, #0d9488, #2563eb)';
const chatPage = page('Messages · a chat\'s background from both people\'s glows',
  'Today every chat has the same blue and violet glow, swept across the top and the bottom. Proposal: the person I talk to brings their profile glow (their photo + their first posts with a picture, blurred down to colours, like on their profile) out of the top corner, and mine comes out of the bottom corner. Each chat then looks different, and each half belongs to one person.',
  [phone(chat(bgToday), 'Today', 'The same blue + violet in every chat, swept horizontally (top and bottom)'),
   phone(chat(bgCorners('tl', 'br')), 'M1 · Their glow top left, mine bottom right', 'Each glow on the side of that person\'s messages (theirs on the left, mine on the right). Bubbles as today'),
   phone(chat(bgCorners('tr', 'bl')), 'M2 · Their glow top right, mine bottom left', 'The opposite corners: the glows sit behind the other person\'s messages, more mixed. Bubbles as today'),
   phone(chat(bgCorners('tl', 'br'), { ring: LUCIA_TONE, fill: ME_TONE }), 'M3 · M1 + bubbles in each profile\'s colour', 'Also my bubbles in my profile\'s colour and the ring of theirs in theirs (the colour read from each photo)')]);

// ── 2 · Profile glow ─────────────────────────────────────────────────────────────────────────────────────────
const SHORT_BIO = 'Street photography in Buenos Aires.';
const LONG_BIO = 'Street photography in Buenos Aires. Prints at bobrivera.com · #filmphotography<br>Workshops every month, DM for dates. Shooting on a Leica M6 and a Ricoh GR III.<br>Previously at La Nación. Coffee first, photos later.';
const statsBox = `<div class="flex h-12 rounded-xl bg-zinc-900/70 backdrop-blur-md border border-white/15 overflow-hidden">${[['412', 'POSTS'], ['8,902', 'FOLLOWERS'], ['311', 'FOLLOWING']].map(([n, l], i) => `<div class="flex-1 flex flex-col items-center justify-center ${i < 2 ? 'border-r border-white/10' : ''}"><b class="text-[14px] leading-tight">${n}</b><span class="text-[8px] font-bold text-gray-500">${l}</span></div>`).join('')}</div>`;
const sq = (i) => `<div class="h-8 w-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">${svg(i, 15)}</div>`;
const header = (bio) => `<div class="px-[25px]"><div class="flex gap-4"><div class="flex-1 min-w-0 flex flex-col gap-2"><h2 class="text-[22px] font-black leading-6 tracking-tight">Bob Rivera</h2>${statsBox}</div>
  <div class="w-20 h-20 rounded-full p-[2px] bg-gradient-to-tr from-white/20 to-white/5 border border-white/10"><div class="w-full h-full rounded-full" style="background:${BOB}"></div></div></div>
  <div class="flex items-center gap-2 mt-2.5">${sq(I.msg)}<div class="h-8 flex-1 rounded-xl bg-white text-black font-bold text-[12px] flex items-center justify-center">Follow</div>${sq(I.link)}${sq(I.share)}${sq(I.more)}</div>
  <p class="mt-2.5 px-0.5 text-[11.5px] text-gray-300 leading-snug font-medium">${bio}</p></div>`;
const TILES = [PH.sea, PH.sunset, PH.forest, PH.night, PH.flowers, PH.desert, PH.sea, PH.forest, PH.sunset];
const gridHtml = `<div class="grid grid-cols-3 gap-[4px] px-[6px]">${TILES.map((t) => `<div class="aspect-[3/4] rounded-[12px] overflow-hidden relative" style="background:${t}"><div class="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent opacity-40"></div></div>`).join('')}</div>`;
const glowLayer = (height, { into = 0 } = {}) => {
  const guard = into ? `-webkit-mask-image:linear-gradient(to bottom, black ${Math.round((height - into - 90) / height * 100)}%, transparent 100%)` : '-webkit-mask-image:linear-gradient(to bottom, black 92%, transparent 100%)';
  return `<div class="absolute inset-x-0 top-0" style="height:${height}px;opacity:.85;${guard}">${[
    patch(BOB, { x: 22, y: 20, w: 70, h: 60 }), patch(PH.sea, { x: 82, y: 22, w: 60, h: 70 }),
    patch(PH.sunset, { x: 62, y: 62, w: 60, h: 70 }), patch(PH.forest, { x: 22, y: 78, w: 55, h: 55 })].join('')}</div>`;
};
const profileTop = `${round(svg(I.menu, 18), 12)}${round(svg(I.back, 20), 60)}<div class="absolute z-20 top-[16px] left-1/2 -translate-x-1/2">${handlePill('bob.rivera.photo')}</div>${round(svg(I.more, 20), W - 100)}${round(svg(I.bell, 18), W - 52)}`;
// Header height by bio: short ≈ 212, long ≈ 270 (from the top of the page, with the 52 px bar + 8).
const profileShot = (bio, glow, gridTop) => `${glow}${profileTop}<div class="absolute inset-x-0 top-[60px] z-10">${header(bio)}</div><div class="absolute inset-x-0 z-10" style="top:${gridTop}px">${gridHtml}</div>${dock(4)}`;
const P_SHORT = 232, P_LONG = 298;
const profilePage = page('Profile · the glow reaches lower, and never changes size',
  'Today the glow ends just before the grid, so its size follows the description: a short bio gives a short glow, a long one a tall glow. Proposal: always the same height (420 px from the top of the profile), whatever the description, fading out over the first row of posts so it touches the grid a little.',
  [phone(profileShot(SHORT_BIO, glowLayer(P_SHORT - 8), P_SHORT), 'Today · short description', 'The glow is black just before the grid: short'),
   phone(profileShot(LONG_BIO, glowLayer(P_LONG - 8), P_LONG), 'Today · long description', 'Same profile, longer text: the glow grows with it'),
   phone(profileShot(SHORT_BIO, glowLayer(420, { into: 0 }).replace('black 92%', 'black 55%'), P_SHORT) + note('↓ fades out over the first row', `top:${P_SHORT + 120}px;right:14px`), 'New · short description', 'Fixed 420 px: it goes past the header and fades out over the first row of posts'),
   phone(profileShot(LONG_BIO, glowLayer(420, { into: 0 }).replace('black 92%', 'black 55%'), P_LONG) + note('same 420 px', `top:400px;right:14px`), 'New · long description', 'The same 420 px: the description doesn\'t move or stretch the glow; it reaches just past the grid\'s top')]);

// ── 3 · Replies tab ──────────────────────────────────────────────────────────────────────────────────────────
const av = (bg, s = 26) => `<div class="rounded-full shrink-0" style="width:${s}px;height:${s}px;background:${bg}"></div>`;
const parentToday = (name, t, text, thumb) => `<div class="flex gap-2.5"><div class="flex flex-col items-center">${av(BOB)}<span class="w-px flex-1 bg-white/15 mt-1"></span></div>
  <div class="flex-1 min-w-0 pb-2.5 flex gap-2.5"><div class="flex-1 min-w-0"><div class="text-[11.5px]"><b class="text-zinc-300">${name}</b> <span class="text-zinc-600">· ${t}</span></div><div class="text-[12px] text-zinc-500 leading-snug mt-0.5">${text}</div></div>${thumb ? `<div class="w-[46px] h-[46px] rounded-lg shrink-0" style="background:${thumb}"></div>` : ''}</div></div>`;
const replyToday = (text, c, l) => `<div class="flex gap-2.5">${av(ME)}<div class="flex-1 min-w-0"><div class="text-[11.5px]"><b class="text-white">Alice Mock</b> <span class="text-zinc-600">· 30m</span></div>
  <div class="text-[13.5px] text-white leading-snug mt-0.5">${text}</div><div class="flex items-center gap-4 mt-1.5 text-zinc-500 text-[10.5px] font-bold"><span class="flex items-center gap-1">${svg(I.msg, 12)}${c}</span><span class="flex items-center gap-1">${svg(I.heart, 12)}${l}</span></div></div></div>`;
// The comments drawer's row: photo 32, handle pill + time, on the right "3 ♡  💬  ⋯", the text under it.
const counts = (l, c) => `<div class="ml-auto flex items-center gap-3 text-zinc-400 shrink-0"><span class="flex items-center gap-1 text-[11px] font-bold text-zinc-300">${l}${svg(I.heart, 15)}</span><span class="flex items-center gap-1 text-[11px] font-bold text-zinc-300">${c ? c : ''}${svg(I.msg, 15)}</span>${svg(I.more, 15)}</div>`;
const parentNew = (h, t, text, thumb) => `<div class="flex gap-2.5"><div class="flex flex-col items-center">${av(BOB, 32)}<span class="w-px flex-1 bg-white/15 mt-1"></span></div>
  <div class="flex-1 min-w-0 pb-3"><div class="flex items-center gap-2 opacity-70"><span class="scale-[.92] origin-left">${handlePill(h, 10)}</span><span class="text-[10px] text-zinc-500 font-bold">${t}</span></div>
  <div class="flex gap-2.5 mt-1.5"><div class="flex-1 text-[12.5px] text-zinc-500 leading-snug">${text}</div>${thumb ? `<div class="w-[46px] h-[46px] rounded-lg shrink-0" style="background:${thumb}"></div>` : ''}</div></div></div>`;
const replyNew = (text, c, l) => `<div class="flex gap-2.5">${av(ME, 32)}<div class="flex-1 min-w-0"><div class="flex items-center gap-2">${handlePill('alice.mock.test', 10)}<span class="text-[10px] text-zinc-500 font-bold">30m</span>${counts(l, c)}</div>
  <div class="text-[14px] text-white leading-snug mt-1.5">${text}</div></div></div>`;
const REPLIES = [
  ['Bob Mock', 'bob.mock.test', 'Level one comment.', null, 'My answer deep in the thread.', 0, 4],
  ['Bob Mock', 'bob.mock.test', 'A portrait photo with a caption that is long enough to wrap onto a second line.', PH.flowers, 'Nice photo!', 0, 4],
  ['Lucía Fernández', 'lucia.mock.test', 'Who is coming on Saturday? Bring something to share 🙌', null, 'Count me in, I\'ll bring empanadas.', 2, 11],
];
const profileHeaderMini = `${round(svg(I.menu, 18), 12)}${round(svg(I.more, 20), W - 100)}${round(svg(I.bell, 18), W - 52)}
  <div class="absolute inset-x-0 top-[60px] px-5"><h2 class="text-[22px] font-black">Alice Mock</h2><div class="text-[11.5px] text-zinc-400 mt-1">Bio of Alice Mock. Landscapes and short videos.</div></div>
  <div class="absolute inset-x-0 top-[132px] h-11 flex items-center justify-center gap-6 border-y border-white/5 text-zinc-500 text-[12px]"><span>▦</span><span class="h-8 px-3 rounded-full bg-white text-black font-bold flex items-center gap-1.5">${svg(I.msg, 14)}Replies</span><span>▣</span><span>#</span><span>☰</span></div>`;
const repliesShot = (fresh) => `${profileHeaderMini}<div class="absolute inset-x-0 top-[180px]">${REPLIES.map(([n, h, pt, th, rt, c, l]) => `<div class="px-3 pt-3 pb-3 border-b border-white/5">${fresh ? parentNew(h, '30m', pt, th) + replyNew(rt, c, l) : parentToday(n, '30m', pt, th) + replyToday(rt, c, l)}</div>`).join('')}</div>${dock(4)}`;
const drawerRow = `<div class="absolute inset-x-0 top-[180px] px-3"><div class="text-[10px] font-black tracking-widest text-zinc-500 mb-3">THE COMMENTS DRAWER TODAY (for reference)</div>
  <div class="rounded-2xl bg-[#161616] border border-white/10 p-3 flex flex-col gap-4">
  <div class="flex gap-2.5">${av(BOB, 32)}<div class="flex-1"><div class="flex items-center gap-2">${handlePill('bob.mock.test', 10)}<span class="text-[10px] text-zinc-500 font-bold">1h</span>${counts(3, 0)}</div><div class="text-[14px] mt-1.5">The old harbour at night is something else.</div></div></div>
  <div class="flex gap-2.5">${av(ME, 32)}<div class="flex-1"><div class="flex items-center gap-2">${handlePill('alice.mock.test', 10)}<span class="text-[10px] text-zinc-500 font-bold">1h</span>${counts(3, 0)}</div><div class="text-[14px] mt-1.5">My own reply.</div></div></div></div></div>`;
const repliesPage = page('Profile · Replies tab in the comments drawer\'s layout',
  'Today a reply shows its name and time, the text, and the counts (replies, likes) underneath. Proposal: each reply looks like a comment in the comments drawer — 32 px photo, the handle pill and the time, and the likes, replies and ⋯ at the top right of the reply; the text under it. The post it answers stays above, greyed out and joined by the thin line, in the same layout (without counts).',
  [phone(repliesShot(false), 'Today', 'Name · time, text, then 💬 0  ♡ 4 underneath', 620),
   phone(`${profileHeaderMini}${drawerRow}${dock(4)}`, 'Reference · comments drawer', 'What the replies would copy: pill + time, counts and ⋯ on the right, text under it', 620),
   phone(repliesShot(true), 'R1 · Like the comments drawer', 'My reply: pill, time, ♡ 💬 ⋯ top right (⋯ = the comment menu). The post answered above, dimmed, same layout', 620)]);

// ── 4 · Carousel when the post is open ───────────────────────────────────────────────────────────────────────
const feedTop = (extra = '') => `${round(svg(I.menu, 18), 12)}
  <div class="absolute z-20 top-[7px] left-[64px] right-[64px] h-10 rounded-full bg-black/40 backdrop-blur-xl border border-white/15 flex items-center p-1 gap-1 text-[13px] font-bold"><span class="px-3 text-white/70">Following</span><span class="h-full px-3 rounded-full bg-white text-black flex items-center gap-1">Mock Photos ${svg(I.down, 10)}</span><span class="ml-auto px-2.5 text-white/70">${svg(I.zap, 16)}</span></div>
  ${round(svg(I.bell, 18), W - 52)}${extra}`;
const sideActions = `<div class="absolute z-20 right-3 bottom-[96px] flex flex-col items-center gap-3 text-white">${svg(I.more, 20)}${[['heart', '345'], ['msg', '3'], ['repeat', '12'], ['share', '']].map(([i, n]) => `<div class="flex flex-col items-center gap-1"><div class="w-11 h-11 rounded-full bg-black/40 border border-white/15 flex items-center justify-center">${svg(I[i], 19)}</div>${n ? `<span class="text-[10px] font-bold">${n}</span>` : ''}</div>`).join('')}</div>`;
const caption = (dots) => `<div class="absolute z-20 left-3 right-16 bottom-[70px]"><div class="flex items-center gap-2">${av(BOB, 34)}${handlePill('bob.mock.test')}<span class="text-[11px] text-zinc-300">3h</span></div>
  <div class="text-[13px] mt-2 flex items-center gap-2">A gallery with three images.${dots ? '<span class="flex gap-1 items-center"><span class="w-3.5 h-[5px] rounded-full bg-white/70"></span><span class="w-[5px] h-[5px] rounded-full bg-white/40"></span><span class="w-[5px] h-[5px] rounded-full bg-white/40"></span></span>' : ''}</div>
  <div class="mt-2 inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-white/10 text-[11px] text-zinc-200">${svg(I.music, 11)}Original Sound • Bob Mock</div></div>`;
const photo = `<div class="absolute inset-0" style="background:${PH.sea}"></div><div class="absolute inset-x-0 bottom-0 h-[45%] bg-gradient-to-t from-black/80 to-transparent"></div>`;
const carouselShot = (indicator, dots = false) => `${photo}${feedTop(indicator)}${sideActions}${caption(dots)}${dock(0)}`;
const segBar = `<div class="absolute z-20 top-[56px] inset-x-[64px] flex gap-1">${[1, 0, 0].map((on) => `<span class="flex-1 h-[3px] rounded-full ${on ? 'bg-white' : 'bg-white/35'}"></span>`).join('')}</div>`;
const counterPill = `<div class="absolute z-20 top-[56px] left-1/2 -translate-x-1/2 h-7 px-2.5 rounded-full bg-black/45 backdrop-blur-xl border border-white/15 flex items-center gap-2 text-[11px] font-bold">${svg(I.layers, 12)}1 / 3<span class="flex gap-1"><span class="w-[5px] h-[5px] rounded-full bg-white"></span><span class="w-[5px] h-[5px] rounded-full bg-white/40"></span><span class="w-[5px] h-[5px] rounded-full bg-white/40"></span></span></div>`;
// In the profile's post viewer the bar has room between ← and ⋯ / 🔔 (no feed pill).
const viewerTop = (center) => `${round(svg(I.menu, 18), 12)}${round(svg(I.back, 20), 60)}${round(svg(I.bell, 18), W - 52)}<div class="absolute z-20 top-[7px] left-[108px] right-[60px] h-10 flex items-center justify-center">${center}</div>`;
const viewerPill = `<div class="h-8 px-3 rounded-full bg-black/45 backdrop-blur-xl border border-white/15 flex items-center gap-2 text-[12px] font-bold">${svg(I.layers, 13)}1 / 3<span class="flex gap-1"><span class="w-[5px] h-[5px] rounded-full bg-white"></span><span class="w-[5px] h-[5px] rounded-full bg-white/40"></span><span class="w-[5px] h-[5px] rounded-full bg-white/40"></span></span></div>`;
const viewerShot = `${photo}${viewerTop(viewerPill)}${sideActions}${caption(false)}${dock(4)}`;
const carouselPage = page('Open post · showing that it is a carousel',
  'Today the dots of a carousel sit at the end of the caption, at the bottom, easy to miss (and they touch the text). Proposal: say it at the top, just under the header, where the photo has free space. In Home the feed pill takes the header, so it goes right under it; in a post opened from a profile, search or a notification, the header has room between ← and the bell, so it goes in the header itself (K2b). The dots by the caption go away.',
  [phone(carouselShot('', true), 'Today', 'Dots after the caption, at the bottom'),
   phone(carouselShot(segBar), 'K1 · Bars under the header', 'Thin bars, one per picture (like stories): the white one is the picture on screen'),
   phone(carouselShot(counterPill), 'K2 · Counter under the header', 'A small glass pill: ▣ 1 / 3 and the dots'),
   phone(viewerShot, 'K2b · Post opened from a profile', 'The same pill, inside the header bar, centred between ← and the bell')]);

// ── 5 · Links drawer: pinned ─────────────────────────────────────────────────────────────────────────────────
const linkRow = (icon, color, title, badge, detail, ext, pinned) => `<div class="w-full flex items-center gap-3 p-2.5 ${pinned ? 'bg-white/[0.08] border-white/15' : 'bg-white/5 border-white/5'} rounded-xl border">
  <div class="w-10 h-10 rounded-[10px] flex items-center justify-center border shrink-0 ${color}">${svg(I[icon], 18)}</div>
  <div class="flex-1 min-w-0"><div class="flex items-center gap-2 mb-0.5"><h4 class="font-bold text-white text-[13px] truncate">${title}</h4><span class="text-[8px] uppercase tracking-wider bg-white/10 px-1.5 py-0.5 rounded text-gray-300 border border-white/5 font-bold">${badge}</span></div><p class="text-[11px] text-gray-500 truncate font-mono">${detail}</p></div>
  <div class="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-gray-500 shrink-0">${svg(ext ? I.ext : I.chev, ext ? 12 : 14)}</div></div>`;
const L = { link: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20', post: 'text-sky-400 bg-sky-500/10 border-sky-500/20', at: 'text-blue-400 bg-blue-500/10 border-blue-500/20', hash: 'text-violet-400 bg-violet-500/10 border-violet-500/20' };
const D_LINKS = [['link', L.link, 'bobrivera.com', 'Link', 'bobrivera.com', 1], ['at', L.at, 'lucia.mock.test', 'Mention', '@lucia.mock.test', 0], ['hash', L.hash, '#filmphotography', 'Hashtag', 'Search posts with this hashtag', 0]];
const P_LINKS = [['newspaper', L.post, 'lanacion.com.ar', 'From a post', 'lanacion.com.ar/fotografia/expo-2026', 1], ['newspaper', L.post, 'youtube.com', 'From a post', 'youtube.com/watch?v=street-bsas', 1], ['newspaper', L.post, 'ricoh-imaging.com', 'From a post', 'ricoh-imaging.com/gr3', 1]];
const behind = `<div class="absolute inset-0" style="background:${PH.night};filter:brightness(.4)"></div><div class="absolute inset-0 bg-black/60"></div>`;
const drawer = (inner) => `${behind}<div class="absolute inset-x-0 bottom-0 rounded-t-[30px] bg-[#121212]/90 border-t border-white/10 p-6 pb-10"><div class="w-10 h-1 bg-white/20 rounded-full mx-auto mb-6"></div>${inner}</div>`;
const today5 = drawer(`<div class="space-y-2">${[D_LINKS[0], P_LINKS[0], P_LINKS[1], P_LINKS[2], D_LINKS[1], D_LINKS[2]].map((r) => linkRow(...r, false)).join('')}</div>`);
const section = (icon, label, n) => `<div class="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-2 mt-1">${icon ? svg(icon, 11) : ''}${label}<span class="ml-1 text-zinc-600">${n}</span></div>`;
const pinnedRow = (r) => linkRow(...r, true).replace('<span class="text-[8px] uppercase', `<span class="text-amber-300 -ml-1">${svg(I.pin, 11)}</span><span class="text-[8px] uppercase`);
const new5a = drawer(`${section(I.pin, 'Pinned · from the description', 3)}<div class="space-y-2">${D_LINKS.map(pinnedRow).join('')}</div>
  <div class="mt-4">${section(null, 'From recent posts', 3)}</div><div class="space-y-2">${P_LINKS.map((r) => linkRow(...r, false)).join('')}</div>`);
// L2: the description's ones as one card on top (chips), the posts' links as rows.
const chip = (icon, color, text) => `<span class="inline-flex items-center gap-1.5 h-8 pl-1.5 pr-3 rounded-full border ${color} text-[12px] font-bold">${svg(I[icon], 14)}<span class="text-white">${text}</span></span>`;
const new5b = drawer(`<div class="rounded-2xl bg-white/[0.07] border border-white/15 p-3 mb-4"><div class="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-amber-300 mb-2.5">${svg(I.pin, 11)}Pinned · from the description</div>
  <div class="flex flex-wrap gap-2">${chip('link', L.link, 'bobrivera.com')}${chip('at', L.at, '@lucia.mock.test')}${chip('hash', L.hash, '#filmphotography')}</div></div>
  ${section(null, 'From recent posts', 3)}<div class="space-y-2">${P_LINKS.map((r) => linkRow(...r, false)).join('')}</div>`);
const linksPage = page('Profile · Links drawer: the description\'s first, pinned',
  'Today the links of the description and of the latest posts are mixed in one list. Proposal: what is in the description (its links, @mentions and #hashtags) comes first, marked as pinned; then the links found in the latest posts. (As today, mentions and hashtags come only from the description.)',
  [phone(today5, 'Today', 'One list: description and posts mixed'),
   phone(new5a, 'L1 · Pinned section', 'A "Pinned" title and a 📌 on each of the description\'s rows (slightly lighter); then "From recent posts"'),
   phone(new5b, 'L2 · Pinned card', 'The description\'s ones together in one pinned card, as compact chips; the posts\' links as rows below')]);

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  for (const [html, file] of [[chatPage, 'chat-glow.png'], [profilePage, 'profile-glow.png'], [repliesPage, 'replies.png'], [carouselPage, 'carousel.png'], [linksPage, 'links-pinned.png']]) {
    const pg = await browser.newPage({ viewport: { width: 1800, height: 900 }, deviceScaleFactor: 1 });
    await pg.setContent(html, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(1200);
    const body = await pg.locator('body').boundingBox();
    await pg.screenshot({ path: path.join(__dirname, file), fullPage: true, clip: { x: 0, y: 0, width: Math.ceil(body.width), height: Math.ceil(body.height) } });
    await pg.close();
  }
  await browser.close();
})();
