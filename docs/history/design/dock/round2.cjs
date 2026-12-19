// Dock, round 2 (owner 2026-12-08: "no me gusta ninguno. Hacé nuevos mock-ups basados en el diseño actual,
// jugando con las sombras e íconos. Que el contenido detrás sea claro para distinguir los cambios").
// Every option keeps today's dock: black 56 px bar, the corners cut into the post, the white Create tile,
// the same five icons in the same places. Only shadows and icon styles change. A bright photo behind.
// Run: node docs/history/design/dock/round2.cjs → options-2.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 24, cls = '', sw = 2.5, fill = 'none') => S.renderToStaticMarkup(R.createElement(icons[n], { size, className: cls, strokeWidth: sw, fill }));

// A bright beach at noon: light sky, white sand, so shadows over it are easy to see.
const PHOTO = `background:
  radial-gradient(40% 30% at 75% 20%, rgba(255,255,255,.95), transparent 70%),
  linear-gradient(180deg,#bfe3ff 0%,#dff1ff 38%,#7cc7e8 39%,#a9dcee 52%,#f4ead6 53%,#fbf5e8 100%)`;
const H = 300;

const post = () => `
  <div class="absolute inset-0" style="${PHOTO}"></div>
  <div class="absolute right-3 bottom-[18px] flex flex-col items-center gap-3 text-white">
    ${[['Heart', '2.4k'], ['MessageCircle', '86'], ['Send', '']].map(([n, c]) => `<div class="flex flex-col items-center gap-0.5" style="filter:drop-shadow(0 1px 3px rgba(0,0,0,.45))">${I(n, 24, '', 2)}<span class="text-[11px] font-bold">${c}</span></div>`).join('')}
  </div>
  <div class="absolute left-4 right-20 bottom-[18px] text-white" style="text-shadow:0 1px 3px rgba(0,0,0,.8),0 0 10px rgba(0,0,0,.4)">
    <div class="flex items-center gap-2"><div class="w-8 h-8 rounded-full border border-white/70" style="background:radial-gradient(circle at 30% 30%,#93c5fd,#2563eb)"></div><b class="text-[14px]">Ana Ríos</b></div>
    <div class="text-[13px] mt-1.5">Noon at the beach ☀️</div>
  </div>`;

const corner = (side, shadow) => `<div class="absolute ${side}-0 -top-8 w-8 h-8 bg-black" style="-webkit-mask-image:radial-gradient(circle at ${side === 'left' ? '100%' : '0%'} 0%, transparent 32px, black 32.5px)"></div>`;

/**
 * One dock. `o` = the option's look:
 *  above: something drawn over the post right above the dock (a shadow or a light line)
 *  bar: extra classes/style for the bar, edge: a line along its top
 *  btn(name, active, dot): a page button, create: the Create tile
 */
const screen = (o) => `
  <div class="absolute inset-x-0 top-0" style="bottom:56px;border-radius:0 0 32px 32px;overflow:hidden">${post()}${o.above || ''}</div>
  <div class="absolute bottom-0 inset-x-0 h-[56px] bg-black" style="${o.barStyle || ''}">
    ${corner('left')}${corner('right')}${o.edge || ''}
    <div class="relative flex justify-between items-center px-6 h-full">${o.btn('House', true)}${o.btn('Compass')}${o.create}${o.btn('MessageCircle', false, true)}${o.btn('User')}</div>
  </div>`;

const todayCreate = `<div class="relative w-12 h-10"><div class="absolute inset-0 bg-blue-600 rounded-[14px] rotate-3 blur-[2px] opacity-40"></div><div class="absolute inset-0 bg-white rounded-[14px] flex items-center justify-center text-black">${I('Plus', 24, '', 4)}</div></div>`;
const todayBtn = (n, on, dot) => `<div class="relative w-12 h-12 flex items-center justify-center">${on ? '<div class="absolute inset-0 bg-white/10 rounded-2xl scale-110"></div>' : ''}<span class="relative ${on ? 'text-white' : 'text-zinc-500'}" style="${on ? 'filter:drop-shadow(0 0 8px rgba(255,255,255,.5))' : ''}">${I(n, 24, '', on ? 3 : 2.5, on ? 'currentColor' : 'none')}</span>${dot ? '<div class="absolute top-2.5 right-2.5 w-2 h-2 bg-red-500 rounded-full border-2 border-black"></div>' : ''}</div>`;
const dot = (c = 'bg-red-500') => `<div class="absolute top-2.5 right-2.5 w-2 h-2 ${c} rounded-full border-2 border-black"></div>`;

// Shadow cast over the post right above the dock (follows the cut corners: a soft band).
const castShadow = (h, a) => `<div class="absolute inset-x-0 bottom-0 pointer-events-none" style="height:${h}px;background:linear-gradient(to top, rgba(0,0,0,${a}), transparent)"></div>`;

const options = [
  ['0', 'Today', 'As it is now, for comparison.', { btn: todayBtn, create: todayCreate }],

  ['A', 'Soft shadow over the post', 'The dock casts a soft shadow up onto the post, so it feels like a layer on top. Icons unchanged.',
    { above: castShadow(46, 0.35), btn: todayBtn, create: todayCreate }],

  ['B', 'Light edge + glow', 'A thin light line follows the dock’s top edge and its curved corners. The active icon glows more; Create gets a blue → violet glow under it instead of the tilted blue copy.',
    { above: `<div class="absolute inset-x-0 bottom-0 h-px bg-white/0"></div>`,
      edge: `<div class="absolute inset-x-8 top-0 h-px bg-gradient-to-r from-white/0 via-white/25 to-white/0"></div>`,
      btn: (n, on, d) => `<div class="relative w-12 h-12 flex items-center justify-center">${on ? '<div class="absolute inset-0 bg-white/10 rounded-2xl scale-110 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]"></div>' : ''}<span class="relative ${on ? 'text-white' : 'text-zinc-500'}" style="${on ? 'filter:drop-shadow(0 0 10px rgba(255,255,255,.75)) drop-shadow(0 0 2px rgba(255,255,255,.9))' : ''}">${I(n, 24, '', on ? 3 : 2.5, on ? 'currentColor' : 'none')}</span>${d ? dot() : ''}</div>`,
      create: `<div class="relative w-12 h-10"><div class="absolute -inset-1 rounded-[16px] blur-[10px] opacity-80" style="background:linear-gradient(135deg,#3b82f6,#7c3aed)"></div><div class="absolute inset-0 bg-white rounded-[14px] flex items-center justify-center text-black">${I('Plus', 24, '', 4)}</div></div>` }],

  ['C', 'Raised active button', 'The grey square of the page you’re on looks raised: lighter on top, a shadow under it. Inactive icons thinner and lighter grey; the active one solid white.',
    { btn: (n, on, d) => `<div class="relative w-12 h-12 flex items-center justify-center">${on ? '<div class="absolute inset-0 rounded-2xl scale-110" style="background:linear-gradient(180deg,#2a2a2e,#151518);box-shadow:inset 0 1px 0 rgba(255,255,255,.14),0 4px 10px rgba(0,0,0,.8)"></div>' : ''}<span class="relative ${on ? 'text-white' : 'text-zinc-400'}">${I(n, 24, '', on ? 2.75 : 1.75, on ? 'currentColor' : 'none')}</span>${d ? dot() : ''}</div>`,
      create: `<div class="relative w-12 h-10"><div class="absolute inset-0 rounded-[14px] flex items-center justify-center text-black" style="background:linear-gradient(180deg,#fff,#e4e4e7);box-shadow:inset 0 -2px 0 rgba(0,0,0,.12),0 4px 12px rgba(0,0,0,.9)">${I('Plus', 24, '', 4)}</div></div>` }],

  ['D', 'No square, dot under', 'No grey square: the active icon is solid white with a small white dot under it. Others outlined. Create keeps its white tile with a soft white glow.',
    { btn: (n, on, d) => `<div class="relative w-12 h-12 flex items-center justify-center"><span class="relative ${on ? 'text-white' : 'text-zinc-500'}" style="${on ? 'filter:drop-shadow(0 0 6px rgba(255,255,255,.45))' : ''}">${I(n, 24, '', on ? 2.75 : 2.25, on ? 'currentColor' : 'none')}</span>${on ? '<span class="absolute bottom-[3px] w-1 h-1 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.9)]"></span>' : ''}${d ? dot() : ''}</div>`,
      create: `<div class="relative w-12 h-10"><div class="absolute inset-0 bg-white rounded-[14px] flex items-center justify-center text-black shadow-[0_0_18px_rgba(255,255,255,0.35)]">${I('Plus', 24, '', 4)}</div></div>` }],

  ['E', 'Blue light', 'The app’s blue as light: the active icon white over a blue glow inside its square, the Messages dot blue (a real count of unread chats), Create with a two-colour shadow.',
    { above: castShadow(30, 0.25),
      btn: (n, on, d) => `<div class="relative w-12 h-12 flex items-center justify-center">${on ? '<div class="absolute inset-0 rounded-2xl scale-110 bg-white/[0.07] overflow-hidden"><div class="absolute inset-x-2 -bottom-3 h-6 rounded-full bg-blue-500/60 blur-[10px]"></div></div>' : ''}<span class="relative ${on ? 'text-white' : 'text-zinc-500'}">${I(n, 24, '', on ? 2.75 : 2.25, on ? 'currentColor' : 'none')}</span>${d ? '<span class="absolute top-[6px] right-[4px] min-w-[16px] h-4 px-1 rounded-full bg-blue-500 text-[9.5px] font-black text-white flex items-center justify-center border-2 border-black">3</span>' : ''}</div>`,
      create: `<div class="relative w-12 h-10"><div class="absolute inset-0 bg-blue-500 rounded-[14px] -rotate-6 blur-[3px] opacity-60 -translate-x-1"></div><div class="absolute inset-0 bg-violet-600 rounded-[14px] rotate-6 blur-[3px] opacity-60 translate-x-1"></div><div class="absolute inset-0 bg-white rounded-[14px] flex items-center justify-center text-black">${I('Plus', 24, '', 4)}</div></div>` }],

  ['F', 'Thin icons', 'The same dock with finer, lighter icons (like the rest of the app’s buttons); the active one stays outlined but bright white with a faint glow, in today’s grey square.',
    { above: castShadow(46, 0.2),
      btn: (n, on, d) => `<div class="relative w-12 h-12 flex items-center justify-center">${on ? '<div class="absolute inset-0 bg-white/10 rounded-2xl scale-110"></div>' : ''}<span class="relative ${on ? 'text-white' : 'text-zinc-500'}" style="${on ? 'filter:drop-shadow(0 0 6px rgba(255,255,255,.55))' : ''}">${I(n, 24, '', on ? 2.25 : 1.6)}</span>${d ? dot() : ''}</div>`,
      create: `<div class="relative w-12 h-10"><div class="absolute inset-0 bg-blue-600 rounded-[14px] rotate-3 blur-[2px] opacity-40"></div><div class="absolute inset-0 bg-white rounded-[14px] flex items-center justify-center text-black">${I('Plus', 22, '', 3)}</div></div>` }],
];

const phone = ([id, title, note, o]) => `<div class="w-[390px]">
  <div class="text-[18px] font-black text-white">${id} · ${title}</div>
  <div class="text-[12.5px] text-zinc-400 mt-1 leading-snug h-[52px]">${note}</div>
  <div class="relative mt-2 rounded-b-[34px] overflow-hidden border border-white/10 border-t-0" style="height:${H}px">${screen(o)}</div>
  <div class="mt-3 rounded-2xl overflow-hidden border border-white/10 relative" style="height:120px">
    <div class="absolute left-0 top-0" style="width:390px;height:${H}px;transform-origin:0 0;transform:scale(1.5) translateY(-${H - 80}px)">${screen(o)}</div>
  </div></div>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d}</style></head>
<body class="p-8"><div class="text-[26px] font-black text-white">Dock · round 2</div>
<div class="text-[14px] text-zinc-400 mt-1 mb-6 max-w-[1250px]">Today’s dock in every option (same bar, cut corners, white Create tile, same icons in the same places); only shadows and icons change. A bright beach behind so the differences show. Under each phone, the left half of the dock at 1.5× to see the details.</div>
<div class="grid grid-cols-3 gap-x-10 gap-y-10">${options.map(phone).join('')}</div></body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const p = await browser.newPage({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: 1.5 });
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(__dirname, 'options-2.png'), fullPage: true });
  await browser.close();
})();
