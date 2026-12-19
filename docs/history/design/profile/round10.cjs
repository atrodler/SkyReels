// Profile, round 10 (owner 2026-12-14). Three mockups:
//  options-10-grid.png   — text posts in the profile grid (less dull), rounded tiles with a little space, carousels marked
//  options-10-glow.png   — the glow from the profile photo + the first 3 posts (pinned included), like Explore's glow
//  options-10-header.png — the handle pill moves to the top bar of the full profile; the card stays; the transition
// Run: node docs/history/design/profile/round10.cjs
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const { chromium } = require('playwright');

const W = 390, H = 844;

// ── Sample pictures (CSS, no real photos) ────────────────────────────────────────────────────────────────────
const PH = {
  sea: 'radial-gradient(40% 18% at 70% 30%, #fff7d6 0%, transparent 70%), linear-gradient(180deg, #9ad7f5 0%, #5fb6e3 38%, #1479b8 40%, #0b5a8c 62%, #e9d6a6 63%, #d8bd85 100%)',
  sunset: 'radial-gradient(14% 9% at 50% 52%, #fff2c2, #ffb347 60%, transparent 100%), linear-gradient(180deg, #2b1b4d 0%, #8a3a7a 28%, #ff6f61 48%, #ffb26b 55%, #3a1f3d 57%, #1d0f24 100%)',
  forest: 'linear-gradient(180deg, #d9f2e4 0%, #9fd4b5 22%, transparent 23%), repeating-linear-gradient(90deg, #14532d 0 22px, #166534 22px 30px, #0f3d22 30px 46px), linear-gradient(#14532d, #052e16)',
  night: 'radial-gradient(3px 3px at 20% 60%, #fde68a, transparent), radial-gradient(3px 3px at 60% 70%, #fde68a, transparent), radial-gradient(3px 3px at 80% 55%, #fca5a5, transparent), linear-gradient(180deg, #0b1026 0%, #1e1b4b 45%, #312e81 60%, #111827 61%, #f59e0b 92%, #78350f 100%)',
  flowers: 'radial-gradient(18% 14% at 30% 40%, #f472b6, transparent 70%), radial-gradient(16% 12% at 70% 55%, #fb7185, transparent 70%), radial-gradient(14% 11% at 45% 75%, #facc15, transparent 70%), linear-gradient(180deg, #bbf7d0, #4ade80 55%, #166534)',
  desert: 'radial-gradient(10% 7% at 75% 22%, #fffbe6, transparent 70%), linear-gradient(180deg, #fde4c3 0%, #f9c58d 35%, #e8935a 55%, #c2410c 56%, #9a3412 80%, #7c2d12 100%)',
  snow: 'linear-gradient(180deg, #e0f2fe 0%, #bae6fd 35%, #f8fafc 36%, #cbd5e1 100%)',
};
const AVATAR = 'radial-gradient(28% 30% at 50% 42%, #f6c1a0 0%, #e79a72 60%, transparent 62%), radial-gradient(45% 30% at 50% 100%, #7c3aed 0%, #6d28d9 60%, transparent 62%), radial-gradient(circle at 30% 20%, #f472b6, #db2777 45%, #0e7490 85%)';

// ── Icons (lucide paths) ─────────────────────────────────────────────────────────────────────────────────────
const svg = (d, s = 12, extra = '') => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const I = {
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3" fill="currentColor"/>',
  layers: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  heart: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  pin: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  quote: '<path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/>',
  type: '<polyline points="4 7 4 4 20 4 20 7"/><line x1="9" x2="15" y1="20" y2="20"/><line x1="12" x2="12" y1="4" y2="20"/>',
  menu: '<line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  more: '<circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="19" cy="12" r="1.2" fill="currentColor"/><circle cx="5" cy="12" r="1.2" fill="currentColor"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  chev: '<path d="m9 18 6-6-6-6"/>',
  grid: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
};

// ── Posts of the sample profile ──────────────────────────────────────────────────────────────────────────────
const TEXTS = [
  'Golden hour is a lie. The best light is the ten minutes after everyone packs up and leaves.',
  'Hot take: a 35mm lens is all you need for street photography. Fight me.',
  'New zine coming next month! 40 pages of Buenos Aires at night. Preorders open Friday.',
];
const POSTS = [
  { pic: 'sea', kind: 'carousel', n: 4, pinned: true, likes: 812 },
  { text: 0, likes: 96 },
  { pic: 'sunset', kind: 'video', dur: '0:24', likes: 1204 },
  { pic: 'forest', kind: 'carousel', n: 3, likes: 433 },
  { text: 1, likes: 57 },
  { pic: 'night', likes: 690 },
  { text: 2, likes: 140 },
  { pic: 'flowers', likes: 321 },
  { pic: 'desert', kind: 'carousel', n: 2, likes: 275 },
];

// The text tile today (TextPostThumbnail).
const hueOf = (t) => [250, 280, 320, 200, 180, 340][Math.abs([...t].reduce((a, c) => c.charCodeAt(0) + ((a << 5) - a) | 0, 0)) % 6];
const textToday = (t) => { const h = hueOf(t); return `<div class="absolute inset-0 bg-[#121212] p-4 flex flex-col">
  <div class="absolute inset-0 opacity-40" style="background:linear-gradient(135deg,hsl(${h},40%,15%),hsl(${(h + 60) % 360},30%,8%))"></div>
  <div class="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/5 to-transparent"></div>
  <div class="relative text-white/30 mb-2">${svg(I.quote, 14)}</div>
  <p class="relative text-[12px] font-bold text-white leading-snug line-clamp-5">${t}</p>
  <div class="relative mt-auto flex justify-end text-white/40">${svg(I.type, 12)}</div></div>`; };

// T1 · Vivid: a strong two-colour gradient per post (8 hues), bigger text.
const VIVID = [[262, 300], [200, 236], [330, 12], [160, 196], [24, 350], [220, 268], [140, 180], [280, 330]];
const textVivid = (t, i) => { const [a, b] = VIVID[i % VIVID.length]; return `<div class="absolute inset-0 p-3 flex flex-col overflow-hidden" style="background:radial-gradient(120% 80% at 0% 0%, hsl(${a} 85% 62%), transparent 60%), linear-gradient(155deg, hsl(${a} 78% 50%), hsl(${b} 72% 30%))">
  <div class="absolute -right-3 -bottom-6 text-white/15">${svg(I.quote, 90, 'fill="currentColor" stroke="none"')}</div>
  <p class="relative text-[13.5px] font-black text-white leading-[1.18] tracking-tight line-clamp-6" style="text-shadow:0 1px 8px rgba(0,0,0,.25)">${t}</p></div>`; };

// T2 · Profile colours: the profile's own glow colours, a different pairing per post, soft blobs; text bigger.
const PROFILE_TONES = ['hsl(330 70% 46%)', 'hsl(190 75% 34%)', 'hsl(265 60% 42%)', 'hsl(20 80% 52%)'];
const textProfile = (t, i) => { const c = (k) => PROFILE_TONES[(i + k) % PROFILE_TONES.length]; return `<div class="absolute inset-0 p-3 flex flex-col overflow-hidden bg-[#0d0d10]">
  <div class="absolute -inset-[30%]" style="filter:blur(18px);background:radial-gradient(45% 40% at 20% 20%, ${c(0)}, transparent 70%), radial-gradient(50% 45% at 85% 35%, ${c(1)}, transparent 70%), radial-gradient(55% 45% at 40% 95%, ${c(2)}, transparent 70%)"></div>
  <div class="relative w-6 h-6 rounded-full mb-2 border border-white/30" style="background:${AVATAR}"></div>
  <p class="relative text-[13px] font-extrabold text-white leading-[1.2] tracking-tight line-clamp-6">${t}</p></div>`; };

// T3 · Paper: light cards with black text; the quote mark in the profile's colour.
const textPaper = (t, i) => `<div class="absolute inset-0 p-3 flex flex-col overflow-hidden" style="background:linear-gradient(160deg,#fbf8f1,#ece6d9)">
  <div class="mb-1" style="color:${PROFILE_TONES[i % PROFILE_TONES.length]}">${svg(I.quote, 18, 'fill="currentColor" stroke="none"')}</div>
  <p class="text-[13px] font-extrabold text-[#141414] leading-[1.2] tracking-tight line-clamp-6">${t}</p></div>`;

const tile = (p, i, style) => {
  const today = style === 'today';
  const textFn = { today: textToday, vivid: textVivid, profile: textProfile, paper: textPaper }[style];
  const inner = p.pic ? `<div class="absolute inset-0" style="background:${PH[p.pic]}"></div>` : textFn(TEXTS[p.text], i);
  const shade = '<div class="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent opacity-40"></div>';
  const dark = !(style === 'paper' && !p.pic);
  const typeIcon = today ? (p.kind === 'video' ? I.play : p.pic ? I.image : I.msg) : I.heart;
  const bottom = `<div class="absolute bottom-2 left-2 flex items-center gap-1 ${dark ? 'text-white' : 'text-black/70'}">${svg(typeIcon, 10)}<span class="text-[10px] font-bold">${p.likes}</span></div>`;
  const pinned = p.pinned ? `<span class="absolute top-1.5 left-1.5 flex items-center gap-1 h-[18px] px-1.5 rounded-full bg-black/55 backdrop-blur text-[9px] font-black text-white">${svg(I.pin, 9)} Pinned</span>` : '';
  // Proposals: what the post is, top right (carousel: how many pictures; video: its length).
  const badge = today || !p.kind ? '' : p.kind === 'carousel'
    ? `<span class="absolute top-1.5 right-1.5 flex items-center gap-1 h-[18px] px-1.5 rounded-full bg-black/55 backdrop-blur text-[9px] font-black text-white">${svg(I.layers, 10)} ${p.n}</span>`
    : `<span class="absolute top-1.5 right-1.5 flex items-center gap-1 h-[18px] px-1.5 rounded-full bg-black/55 backdrop-blur text-[9px] font-black text-white">${svg(I.play, 8)} ${p.dur}</span>`;
  // Carousel dots at the bottom centre (proposals).
  const dots = !today && p.kind === 'carousel' ? `<div class="absolute bottom-2.5 right-2 flex gap-[3px]">${Array.from({ length: p.n }, (_, k) => `<span class="w-[4px] h-[4px] rounded-full ${k ? 'bg-white/45' : 'bg-white'}"></span>`).join('')}</div>` : '';
  return `<div class="relative overflow-hidden aspect-[3/4] ${today ? '' : 'rounded-[12px]'}">${inner}${p.pic ? shade : ''}${pinned}${badge}${dots}${bottom}</div>`;
};
const grid = (style) => `<div class="grid grid-cols-3 ${style === 'today' ? 'gap-0.5' : 'gap-[4px] px-[6px]'}">${POSTS.map((p, i) => tile(p, i, style)).join('')}</div>`;

// ── The phone pieces (same sizes as the app) ─────────────────────────────────────────────────────────────────
const round = (inner, x, extra = '') => `<div class="absolute top-[7px] w-10 h-10 rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 flex items-center justify-center text-white ${extra}" style="left:${x}px">${inner}</div>`;
const pill = (scale = 1, extra = '') => `<span class="inline-flex items-center gap-1 ${extra}" style="transform:scale(${scale});transform-origin:center">
  <span class="inline-flex items-stretch h-6 rounded-full overflow-hidden border border-white/15 bg-black/45 backdrop-blur-md">
    <span class="px-2.5 flex items-center text-[11px] font-bold text-white">bob.rivera.photo</span>
    <span class="w-6 flex items-center justify-center bg-blue-500 text-white">${svg(I.check, 11)}</span></span>
  <span class="text-white/35">${svg(I.chev, 12)}</span></span>`;
const topBar = ({ center = '', glass = false, own = false, glowStrip = '' } = {}) => `<div class="absolute inset-x-0 top-0 h-[52px] z-20 ${glass ? 'bg-[#0a0a0a]/60 backdrop-blur-xl' : ''}">
  ${glass ? `<div class="absolute inset-0 overflow-hidden opacity-[.55] -z-10">${glowStrip}</div>` : ''}
  ${round(svg(I.menu, 18), 12)}${own ? '' : round(svg(I.back, 20), 60)}${round(svg(I.more, 20), W - 100)}${round(svg(I.bell, 18), W - 52)}
  <div class="absolute top-[7px] h-10 flex items-center justify-center" style="left:${own ? 60 : 108}px;right:108px">${center}</div></div>`;
const stats = `<div class="flex h-12 rounded-xl bg-zinc-900/70 backdrop-blur-md border border-white/15 overflow-hidden">${[['412', 'POSTS'], ['8,902', 'FOLLOWERS'], ['311', 'FOLLOWING']].map(([n, l], i) => `<div class="flex-1 flex flex-col items-center justify-center ${i < 2 ? 'border-r border-white/10' : ''}"><b class="text-[14px] leading-tight">${n}</b><span class="text-[8px] font-bold text-gray-500">${l}</span></div>`).join('')}</div>`;
const actions = `<div class="flex items-center gap-2 mt-2.5">
  <div class="h-8 w-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">${svg(I.msg, 16)}</div>
  <div class="h-8 flex-1 rounded-xl bg-white text-black font-bold text-[12px] flex items-center justify-center">Follow</div>
  <div class="h-8 w-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">${svg(I.share, 16)}</div>
  <div class="h-8 w-8 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">${svg(I.more, 16)}</div></div>`;
/** nameRow: 'name' | 'pill' | 'both' (the turn, drawn half way) */
const summary = (nameRow = 'name', { faded = false } = {}) => `<div class="px-[25px]">
  <div class="flex gap-4"><div class="flex-1 min-w-0 flex flex-col gap-2">
    <div class="relative h-6">${nameRow === 'pill' ? `<div class="absolute inset-0 flex items-center">${pill()}</div>` : `<h2 class="text-[22px] font-black leading-6 tracking-tight ${faded ? 'opacity-90' : ''}">Bob Rivera</h2>`}</div>
    ${stats}</div>
    <div class="w-20 h-20 rounded-full p-[2px] bg-gradient-to-tr from-white/20 to-white/5 border border-white/10"><div class="w-full h-full rounded-full" style="background:${AVATAR}"></div></div></div>
  ${actions}
  <p class="mt-2.5 px-0.5 text-[11.5px] text-gray-300 leading-snug font-medium">Street photography in Buenos Aires. Prints at bobrivera.com · #filmphotography</p></div>`;
const tabsBar = `<div class="absolute left-1/2 -translate-x-1/2 bottom-[70px] z-20 h-10 px-1 rounded-full bg-black/70 backdrop-blur-xl border border-white/15 flex items-center gap-1">
  <span class="h-8 px-3 rounded-full bg-white text-black text-[12px] font-bold flex items-center gap-1.5">${svg(I.grid, 14)}Posts</span>${'<span class="w-7 h-8 flex items-center justify-center text-white/80">•</span>'.repeat(6)}</div>`;
const dock = `<div class="absolute inset-x-0 bottom-0 h-14 bg-black z-20 flex items-center justify-around text-white/80 text-[18px]"><span>⌂</span><span>◎</span><span class="w-12 h-9 rounded-xl bg-white text-black flex items-center justify-center font-black">+</span><span>◌</span><span>●</span></div>`;
const phone = (inner, label, sub, h = H) => `<div style="width:${W}px"><div class="text-[12px] font-black uppercase tracking-widest text-zinc-200">${label}</div><div class="text-[12px] text-zinc-500 mb-2 leading-tight min-h-[46px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${h}px">${inner}</div></div>`;

// ── Glows ────────────────────────────────────────────────────────────────────────────────────────────────────
const GLOW_H = 330;
// Today: the photo's colours only, as the aura (5 soft spots, each ending at its own depth).
const blob = (color, x, y, w, h, reach, lean = 0) => `<div class="absolute inset-0" style="-webkit-mask-image:radial-gradient(${w * 1.4}% ${reach * 100}% at ${x + lean}% 0%, black 35%, transparent 100%)">
  <div class="absolute -inset-[12%]" style="filter:blur(26px) saturate(1.25);background:radial-gradient(${w}% ${h}% at ${x}% ${y}%, ${color}, transparent 72%)"></div></div>`;
const guard = '-webkit-mask-image:linear-gradient(to bottom, black 92%, transparent 100%)';
const glowToday = `<div class="absolute inset-x-0 top-0" style="height:${GLOW_H}px;opacity:.8;${guard}">${[
  blob('hsl(330 72% 42%)', 10, 12, 60, 120, 0.55, -10), blob('hsl(195 75% 32%)', 90, 10, 60, 120, 1, 8), blob('hsl(20 80% 46%)', 48, 36, 45, 120, 0.8, -6),
  blob('hsl(265 60% 40%)', 24, 70, 50, 130, 1, 12), blob('hsl(190 70% 30%)', 78, 66, 45, 130, 0.66, -12)].join('')}</div>`;

// A picture, blurred like Explore's glow (blur 28 px, saturate 1.5), shaped as a soft patch that ends at its own depth.
const patch = (bg, { x, y, w, h, reach, lean = 0, blur = 26, round = '18%' }) => `<div class="absolute inset-0" style="-webkit-mask-image:radial-gradient(${w * 0.75}% ${reach * 100}% at ${x + lean}% 0%, black 30%, transparent 100%)">
  <div class="absolute" style="left:${x - w / 2}%;top:${y - h / 2}%;width:${w}%;height:${h}%;filter:blur(${blur}px) saturate(1.5);background:${bg};border-radius:${round}"></div></div>`;
// G1 · Explore-like: the four pictures side by side (the photo wider), each column fading out at its own depth
// and overlapping its neighbours, so the edges between them blend.
const glowG1 = `<div class="absolute inset-x-0 top-0" style="height:${GLOW_H}px;opacity:.85;${guard}">${[
  patch(AVATAR, { x: 20, y: 40, w: 50, h: 110, reach: 0.95, lean: -6, blur: 22, round: '0' }),
  patch(PH.sea, { x: 52, y: 40, w: 30, h: 110, reach: 0.6, lean: 4, blur: 22, round: '0' }),
  patch(PH.sunset, { x: 74, y: 40, w: 28, h: 110, reach: 1.0, lean: 8, blur: 22, round: '0' }),
  patch(PH.forest, { x: 94, y: 40, w: 30, h: 110, reach: 0.72, lean: -4, blur: 22, round: '0' }),
].join('')}</div>`;
// G2 · Mixed: the same four pictures as big overlapping patches all over the header — the colours mix in the middle
// and each one ends somewhere else (left low, right high, the middle in between).
const glowG2 = `<div class="absolute inset-x-0 top-0" style="height:${GLOW_H}px;opacity:.85;${guard}">${[
  patch(AVATAR, { x: 22, y: 20, w: 70, h: 60, reach: 1.0, lean: -8, blur: 30, round: '50%' }),
  patch(PH.sea, { x: 82, y: 22, w: 60, h: 70, reach: 0.58, lean: 6, blur: 30, round: '50%' }),
  patch(PH.sunset, { x: 62, y: 62, w: 60, h: 70, reach: 0.9, lean: 10, blur: 30, round: '50%' }),
  patch(PH.forest, { x: 22, y: 78, w: 55, h: 55, reach: 0.75, lean: -12, blur: 30, round: '50%' }),
].join('')}</div>`;
const glowStrip = (g) => g.replace(`height:${GLOW_H}px`, 'height:52px').replace(guard, '');

const profilePage = ({ glow = glowToday, gridStyle = 'today', center = '', nameRow = 'name', scrolled = 0, glass = false } = {}) => `
  ${glow.replace('absolute inset-x-0 top-0', `absolute inset-x-0 top-0 ${scrolled ? '' : ''}`).replace(`height:${GLOW_H}px`, `height:${GLOW_H}px;transform:translateY(${-scrolled}px)`)}
  ${topBar({ center, glass, glowStrip: glowStrip(glow) })}
  <div class="absolute inset-x-0" style="top:${60 - scrolled}px">${summary(nameRow)}<div class="mt-6">${grid(gridStyle)}</div></div>
  ${tabsBar}${dock}`;

const page = (title, sub, phones) => `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 inline-block"><div class="text-[26px] font-black">${title}</div>
<div class="text-[14px] text-zinc-400 mt-1 mb-6 max-w-[1500px] leading-snug">${sub}</div>
<div class="flex gap-7 items-start">${phones.join('')}</div></body></html>`;

// ── 1 · Grid ─────────────────────────────────────────────────────────────────────────────────────────────────
const GRID_H = 560;
const gridPhone = (style, label, sub) => phone(`<div class="absolute inset-x-0 top-3">${grid(style)}</div>`, label, sub, GRID_H);
const gridPage = page('Profile grid · round 10 · text posts, spacing, carousels',
  'Today the text posts are almost the same dark colour. All three proposals: rounded tiles (12 px) with 4 px between them and 6 px from the screen edges; a carousel shows how many pictures it has (top right, plus small dots), a video its length; bottom left the likes. Only the text tiles change between T1, T2 and T3.',
  [gridPhone('today', 'Today', 'Dark, almost the same colour; square tiles, 2 px apart; carousels look like single photos'),
   gridPhone('vivid', 'T1 · Vivid', 'A strong two-colour gradient per post (8 colours, always the same one for a post), bigger text'),
   gridPhone('profile', 'T2 · Profile colours', 'The colours of the profile\'s own glow, a different mix per post, with the profile photo: the grid matches the header'),
   gridPhone('paper', 'T3 · Paper', 'Light cards with black text, the quote mark in the profile\'s colour: text posts stand out the most')]);

// ── 2 · Glow ─────────────────────────────────────────────────────────────────────────────────────────────────
const sources = (list) => `<div class="mb-3 rounded-2xl bg-white/5 border border-white/10 p-2.5">
  <div class="text-[9px] font-black uppercase tracking-widest text-zinc-400 mb-1.5">Colours taken from</div>
  <div class="flex gap-2">${list.map(([bg, l]) => `<div class="flex-1"><div class="h-12 rounded-lg ${l === 'Photo' ? 'rounded-full w-12 mx-auto' : ''}" style="background:${bg}"></div><div class="text-[9px] text-center text-zinc-300 mt-1 font-bold">${l}</div></div>`).join('')}</div></div>`;
const SRC_TODAY = [[AVATAR, 'Photo']];
const SRC_NEW = [[AVATAR, 'Photo'], [PH.sea, 'Pinned'], [PH.sunset, 'Latest'], [PH.forest, '2nd latest']];
const glowPhone = (glow, src, label, sub) => phone(profilePage({ glow, gridStyle: 'profile' }), label, `<div class="min-h-[34px]">${sub}</div>` + sources(src), 620);
const glowPage = page('Profile glow · round 10 · the photo + the first 3 posts, like Explore',
  'The glow always mixes the profile photo with the first 3 posts with a picture in the grid (the pinned one counts first; text posts are skipped). Like Explore\'s glow, the pictures themselves are blurred until only their colours remain, and each colour fades out at its own depth so they never all end on one line. The grid uses T2 here only as an example.',
  [glowPhone(glowToday, SRC_TODAY, 'Today', 'Only the profile photo\'s colours'),
   glowPhone(glowG1, SRC_NEW, 'G1 · Side by side, like Explore', 'Photo on the left (wider), then the pinned post and the latest two; neighbours overlap and blend'),
   glowPhone(glowG2, SRC_NEW, 'G2 · Mixed', 'The same four as big overlapping patches: more mixing in the middle, each colour ends somewhere else')]);

// ── 3 · Header pill ──────────────────────────────────────────────────────────────────────────────────────────
const feedBehind = `<div class="absolute inset-0" style="background:${PH.night};filter:brightness(.55)"></div>`;
const cardPhone = phone(`${feedBehind}
  <div class="absolute inset-x-0 bottom-0 rounded-t-[28px] bg-black border-t border-white/10 pt-3 pb-24" style="height:350px">
    <div class="w-9 h-1 rounded-full bg-white/25 mx-auto mb-5"></div>${summary('both')}</div>
  <div class="absolute left-[25px] text-[10px] text-amber-300 font-bold" style="bottom:316px">↻ name and pill keep taking turns, as today</div>`,
  'Profile card · no changes', 'The card stays as it is: the name and the pill take turns in the first line');
// Half way: the card has grown, the pill is flying up to the bar's centre while the name stays.
const midPhone = phone(`${feedBehind}
  <div class="absolute inset-x-0 bottom-0 rounded-t-[28px] bg-black overflow-hidden" style="height:640px">
    <div class="absolute inset-0 opacity-50">${glowG2}</div>
    <div class="absolute inset-x-0" style="top:60px">${summary('name')}</div></div>
  ${topBar({}).replace('class="absolute inset-x-0 top-0 h-[52px] z-20', 'class="absolute inset-x-0 top-0 h-[52px] z-20 opacity-60')}
  <div class="absolute z-30" style="left:118px;top:120px">${pill()}</div>
  <svg class="absolute inset-0 z-30" width="${W}" height="${H}"><path d="M 150 262 Q 120 170 150 140" stroke="#fbbf24" stroke-width="2" stroke-dasharray="5 5" fill="none"/><path d="M 175 120 Q 190 70 195 38" stroke="#fbbf24" stroke-width="2" stroke-dasharray="5 5" fill="none" marker-end="url(#a)"/>
    <defs><marker id="a" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" fill="#fbbf24"/></marker></defs></svg>
  <div class="absolute left-[25px] top-[244px] z-30 text-[10px] text-amber-300 font-bold">the name stays here, alone</div>`,
  'Opening the full profile', 'As the card grows, the pill flies from the name\'s line up to the centre of the top bar; the name stays alone in its place');
const fullPhone = phone(profilePage({ glow: glowG2, gridStyle: 'profile', center: pill() }),
  'Full profile · at the top', 'The pill in the top bar, centred between the buttons; below, the same layout with just the full name');
const scrolledPhone = phone(profilePage({ glow: glowG2, gridStyle: 'profile', scrolled: 250, glass: true, center: '<h2 class="text-lg font-black">Bob Rivera</h2>' }),
  'Full profile · scrolled', 'Once the name below has gone under the bar, the pill slides away and the full name takes its place (back at the top: the pill again)');
const headerPage = page('Full profile · round 10 · the handle pill in the top bar',
  'Profile card: unchanged. Full profile: the pill moves to the top bar, centred between the buttons (on my own profile, between the menu and ⋯); the header keeps its layout with only the full name. When scrolling, the bar shows the full name instead of the pill.',
  [cardPhone, midPhone, fullPhone, scrolledPhone]);

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  for (const [html, file] of [[gridPage, 'options-10-grid.png'], [glowPage, 'options-10-glow.png'], [headerPage, 'options-10-header.png']]) {
    const pg = await browser.newPage({ viewport: { width: 1800, height: 900 }, deviceScaleFactor: 1 });
    await pg.setContent(html, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(1200);
    const body = await pg.locator('body').boundingBox();
    await pg.screenshot({ path: path.join(__dirname, file), fullPage: true, clip: { x: 0, y: 0, width: Math.ceil(body.width), height: Math.ceil(body.height) } });
    await pg.close();
  }
  await browser.close();
})();
