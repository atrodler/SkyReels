// Share drawer, round 3 (owner 2026-12-06): E1's layout with E5's wide action tiles
// + QR; the QR sheet and alternatives for the "Share to" sheet.
// Run: node docs/history/design/share/round3.cjs → options-3.png
// Needs the `qrcode` package (npm i qrcode in a scratch folder; QR_MODULES points to it).
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const I = (name, size = 20, cls = '') => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: 2 }));

const PEOPLE = [
  ['Lucía', 'linear-gradient(135deg,#f97316,#db2777)'], ['Mateo', 'linear-gradient(135deg,#22d3ee,#2563eb)'],
  ['Sofi', 'linear-gradient(135deg,#a78bfa,#7c3aed)'], ['Tomás', 'linear-gradient(135deg,#34d399,#059669)'],
  ['Diego', 'linear-gradient(135deg,#f472b6,#8b5cf6)'], ['Cine Club', 'linear-gradient(135deg,#facc15,#ea580c)'],
  ['Ana', 'linear-gradient(135deg,#fb7185,#e11d48)'], ['Pablo', 'linear-gradient(135deg,#60a5fa,#4f46e5)'],
  ['Vale', 'linear-gradient(135deg,#2dd4bf,#0f766e)'], ['Juli', 'linear-gradient(135deg,#fde047,#ca8a04)'],
  ['Nico', 'linear-gradient(135deg,#c084fc,#6d28d9)'], ['Caro', 'linear-gradient(135deg,#fda4af,#be123c)'],
  ['Martín', 'linear-gradient(135deg,#93c5fd,#1d4ed8)'], ['Flor', 'linear-gradient(135deg,#86efac,#15803d)'],
  ['Leo', 'linear-gradient(135deg,#fdba74,#c2410c)'],
];
const SELECTED = new Set(['Lucía', 'Sofi']);
const LOCKED = new Set(['Cine Club']);

const behind = `<div class="absolute inset-0" style="background:linear-gradient(170deg,#1e3a8a 0%,#7c3aed 35%,#f97316 70%,#111 100%)"></div>`;
const phone = (inner) => `<div class="relative w-[390px] h-[800px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 bg-black">${behind}
  <div class="absolute inset-0 bg-black/60 backdrop-blur-sm"></div>${inner}</div>`;
const sheet = (inner, h) => `<div class="absolute left-0 right-0 bottom-0 rounded-t-[28px] bg-[#0a0a0a]/75 backdrop-blur-3xl border-t border-white/10 flex flex-col" style="height:${h}px">
  <div class="mx-auto mt-2 w-10 h-1.5 rounded-full bg-white/20 shrink-0"></div>${inner}</div>`;
const header = (text = 'Share post') => `<div class="h-[46px] px-4 flex items-center shrink-0"><h2 class="text-[18px] font-black text-white flex-1">${text}</h2><div class="w-[30px] h-[30px] rounded-full bg-white/10 flex items-center justify-center text-gray-300">${I('X', 16)}</div></div>`;
const preview = `<div class="mx-4 mb-3 p-2.5 rounded-[16px] bg-white/5 border border-white/10 flex items-center gap-3 shrink-0">
  <div class="w-[46px] h-[46px] rounded-[10px] shrink-0" style="background:linear-gradient(170deg,#7c3aed,#f97316)"></div>
  <div class="min-w-0 flex-1"><div class="text-[13px] font-bold text-white">Alice Mock <span class="text-gray-500 font-medium">@alice.mock.test</span></div><div class="text-[12px] text-gray-400 truncate">Atardecer en la costa 🌅</div></div></div>`;
const search = (text = 'Search people', typed = false) => `<div class="mx-4 mb-3 h-[40px] rounded-[14px] bg-white/5 border ${typed ? 'border-white/30' : 'border-white/10'} flex items-center gap-2 px-3 ${typed ? 'text-white' : 'text-gray-500'} text-[13px] shrink-0">${I('Search', 16, 'text-gray-400')}${text}${typed ? '<span class="w-px h-4 bg-blue-400"></span>' : ''}</div>`;
const label = (t, right = '') => `<div class="px-4 pb-2 flex items-center text-[11px] font-bold uppercase tracking-wider text-gray-500"><span class="flex-1">${t}</span>${right}</div>`;

const circle = ([name, bg], size, { sel = SELECTED.has(name), lock = LOCKED.has(name) } = {}) => `<div class="flex flex-col items-center gap-1.5 min-w-0">
  <div class="relative rounded-full flex items-center justify-center text-white font-black ${sel ? 'ring-[2.5px] ring-blue-500 ring-offset-2 ring-offset-[#0d0d0d]' : ''}" style="width:${size}px;height:${size}px;background:${bg};font-size:${size * 0.36}px">${name[0]}
  ${sel ? `<div class="absolute -bottom-0.5 -right-0.5 w-[20px] h-[20px] rounded-full bg-blue-500 border-2 border-[#0d0d0d] flex items-center justify-center">${I('Check', 11)}</div>` : ''}
  ${lock ? `<div class="absolute inset-0 rounded-full bg-black/55 flex items-center justify-center">${I('Lock', 15)}</div>` : ''}</div>
  <div class="text-[11px] ${sel ? 'text-white font-bold' : lock ? 'text-gray-600' : 'text-gray-400'} truncate max-w-full">${name}</div></div>`;
const grid = (cols, rows, size, people = PEOPLE, opts) => `<div class="grid gap-y-3 px-3" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${people.slice(0, cols * rows).map((p) => circle(p, size, opts)).join('')}</div>`;
// People as rounded-square cards (same shape as the action tiles).
const personCard = ([name, bg]) => { const sel = SELECTED.has(name), lock = LOCKED.has(name); return `<div class="relative h-[86px] rounded-[16px] border ${sel ? 'bg-blue-500/15 border-blue-500/50' : 'bg-white/5 border-white/10'} flex flex-col items-center justify-center gap-1.5">
  <div class="relative w-[40px] h-[40px] rounded-full flex items-center justify-center text-white font-black text-[15px]" style="background:${bg}">${name[0]}${lock ? `<div class="absolute inset-0 rounded-full bg-black/55 flex items-center justify-center">${I('Lock', 14)}</div>` : ''}</div>
  <div class="text-[11px] ${sel ? 'text-white font-bold' : 'text-gray-400'} truncate max-w-[90%]">${name}</div>
  ${sel ? `<div class="absolute top-1.5 right-1.5 w-[18px] h-[18px] rounded-full bg-blue-500 flex items-center justify-center text-white">${I('Check', 11)}</div>` : ''}</div>`; };

const tile = (icon, name, { h = 64, sub = '', accent = false, brand = '' } = {}) => `<div class="flex-1 rounded-[16px] border ${accent ? 'bg-blue-500/15 border-blue-500/30 text-blue-300' : 'bg-white/5 border-white/10 text-white'} flex flex-col items-center justify-center gap-1.5" style="height:${h}px">
  ${brand ? `<div class="w-[26px] h-[26px] rounded-full flex items-center justify-center text-white" style="background:${brand}">${icon}</div>` : I(icon, 20)}<div class="text-[11px] font-bold">${name}</div>${sub ? `<div class="text-[10px] text-gray-500 -mt-1">${sub}</div>` : ''}</div>`;
const wideTile = (icon, name, sub) => `<div class="flex-1 h-[56px] rounded-[16px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-3 text-white">
  <div class="w-[32px] h-[32px] rounded-[10px] bg-white/[0.08] flex items-center justify-center shrink-0">${I(icon, 17)}</div>
  <div class="min-w-0"><div class="text-[13px] font-bold leading-tight">${name}</div><div class="text-[10.5px] text-gray-500 truncate">${sub}</div></div></div>`;
const tiles = (items, cls = 'px-4') => `<div class="flex gap-2 ${cls} shrink-0">${items.join('')}</div>`;
const COPY = tile('Link', 'Copy link');
const SHARE_TO = tile('Share', 'Share to…');
const WA = tile(I('MessageCircle', 15), 'WhatsApp', { brand: '#25D366' });
const TG = tile(I('Send', 14), 'Telegram', { brand: '#2AABEE' });

const sendBar = (n, { disabled = false } = {}) => `<div class="mt-auto px-4 pt-3 pb-5 flex items-center gap-2 shrink-0">
  <div class="flex-1 h-[42px] rounded-full bg-white/5 border border-white/10 flex items-center px-4 text-[13px] text-gray-500">Add a message…</div>
  <div class="h-[42px] px-5 rounded-full ${disabled ? 'bg-white/10 text-gray-500' : 'bg-blue-500 text-white shadow-[0_0_16px_rgba(59,130,246,0.5)]'} font-bold text-[14px] flex items-center gap-2">${I('Send', 15)}Send${n ? ` (${n})` : ''}</div></div>`;
const gap = (h) => `<div class="shrink-0" style="height:${h}px"></div>`;
const chip = (name, bg) => `<div class="h-[28px] pl-1 pr-2 rounded-full bg-blue-500/20 border border-blue-500/40 flex items-center gap-1.5 text-[12px] font-bold text-white shrink-0"><div class="w-[20px] h-[20px] rounded-full flex items-center justify-center text-[10px] font-black" style="background:${bg}">${name[0]}</div>${name}${I('X', 12, 'text-blue-200')}</div>`;


const QRCode = require(process.env.QR_MODULES ? path.join(process.env.QR_MODULES, 'qrcode') : 'qrcode');
const LINK = 'https://bsky.app/profile/alice.mock.test/post/3lbqzxk2abc2x';
const qrSvg = (size, { dots = false, color = '#000' } = {}) => {
  const { modules } = QRCode.create(LINK, { errorCorrectionLevel: 'M' });
  const n = modules.size; const q = 2; const total = n + q * 2;
  const finder = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  let out = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!modules.get(x, y)) continue;
    if (dots && !finder(x, y)) out += `<circle cx="${x + q + 0.5}" cy="${y + q + 0.5}" r="0.42"/>`;
    else if (!dots || !finder(x, y)) out += `<rect x="${x + q}" y="${y + q}" width="1.02" height="1.02"/>`;
  }
  if (dots) for (const [fx, fy] of [[0, 0], [n - 7, 0], [0, n - 7]]) {
    out += `<rect x="${fx + q + 0.5}" y="${fy + q + 0.5}" width="6" height="6" rx="1.8" fill="none" stroke="${color}" stroke-width="1"/><rect x="${fx + q + 2}" y="${fy + q + 2}" width="3" height="3" rx="0.9"/>`;
  }
  return `<svg viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" fill="${color}" shape-rendering="${dots ? 'geometricPrecision' : 'crispEdges'}">${out}</svg>`;
};

// E5-style wide tiles: small rounded icon box + name + one line under it.
const wide = (icon, name, sub, { accent = false } = {}) => `<div class="flex-1 min-w-0 h-[56px] rounded-[16px] ${accent ? 'bg-blue-500/15 border-blue-500/30' : 'bg-white/5 border-white/10'} border flex items-center gap-2.5 px-2.5 text-white">
  <div class="w-[32px] h-[32px] rounded-[10px] bg-white/[0.08] flex items-center justify-center shrink-0">${I(icon, 17)}</div>
  <div class="min-w-0"><div class="text-[13px] font-bold leading-tight truncate">${name}</div>${sub ? `<div class="text-[10.5px] text-gray-500 truncate">${sub}</div>` : ''}</div></div>`;
// Three in a row: no second line, smaller icon box, so the names fit.
const wide3 = (icon, name) => `<div class="flex-1 min-w-0 h-[52px] rounded-[16px] bg-white/5 border border-white/10 flex items-center justify-center gap-2 px-2 text-white">
  <div class="w-[28px] h-[28px] rounded-[9px] bg-white/[0.08] flex items-center justify-center shrink-0">${I(icon, 15)}</div><div class="text-[12.5px] font-bold whitespace-nowrap">${name}</div></div>`;
const backHeader = (title) => `<div class="h-[46px] px-4 flex items-center shrink-0 gap-2"><div class="w-[30px] h-[30px] -ml-1 rounded-full bg-white/10 flex items-center justify-center text-white">${I('ChevronLeft', 18)}</div><h2 class="text-[18px] font-black text-white flex-1">${title}</h2><div class="w-[30px] h-[30px] rounded-full bg-white/10 flex items-center justify-center text-gray-300">${I('X', 16)}</div></div>`;
const over = (inner, h) => `<div class="absolute inset-0 bg-black/40"></div>` + sheet(inner, h);
const btn = (icon, name, primary = false) => `<div class="flex-1 h-[46px] rounded-full ${primary ? 'bg-white text-black' : 'bg-white/10 text-white border border-white/10'} font-bold text-[13px] flex items-center justify-center gap-2">${I(icon, 16)}${name}</div>`;

// Main drawer: E1 + E5's tiles + QR.
const mainA = sheet(`${header()}${preview}${search()}${grid(4, 2, 58)}${gap(18)}
  ${tiles([wide3('Link', 'Copy link'), wide3('Share', 'Share to'), wide3('QrCode', 'QR code')], 'px-4')}${sendBar(2)}`, 570);
const mainB = sheet(`${header()}${preview}${search()}${grid(4, 2, 58)}${gap(18)}
  <div class="px-4 flex flex-col gap-2 shrink-0"><div class="flex">${wide('Link', 'Copy link', 'bsky.app/profile/alice.mock.test/post/3lbq…')}</div>
  <div class="flex gap-2">${wide('Share', 'Share to…', 'WhatsApp, Telegram…')}${wide('QrCode', 'QR code', 'Show it to scan')}</div></div>${sendBar(2)}`, 630);

// QR sheets.
const author = `<div class="flex items-center gap-2.5"><div class="w-[34px] h-[34px] rounded-full flex items-center justify-center text-white font-black" style="background:linear-gradient(135deg,#60a5fa,#7c3aed)">A</div>
  <div><div class="text-[14px] font-bold text-black leading-tight">Alice Mock</div><div class="text-[12px] text-black/50">@alice.mock.test</div></div></div>`;
const q1 = over(`${backHeader('QR code')}
  <div class="mx-auto mt-2 w-[290px] rounded-[26px] bg-white p-5 flex flex-col items-center gap-4 shadow-[0_10px_40px_rgba(0,0,0,0.5)]">
    ${author}${qrSvg(230)}<div class="text-[12px] text-black/50 font-medium">Atardecer en la costa 🌅</div></div>
  <div class="text-center text-[12px] text-gray-400 mt-4">Point a phone's camera at it to open the post</div>
  <div class="mt-auto px-4 pb-6 flex gap-2">${btn('Download', 'Save image')}${btn('Share', 'Share image', true)}</div>`, 680);
const q2 = over(`${backHeader('QR code')}
  <div class="mx-auto mt-2 w-[300px] rounded-[28px] overflow-hidden relative shadow-[0_10px_40px_rgba(0,0,0,0.5)]" style="background:linear-gradient(170deg,#7c3aed,#f97316)">
    <div class="p-6 flex flex-col items-center gap-4">
      <div class="text-white text-center"><div class="text-[16px] font-black">Alice Mock</div><div class="text-[12px] opacity-80">Atardecer en la costa 🌅</div></div>
      <div class="bg-white rounded-[22px] p-3">${qrSvg(200, { dots: true, color: '#4c1d95' })}</div>
      <div class="flex items-center gap-1.5 text-white/90 text-[12px] font-bold">${I('Cloud', 14)}SkyReels · Bluesky</div></div></div>
  <div class="mt-auto px-4 pb-6 flex gap-2">${btn('Download', 'Save image')}${btn('Share', 'Share image', true)}</div>`, 680);
const q3 = over(`${backHeader('QR code')}
  <div class="flex-1 flex flex-col items-center justify-center gap-5 px-6">
    <div class="bg-white rounded-[24px] p-4">${qrSvg(250)}</div>
    <div class="text-center"><div class="text-[15px] font-bold text-white">Scan to open the post</div><div class="text-[12px] text-gray-500 mt-1">The screen stays bright while this is open</div></div></div>
  <div class="px-4 pb-6">${wide('Link', 'Copy link', 'bsky.app/profile/alice.mock.test/post/3lbq…')}</div>`, 640);
const q4 = over(`${backHeader('QR code')}${preview}
  <div class="mx-4 rounded-[22px] bg-white/5 border border-white/10 p-5 flex flex-col items-center gap-3">
    <div class="bg-white rounded-[18px] p-3">${qrSvg(190, { dots: true })}</div>
    <div class="flex gap-1.5 p-1 rounded-full bg-white/5 border border-white/10">${['#000', '#2563eb', '#7c3aed', '#db2777', '#ea580c'].map((c, i) => `<div class="w-[26px] h-[26px] rounded-full ${i === 0 ? 'ring-2 ring-white ring-offset-2 ring-offset-[#111]' : ''}" style="background:${c}"></div>`).join('')}</div>
    <div class="text-[11px] text-gray-500">Color of the code</div></div>
  <div class="mt-auto px-4 pb-6 flex gap-2">${btn('Download', 'Save image')}${btn('Share', 'Share image', true)}</div>`, 700);

// Share-to sheets.
const APPS = [
  ['WhatsApp', '#25D366', I('MessageCircle', 22)], ['Telegram', '#2AABEE', I('Send', 20)], ['X', '#000', '<span class="text-[18px] font-black">𝕏</span>'],
  ['Facebook', '#1877F2', '<span class="text-[22px] font-black">f</span>'], ['Messenger', 'linear-gradient(135deg,#00B2FF,#A033FF)', I('Zap', 20)],
  ['Threads', '#000', '<span class="text-[20px] font-black">@</span>'], ['Reddit', '#FF4500', I('Bot', 20)], ['LinkedIn', '#0A66C2', '<span class="text-[16px] font-black">in</span>'],
  ['Email', '#4b5563', I('Mail', 20)], ['SMS', '#16a34a', I('MessageSquare', 20)],
];
const app = (name) => APPS.find((a) => a[0] === name);
const logo = ([, bg, icon], size = 40) => `<div class="rounded-full flex items-center justify-center text-white shrink-0 border border-white/10" style="width:${size}px;height:${size}px;background:${bg}">${icon}</div>`;
const appSquare = (a) => `<div class="h-[84px] rounded-[16px] bg-white/5 border border-white/10 flex flex-col items-center justify-center gap-2">${logo(a)}<div class="text-[11px] font-bold text-white">${a[0]}</div></div>`;
const appWide = (a) => `<div class="h-[56px] rounded-[16px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-2.5">${logo(a, 34)}<div class="text-[13px] font-bold text-white">${a[0]}</div></div>`;
const appCircle = (a, size = 52) => `<div class="flex flex-col items-center gap-1.5">${logo(a, size)}<div class="text-[11px] text-gray-300">${a[0]}</div></div>`;
const allApps = (cls = '') => `<div class="${cls} h-[56px] rounded-[16px] bg-white/10 border border-white/15 flex items-center justify-center gap-2.5 text-white"><div class="w-[34px] h-[34px] rounded-full bg-white/10 flex items-center justify-center">${I('Smartphone', 18)}</div><div><div class="text-[13px] font-bold">All apps</div><div class="text-[10.5px] text-gray-400">The phone's own menu</div></div></div>`;

const s1 = over(`${backHeader('Share to')}${preview}<div class="grid grid-cols-4 gap-2 px-4">${APPS.map(appSquare).join('')}</div>
  <div class="px-4 mt-2">${allApps('w-full')}</div>`, 560);
const s2 = over(`${backHeader('Share to')}${preview}<div class="grid grid-cols-2 gap-2 px-4">${APPS.map(appWide).join('')}</div>
  <div class="px-4 mt-2">${allApps('w-full')}</div>`, 560);
const s3 = over(`${backHeader('Share to')}${preview}
  ${label('Messages')}<div class="grid grid-cols-4 gap-y-3 px-3 mb-4">${['WhatsApp', 'Telegram', 'Messenger', 'SMS'].map((n) => appCircle(app(n))).join('')}</div>
  ${label('Social')}<div class="grid grid-cols-4 gap-y-3 px-3 mb-4">${['X', 'Threads', 'Facebook', 'Reddit', 'LinkedIn'].map((n) => appCircle(app(n))).join('')}</div>
  <div class="px-4 flex gap-2">${wide('Mail', 'Email', 'With the link')}${wide('Smartphone', 'All apps', "Phone's menu")}</div>`, 640);
const s4 = over(`${backHeader('Share to')}
  ${label('Text that will be sent')}<div class="mx-4 mb-4 rounded-[16px] bg-white/5 border border-white/20 p-3 text-[13px] text-white leading-snug">Atardecer en la costa 🌅 — Alice Mock on Bluesky<br><span class="text-blue-400">bsky.app/profile/alice.mock.test/post/3lbq…</span><span class="inline-block w-px h-4 bg-blue-400 align-middle ml-0.5"></span>
  <div class="text-right text-[10.5px] text-gray-500 mt-1">You can edit it</div></div>
  <div class="grid grid-cols-5 gap-y-3 px-2">${APPS.map((a) => appCircle(a, 46)).join('')}</div>
  <div class="px-4 mt-4">${allApps('w-full')}</div>`, 560);
const s5 = over(`${backHeader('Share to')}${preview}
  ${label('Recent')}<div class="flex gap-2 px-4 mb-4">${['WhatsApp', 'Telegram'].map((n) => `<div class="flex-1">${appWide(app(n))}</div>`).join('')}</div>
  ${label('All')}<div class="grid grid-cols-5 gap-y-3 px-2">${APPS.filter((a) => !['WhatsApp', 'Telegram'].includes(a[0])).map((a) => appCircle(a, 44)).join('')}</div>
  <div class="px-4 mt-4">${allApps('w-full')}</div>`, 560);
const s6 = over(`${backHeader('Share to')}${preview}<div class="mx-4 rounded-[18px] bg-white/5 border border-white/10 overflow-hidden">
  ${['WhatsApp', 'Telegram', 'X', 'Threads', 'Email'].map((n) => `<div class="flex items-center gap-3 px-3.5 py-2.5 border-b border-white/[0.06] last:border-b-0">${logo(app(n), 32)}<div class="flex-1 text-[14px] font-bold text-white">${n}</div>${I('ChevronRight', 16, 'text-gray-600')}</div>`).join('')}</div>
  <div class="px-4 mt-2">${allApps('w-full')}</div>`, 560);

const OPTIONS = [
  [mainA, 'Drawer · A', 'E1 con los botones anchos de E5 en una fila: Copy link, Share to… y QR code.'],
  [mainB, 'Drawer · B', 'Igual, pero Copy link ocupa toda la fila con el link a la vista; Share to… y QR code debajo, mitad y mitad.'],
  ['', '', ''], ['', '', ''],
  [q1, 'QR · 1 Tarjeta blanca', 'Tarjeta blanca con el autor arriba, el código y el texto del post. Abajo: guardar la tarjeta como imagen o compartirla.'],
  [q2, 'QR · 2 Con los colores del post', 'La tarjeta toma los colores de la foto del post, como las de Instagram; el código con puntitos redondos.'],
  [q3, 'QR · 3 Solo el código', 'El código grande y nada más, pensado para mostrar el teléfono a otra persona. La pantalla no se apaga mientras está abierto.'],
  [q4, 'QR · 4 Elegís el color', 'El código dentro de una tarjeta de vidrio, y abajo elegís de qué color hacerlo antes de guardarlo o compartirlo.'],
  [s1, 'Share to · 1 Cuadrados', 'La de la ronda anterior: logos en cuadrados redondeados, 4 por fila, y "All apps" (el menú del teléfono) al final.'],
  [s2, 'Share to · 2 Anchos', 'Los botones anchos de E5 (logo + nombre), 2 por fila. Igual que los del drawer principal.'],
  [s3, 'Share to · 3 Por tipo', 'Separadas en "Messages" (WhatsApp, Telegram…) y "Social" (X, Threads…). Email y All apps abajo.'],
  [s4, 'Share to · 4 Con el texto', 'Arriba se ve (y se puede cambiar) el texto que se va a mandar junto al link. Después las apps.'],
  [s5, 'Share to · 5 Recientes primero', 'Las que más usás van primero y grandes; el resto, más chicas abajo.'],
  [s6, 'Share to · 6 Lista corta', 'Una lista con las 5 más comunes y "All apps" para el resto. La más simple.'],
];
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10">
<h1 class="text-[34px] font-black mb-1">Compartir post · ronda 3</h1>
<p class="text-gray-400 text-[15px] mb-7 max-w-[1700px]">Arriba, el drawer principal (E1 con los botones de E5 + QR). Después, lo que se abre encima al tocar "QR code" (4 opciones; los códigos son reales y abren el post) y al tocar "Share to…" (6 opciones). En las dos, la flecha de arriba o "atrás" vuelve al drawer principal.</p>
<div class="grid grid-cols-4 gap-x-8 gap-y-10 w-[1660px]">${OPTIONS.map(([p, t, d]) => p ? `<div>${phone(p)}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>` : '<div></div>').join('')}</div>
</body></html>`;
(async () => {
  const file = path.join(OUT, 'round3.html');
  fs.writeFileSync(file, html);
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1740, height: 900 }, deviceScaleFactor: 1.5 });
  await page.goto('file://' + file, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, 'options-3.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
