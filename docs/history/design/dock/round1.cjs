// Dock, round 1 (owner 2026-12-08: "cómo mejorarías el dock? mostrame varios mock-ups").
// The bottom of the Home screen (a photo post with its caption and like bar) with today's dock and
// five ideas. Every option keeps the same five places (Home, Explore, Create, Messages, Profile).
// Run: node docs/history/design/dock/round1.cjs → options-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 22, cls = '', sw = 2.25, fill = 'none') => S.renderToStaticMarkup(R.createElement(icons[n], { size, className: cls, strokeWidth: sw, fill }));

const GRAD = 'linear-gradient(135deg,#3b82f6,#7c3aed)';
const ME = 'background:radial-gradient(circle at 30% 30%,#fde68a,#f59e0b 55%,#92400e)';
const PHOTO = `background:
  radial-gradient(60% 40% at 70% 25%, rgba(255,214,153,.9), transparent 60%),
  linear-gradient(180deg,#1e3a5f 0%,#3b5b7a 35%,#c27c4e 62%,#3a2a24 63%,#1a1410 100%)`;
const H = 340; // visible part of the phone (bottom)

// The post behind the dock: caption + side actions, as in the app.
const post = (bottom) => `
  <div class="absolute inset-0" style="${PHOTO}"></div>
  <div class="absolute inset-x-0 bottom-0 h-[200px] bg-gradient-to-t from-black/80 to-transparent"></div>
  <div class="absolute right-3 flex flex-col items-center gap-4 text-white" style="bottom:${bottom + 18}px">
    ${[['Heart', '2.4k'], ['MessageCircle', '86'], ['Repeat2', '41'], ['Send', '']].map(([n, c]) => `<div class="flex flex-col items-center gap-1">${I(n, 26, 'drop-shadow', 2)}<span class="text-[11px] font-bold">${c}</span></div>`).join('')}
  </div>
  <div class="absolute left-4 right-20 text-white" style="bottom:${bottom + 18}px">
    <div class="flex items-center gap-2"><div class="w-8 h-8 rounded-full border border-white/40" style="background:radial-gradient(circle at 30% 30%,#93c5fd,#2563eb)"></div><b class="text-[14px]">Ana Ríos</b><span class="text-[12px] text-white/70">@ana.bsky.social</span></div>
    <div class="text-[13px] mt-2 leading-snug">Golden hour over the bay 🌅 #photography</div>
  </div>`;

const phone = (id, title, note, inner) => `<div class="w-[390px]">
  <div class="text-[18px] font-black text-white">${id} · ${title}</div>
  <div class="text-[12.5px] text-zinc-400 mt-1 leading-snug h-[52px]">${note}</div>
  <div class="relative mt-2 rounded-b-[34px] overflow-hidden border border-white/10 border-t-0" style="height:${H}px">${inner}</div></div>`;

// ---- 0 · today ----------------------------------------------------------------------------------
const corner = (side) => `<div class="absolute ${side}-0 -top-8 w-8 h-8 bg-black" style="-webkit-mask-image:radial-gradient(circle at ${side === 'left' ? '100%' : '0%'} 0%, transparent 32px, black 32.5px)"></div>`;
const solidBar = (content, h = 56) => `<div class="absolute bottom-0 inset-x-0 bg-black" style="height:${h}px">${corner('left')}${corner('right')}${content}</div>`;
const today = () => {
  const btn = (n, on, dot) => `<div class="relative w-12 h-12 flex items-center justify-center">${on ? '<div class="absolute inset-0 bg-white/10 rounded-2xl scale-110"></div>' : ''}<span class="relative ${on ? 'text-white' : 'text-zinc-500'}">${I(n, 24, '', on ? 3 : 2.5, on ? 'currentColor' : 'none')}</span>${dot ? '<div class="absolute top-2.5 right-2.5 w-2 h-2 bg-red-500 rounded-full border-2 border-black"></div>' : ''}</div>`;
  const create = `<div class="relative w-12 h-10"><div class="absolute inset-0 bg-blue-600 rounded-[14px] rotate-3 blur-[2px] opacity-40"></div><div class="absolute inset-0 bg-white rounded-[14px] flex items-center justify-center text-black">${I('Plus', 24, '', 4)}</div></div>`;
  return `<div class="absolute inset-x-0 top-0" style="bottom:56px;border-radius:0 0 32px 32px;overflow:hidden">${post(0)}</div>
    ${solidBar(`<div class="flex justify-between items-center px-6 h-full">${btn('House', true)}${btn('Compass')}${create}${btn('MessageCircle', false, true)}${btn('User')}</div>`)}`;
};

// ---- A · refined (same bar) ---------------------------------------------------------------------
const refined = () => {
  const btn = (n, on, badge) => `<div class="relative w-12 h-12 flex flex-col items-center justify-center">
    <span class="${on ? 'text-white' : 'text-zinc-500'}">${I(n, 23, '', on ? 2.5 : 2)}</span>
    ${on ? '<span class="absolute bottom-[5px] w-[14px] h-[3px] rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.95)]"></span>' : ''}
    ${badge ? `<span class="absolute top-[7px] right-[5px] min-w-[16px] h-[16px] px-1 rounded-full bg-blue-500 text-[9.5px] font-black text-white flex items-center justify-center border-2 border-black">${badge}</span>` : ''}</div>`;
  const create = `<div class="w-[46px] h-[34px] rounded-[12px] flex items-center justify-center text-white shadow-[0_4px_16px_rgba(99,102,241,0.45)]" style="background:${GRAD}">${I('Plus', 22, '', 3)}</div>`;
  const me = `<div class="w-12 h-12 flex items-center justify-center"><div class="w-[26px] h-[26px] rounded-full border-2 border-zinc-600" style="${ME}"></div></div>`;
  return `<div class="absolute inset-x-0 top-0" style="bottom:56px;border-radius:0 0 32px 32px;overflow:hidden">${post(0)}</div>
    ${solidBar(`<div class="flex justify-between items-center px-6 h-full">${btn('House', true)}${btn('Compass')}${create}${btn('MessageCircle', false, 3)}${me}</div>`)}`;
};

// ---- B · floating glass pill, like the top tabs --------------------------------------------------
const pill = () => {
  const item = (n, label, on, badge) => on
    ? `<div class="h-[40px] px-4 rounded-full bg-white text-black flex items-center gap-2 shadow-lg">${I(n, 19, '', 2.5)}<span class="text-[13px] font-black">${label}</span></div>`
    : `<div class="relative w-[44px] h-[40px] flex items-center justify-center text-white/70">${I(n, 21, '', 2.25)}${badge ? `<span class="absolute top-[5px] right-[5px] min-w-[15px] h-[15px] px-1 rounded-full bg-blue-500 text-[9px] font-black text-white flex items-center justify-center">${badge}</span>` : ''}</div>`;
  return `${post(76)}
    <div class="absolute inset-x-0 bottom-0 h-[110px] bg-gradient-to-t from-black/70 to-transparent"></div>
    <div class="absolute bottom-[18px] left-1/2 -translate-x-1/2 h-[52px] px-1.5 rounded-full bg-black/55 backdrop-blur-2xl border border-white/15 shadow-[0_10px_40px_rgba(0,0,0,0.6)] flex items-center gap-1">
      ${item('House', 'Home', true)}${item('Compass')}
      <div class="w-[40px] h-[40px] rounded-full flex items-center justify-center text-white mx-0.5" style="background:${GRAD}">${I('Plus', 21, '', 3)}</div>
      ${item('MessageCircle', '', false, 3)}<div class="w-[44px] h-[40px] flex items-center justify-center"><div class="w-[25px] h-[25px] rounded-full border border-white/30" style="${ME}"></div></div>
    </div>`;
};

// ---- C · with names --------------------------------------------------------------------------------
const labels = () => {
  const item = (n, label, on, badge, avatar) => `<div class="relative flex-1 h-full flex flex-col items-center justify-center gap-[3px] ${on ? 'text-white' : 'text-zinc-500'}">
    ${on ? `<span class="absolute top-0 w-[28px] h-[2px] rounded-full" style="background:${GRAD};box-shadow:0 0 10px rgba(99,102,241,.9)"></span>` : ''}
    ${avatar ? `<div class="w-[23px] h-[23px] rounded-full border border-white/25" style="${ME}"></div>` : I(n, 22, '', on ? 2.5 : 2)}
    <span class="text-[10px] font-bold">${label}</span>
    ${badge ? `<span class="absolute top-[6px] left-1/2 ml-[5px] min-w-[15px] h-[15px] px-1 rounded-full bg-blue-500 text-[9px] font-black text-white flex items-center justify-center border-2 border-black">${badge}</span>` : ''}</div>`;
  return `<div class="absolute inset-x-0 top-0" style="bottom:60px;border-radius:0 0 32px 32px;overflow:hidden">${post(0)}</div>
    ${solidBar(`<div class="flex items-stretch h-full px-2">${item('House', 'Home', true)}${item('Compass', 'Explore')}
      <div class="flex-1 flex items-center justify-center"><div class="w-[46px] h-[36px] rounded-[12px] flex items-center justify-center text-white" style="background:${GRAD}">${I('Plus', 22, '', 3)}</div></div>
      ${item('MessageCircle', 'Messages', false, 3)}${item('', 'Profile', false, 0, true)}</div>`, 60)}`;
};

// ---- D · split: glass bar + a separate Create button ------------------------------------------------
const split = () => {
  const item = (n, on, badge, avatar) => `<div class="relative w-[52px] h-[44px] rounded-full flex items-center justify-center ${on ? 'bg-white/15 text-white' : 'text-white/65'}">
    ${avatar ? `<div class="w-[25px] h-[25px] rounded-full border border-white/30" style="${ME}"></div>` : I(n, 22, '', on ? 2.5 : 2.1)}
    ${badge ? `<span class="absolute top-[4px] right-[7px] min-w-[15px] h-[15px] px-1 rounded-full bg-blue-500 text-[9px] font-black text-white flex items-center justify-center">${badge}</span>` : ''}</div>`;
  return `${post(76)}
    <div class="absolute inset-x-0 bottom-0 h-[110px] bg-gradient-to-t from-black/70 to-transparent"></div>
    <div class="absolute bottom-[18px] left-4 h-[54px] px-1 rounded-full bg-black/55 backdrop-blur-2xl border border-white/15 shadow-[0_10px_40px_rgba(0,0,0,0.6)] flex items-center gap-0.5">
      ${item('House', true)}${item('Compass')}${item('MessageCircle', false, 3)}${item('', false, 0, true)}</div>
    <div class="absolute bottom-[18px] right-4 w-[54px] h-[54px] rounded-full flex items-center justify-center text-white border border-white/20 shadow-[0_8px_30px_rgba(99,102,241,0.55)]" style="background:${GRAD}">${I('Plus', 24, '', 3)}</div>`;
};

// ---- E · slim, hides while scrolling ----------------------------------------------------------------
const slim = () => {
  const item = (n, on, badge, avatar) => `<div class="relative w-11 h-11 flex items-center justify-center ${on ? 'text-white' : 'text-zinc-500'}">
    ${avatar ? `<div class="w-[22px] h-[22px] rounded-full ring-2 ring-zinc-700" style="${ME}"></div>` : I(n, 21, '', on ? 2.6 : 2, on ? 'currentColor' : 'none')}
    ${badge ? '<span class="absolute top-[9px] right-[9px] w-[8px] h-[8px] rounded-full bg-blue-500 shadow-[0_0_6px_rgba(59,130,246,.9)]"></span>' : ''}</div>`;
  return `<div class="absolute inset-x-0 top-0" style="bottom:46px;border-radius:0 0 26px 26px;overflow:hidden">${post(0)}</div>
    ${solidBar(`<div class="flex justify-between items-center px-7 h-full">${item('House', true)}${item('Compass')}
      <div class="w-[38px] h-[30px] rounded-[10px] p-[1.5px]" style="background:${GRAD}"><div class="w-full h-full rounded-[9px] bg-black flex items-center justify-center text-white">${I('Plus', 18, '', 3)}</div></div>
      ${item('MessageCircle', false, 1)}${item('', false, 0, true)}</div>`, 46)}
    <div class="absolute right-3 top-3 text-[10.5px] text-white/80 bg-black/50 backdrop-blur px-2 py-1 rounded-full">↓ scrolling: it slides away</div>`;
};

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d}</style></head>
<body class="p-8"><div class="text-[26px] font-black text-white">Dock · round 1</div>
<div class="text-[14px] text-zinc-400 mt-1 mb-6 max-w-[1250px]">The bottom of Home with a photo post. Same five places in every option. In all of them the Messages dot becomes a real count of unread chats (today the red dot is always on, even with nothing new), and Profile shows your own photo.</div>
<div class="grid grid-cols-3 gap-x-10 gap-y-8">
${phone('0', 'Today', 'Black bar with rounded corners cut into the post, white Create tile, active icon in a grey square, red dot always on.', today())}
${phone('A', 'Refined', 'Same bar and size. Active = white icon + a glowing blue line (like the Messages inbox). Create in the app’s blue → violet. Unread count. Your photo.', refined())}
${phone('B', 'Floating pill', 'The dock floats over the post as glass, shaped like the top tabs: the page you’re on in white with its name, the rest icons. Posts get the whole screen.', pill())}
${phone('C', 'With names', 'Icon + a small name under each, so it’s clear what every button does. The active one gets a gradient line on top.', labels())}
${phone('D', 'Split', 'A glass bar with the four pages on the left and Create as its own round button on the right, always under your thumb.', split())}
${phone('E', 'Slim', 'Shorter (46 px) so the post gets more room; it slides away while you scroll down and comes back when you scroll up or stop.', slim())}
</div></body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const p = await browser.newPage({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: 1.5 });
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(__dirname, 'options-1.png'), fullPage: true });
  await browser.close();
})();
