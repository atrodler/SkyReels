// Share drawer, round 5 (owner 2026-12-06): more room under the search, QR with the
// author centred and the plain SkyReels cloud below; plus the app logo variants
// (based on the login page's blue tile with the cloud).
// Run: QR_MODULES=<folder with qrcode> node docs/history/design/share/round5.cjs → options-5.png + logos.png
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
const qrSvg = (size, { dots = false, color = '#000', hole = 0 } = {}) => {
  const { modules } = QRCode.create(LINK, { errorCorrectionLevel: hole ? 'H' : 'M' });
  const n = modules.size; const q = 2; const total = n + q * 2;
  const finder = (x, y) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  let out = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (!modules.get(x, y)) continue;
    if (hole && Math.abs(x - (n - 1) / 2) <= hole && Math.abs(y - (n - 1) / 2) <= hole) continue;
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


const ICON = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '../../../../public/icon-192.png')).toString('base64');
const disabledBar = `<div class="mt-auto px-4 pt-3 pb-5 flex items-center gap-2 shrink-0">
  <div class="flex-1 h-[42px] rounded-full bg-white/5 border border-white/10 flex items-center px-4 text-[13px] text-gray-600">Add a message…</div>
  <div class="h-[42px] px-5 rounded-full bg-white/10 text-gray-500 font-bold text-[14px] flex items-center gap-2">${I('Send', 15)}Send</div></div>`;
const copyRow = (done = false) => done
  ? `<div class="flex-1 min-w-0 h-[56px] rounded-[16px] bg-green-500/15 border border-green-500/40 flex items-center gap-2.5 px-2.5 text-white">
  <div class="w-[32px] h-[32px] rounded-[10px] bg-green-500/25 text-green-300 flex items-center justify-center shrink-0">${I('Check', 17)}</div>
  <div class="min-w-0"><div class="text-[13px] font-bold leading-tight text-green-300">Link copied</div><div class="text-[10.5px] text-gray-400 truncate">bsky.app/profile/alice.mock.test/post/3lbq…</div></div></div>`
  : wide('Link', 'Copy link', 'bsky.app/profile/alice.mock.test/post/3lbq…');
const actions = (copied = false) => `<div class="px-4 flex flex-col gap-2 shrink-0"><div class="flex">${copyRow(copied)}</div>
  <div class="flex gap-2">${wide('Share', 'Share to…', 'Other apps')}${wide('QrCode', 'QR code', 'Show it to scan')}</div></div>`;

const main = sheet(`${header()}${preview}${search()}${gap(8)}${grid(4, 2, 58)}${gap(18)}${actions()}${sendBar(2)}`, 640);
const mainNone = sheet(`${header()}${preview}${search()}${gap(8)}${grid(4, 2, 58, PEOPLE, { sel: false })}${gap(18)}${actions()}${disabledBar}`, 640);
const mainCopied = sheet(`${header()}${preview}${search()}${gap(8)}${grid(4, 2, 58, PEOPLE, { sel: false })}${gap(18)}${actions(true)}${disabledBar}`, 640);


// Share to: preview → Recent (wide, like option 5) → All (squares, like option 1) → All apps.
const APPS = [
  ['WhatsApp', '#25D366', I('MessageCircle', 22)], ['Telegram', '#2AABEE', I('Send', 20)], ['X', '#000', '<span class="text-[18px] font-black">𝕏</span>'],
  ['Facebook', '#1877F2', '<span class="text-[22px] font-black">f</span>'], ['Messenger', 'linear-gradient(135deg,#00B2FF,#A033FF)', I('Zap', 20)],
  ['Threads', '#000', '<span class="text-[20px] font-black">@</span>'], ['Reddit', '#FF4500', I('Bot', 20)], ['LinkedIn', '#0A66C2', '<span class="text-[16px] font-black">in</span>'],
  ['Email', '#4b5563', I('Mail', 20)], ['SMS', '#16a34a', I('MessageSquare', 20)],
];
const app = (name) => APPS.find((a) => a[0] === name);
const logo = ([, bg, icon], size = 40) => `<div class="rounded-full flex items-center justify-center text-white shrink-0 border border-white/10" style="width:${size}px;height:${size}px;background:${bg}">${icon}</div>`;
const appSquare = (a) => `<div class="h-[80px] rounded-[16px] bg-white/5 border border-white/10 flex flex-col items-center justify-center gap-2">${logo(a, 38)}<div class="text-[11px] font-bold text-white">${a[0]}</div></div>`;
const appWide = (a) => `<div class="flex-1 h-[56px] rounded-[16px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-2.5">${logo(a, 34)}<div class="text-[13px] font-bold text-white">${a[0]}</div></div>`;
const allApps = `<div class="mt-auto px-4 pb-6 pt-3"><div class="h-[56px] rounded-[16px] bg-white/10 border border-white/15 flex items-center justify-center gap-2.5 text-white"><div class="w-[34px] h-[34px] rounded-full bg-white/10 flex items-center justify-center">${I('Smartphone', 18)}</div><div><div class="text-[13px] font-bold">All apps</div><div class="text-[10.5px] text-gray-400">The phone's own menu</div></div></div></div>`;
const shareTo = (recent) => over(`${backHeader('Share to')}${preview}
  ${recent.length ? `${label('Recent')}<div class="flex gap-2 px-4 mb-4">${recent.map((n) => appWide(app(n))).join('')}</div>${label('All')}` : ''}
  <div class="grid grid-cols-4 gap-2 px-4">${APPS.filter((a) => !recent.includes(a[0])).map(appSquare).join('')}</div>${allApps}`, recent.length ? 640 : 560);
const share2 = shareTo(['WhatsApp', 'Telegram']);
const share0 = shareTo([]);
const share3 = over(`${backHeader('Share to')}${preview}
  ${label('Recent')}<div class="grid grid-cols-3 gap-2 px-4 mb-4">${['WhatsApp', 'Telegram', 'X'].map((n) => `<div class="h-[56px] rounded-[16px] bg-white/5 border border-white/10 flex items-center gap-1.5 px-2">${logo(app(n), 26)}<div class="text-[11.5px] font-bold text-white whitespace-nowrap">${n}</div></div>`).join('')}</div>
  ${label('All')}<div class="grid grid-cols-4 gap-2 px-4">${APPS.filter((a) => !['WhatsApp', 'Telegram', 'X'].includes(a[0])).map(appSquare).join('')}</div>${allApps}`, 640);

// ── Logo: the login page's cloud (lucide "cloud"), as vectors ──
const CLOUD = 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z';
const PLAY = 'M10.6 11.3v4.6l4-2.3z';
const cloud = (size, { fill = '#fff', stroke = null, play = null, sw = 2 } = {}) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none">
  <path d="${CLOUD}" ${stroke ? `fill="none" stroke="${stroke}" stroke-width="${sw}"` : `fill="${fill}" stroke="${fill}" stroke-width="2"`} stroke-linecap="round" stroke-linejoin="round"/>
  ${play ? `<path d="${PLAY}" fill="${play}" stroke="${play}" stroke-width="1.2" stroke-linejoin="round"/>` : ''}</svg>`;
const tileLogo = (size, bg, inner, { border = '' } = {}) => `<div class="flex items-center justify-center shrink-0" style="width:${size}px;height:${size}px;border-radius:${size * 0.28}px;background:${bg};${border}">${inner}</div>`;
const LOGOS = [
  ['L1 · Actual', 'El de la página de inicio: cuadrado azul con la nube blanca rellena. Ícono de la app y favicon hoy.', (s) => tileLogo(s, '#2563eb', cloud(s * 0.55)), '#000'],
  ['L2 · Degradé', 'La misma nube sobre un azul que pasa a violeta (los brillos de la página de inicio).', (s) => tileLogo(s, 'linear-gradient(145deg,#3b82f6,#7c3aed)', cloud(s * 0.55)), '#000'],
  ['L3 · Nube con play', 'La nube con un "play" calado: Bluesky + videos. Sirve para diferenciarse del ícono de Bluesky.', (s) => tileLogo(s, '#2563eb', cloud(s * 0.58, { play: '#2563eb' })), '#000'],
  ['L4 · Contorno', 'Solo la línea de la nube, blanca, sobre azul. Más liviano.', (s) => tileLogo(s, '#2563eb', cloud(s * 0.55, { stroke: '#fff', sw: 1.8 })), '#000'],
  ['L5 · Negro (sin color)', 'Nube blanca sobre negro, como el resto de la app. Para íconos y lugares sin color.', (s) => tileLogo(s, '#0a0a0a', cloud(s * 0.55), { border: 'border:1px solid rgba(255,255,255,0.15);' }), '#1f1f1f'],
  ['L6 · Blanco', 'Nube negra sobre blanco, para fondos claros (impresiones, el QR).', (s) => tileLogo(s, '#fff', cloud(s * 0.55, { fill: '#000' })), '#1f1f1f'],
  ['L7 · Solo la nube', 'Sin cuadrado: la nube sola, de un color. La versión mínima (pie del QR, pantallas de carga).', (s) => `<div style="width:${s}px;height:${s}px" class="flex items-center justify-center">${cloud(s * 0.8)}</div>`, '#000'],
  ['L8 · Nube con play, sin cuadrado', 'L3 sin el cuadrado: nube blanca con el play calado (transparente).', (s) => `<div style="width:${s}px;height:${s}px" class="flex items-center justify-center"><svg width="${s * 0.8}" height="${s * 0.8}" viewBox="0 0 24 24"><defs><mask id="m${s}"><rect width="24" height="24" fill="#fff"/><path d="${PLAY}" fill="#000" stroke="#000" stroke-width="1.2" stroke-linejoin="round"/></mask></defs><path d="${CLOUD}" fill="#fff" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" mask="url(#m${s})"/></svg></div>`, '#000'],
];
const wordmark = (logo) => `<div class="flex items-center gap-2.5">${logo}<span class="text-[22px] font-black tracking-tighter text-white">SkyReels</span></div>`;
// How each looks as a phone home-screen icon, small (favicon/tab) and with the name.
const logoCard = ([title, note, make, bg]) => `<div class="w-[390px]">
  <div class="rounded-[24px] border border-white/10 p-6 flex flex-col gap-5" style="background:${bg}">
    <div class="flex items-end gap-6">${make(120)}<div class="flex flex-col items-center gap-1.5">${make(60)}<div class="text-[11px] text-white/80">SkyReels</div></div>
      <div class="flex items-center gap-3">${make(32)}${make(16)}</div></div>
    ${wordmark(make(36))}</div>
  <h2 class="text-[18px] font-bold mt-3 mb-1">${title}</h2><p class="text-[13px] text-gray-400 leading-snug">${note}</p></div>`;

// ── QR: author centred, plain white cloud + SkyReels below, no logo in the code ──
const qrCard = `<div class="mx-auto mt-2 w-[300px] rounded-[28px] overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.5)]" style="background:linear-gradient(170deg,#7c3aed,#f97316)">
  <div class="p-6 flex flex-col items-center gap-4">
    <div class="flex flex-col items-center gap-2"><div class="w-[52px] h-[52px] rounded-full border-2 border-white/80 flex items-center justify-center text-white font-black text-[20px]" style="background:linear-gradient(135deg,#60a5fa,#7c3aed)">A</div>
      <div class="text-white text-center"><div class="text-[16px] font-black leading-tight">Alice Mock</div><div class="text-[12px] opacity-80">@alice.mock.test</div></div></div>
    <div class="bg-white rounded-[22px] p-3">${qrSvg(200, { dots: true, color: '#4c1d95' })}</div>
    <div class="flex items-center gap-1.5 text-white text-[13px] font-black">${cloud(20)}SkyReels</div></div></div>`;
const qrButtons = `<div class="mt-auto px-4 pb-6 flex gap-2">${btn('Download', 'Download')}${btn('Share', 'Share image', true)}</div>`;
const qr = over(`${backHeader('QR code')}${qrCard}<div class="text-center text-[12px] text-gray-400 mt-4">Point a phone's camera at it to open the post</div>${qrButtons}`, 700);
// Same card for a post whose photo is blue/teal (colors come from each post).
const qrCard2 = qrCard.replace('linear-gradient(170deg,#7c3aed,#f97316)', 'linear-gradient(170deg,#0ea5e9,#0f766e)').replace("color: '#4c1d95'", '').replace(/fill="#4c1d95"/g, 'fill="#134e4a"').replace(/stroke="#4c1d95"/g, 'stroke="#134e4a"');
const qr2 = over(`${backHeader('QR code')}${qrCard2}<div class="text-center text-[12px] text-gray-400 mt-4">Point a phone's camera at it to open the post</div>${qrButtons}`, 700);

const OPTIONS = [
  [main, 'Drawer principal', 'Con 8 px más entre la búsqueda y la grilla de personas.'],
  [mainNone, 'Nadie elegido', '"Send" gris y apagado.'],
  [mainCopied, 'Link copiado', 'Verde con "Link copied" por 2 segundos.'],
  [share2, 'Share to', 'Sin cambios (2 recientes; también puede ser 3).'],
  [qr, 'QR', 'Foto, nombre y @ centrados arriba. Abajo la nube blanca (vector, sin color) y "SkyReels". Sin logo en el centro del código.'],
  [qr2, 'QR · otro post', 'Los colores salen de la foto de cada post: este es un post con foto en tonos azul y verde agua.'],
];
const page = (title, lead, body, width) => `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">${title}</h1>
<p class="text-gray-400 text-[15px] mb-7" style="max-width:${width}px">${lead}</p>${body}</body></html>`;
const shoot = async (browser, html, name, width) => {
  const file = path.join(OUT, name + '.html');
  fs.writeFileSync(file, html);
  const p = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: 1.5 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
  await p.close();
  fs.unlinkSync(file);
};
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  await shoot(browser, page('Compartir post · ronda 5', 'Los cambios pedidos: más aire bajo la búsqueda, y el QR con el autor centrado y la nube de SkyReels abajo (sin color, sin logo en el centro).',
    `<div class="grid grid-cols-4 gap-x-8 gap-y-10 w-[1660px]">${OPTIONS.map(([p, t, d]) => `<div>${phone(p)}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div>`, 1660), 'options-5', 1740);
  await shoot(browser, page('Logo de SkyReels · variantes', 'Todas parten de la nube de la página de inicio (vectores, se ven nítidas en cualquier tamaño). En cada una: ícono grande, como ícono en la pantalla del teléfono, tamaño pestaña del navegador (32 y 16 px) y con el nombre.',
    `<div class="grid grid-cols-4 gap-x-8 gap-y-10 w-[1660px]">${LOGOS.map(logoCard).join('')}</div>`, 1660), 'logos', 1740);
  await browser.close();
})();
