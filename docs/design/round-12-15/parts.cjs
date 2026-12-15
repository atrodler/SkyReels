// Shared pieces of the round-12-15 mockups (copied from round1.cjs).
module.paths.unshift('/home/user/SkyReels/node_modules');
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


module.exports = { W, H, PH, LUCIA, ME, BOB, svg, I, round, handlePill, dock, phone, page, note, patch };
