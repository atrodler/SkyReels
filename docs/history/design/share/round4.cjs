// Share drawer, round 4 (owner 2026-12-06): main drawer B, QR with the post's colors
// (author on top, our logo + name below, Download / Share), Share to = recent (wide) +
// all (squares) + All apps; plus suggestions.
// Run: QR_MODULES=<folder with qrcode> node docs/history/design/share/round4.cjs → options-4.png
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

const main = sheet(`${header()}${preview}${search()}${grid(4, 2, 58)}${gap(18)}${actions()}${sendBar(2)}`, 630);
const mainNone = sheet(`${header()}${preview}${search()}${grid(4, 2, 58, PEOPLE, { sel: false })}${gap(18)}${actions()}${disabledBar}`, 630);
const mainCopied = sheet(`${header()}${preview}${search()}${grid(4, 2, 58, PEOPLE, { sel: false })}${gap(18)}${actions(true)}${disabledBar}`, 630);

// QR with the post's colors: author on top, code, our logo + name.
const qrCard = (center) => `<div class="mx-auto mt-2 w-[300px] rounded-[28px] overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.5)]" style="background:linear-gradient(170deg,#7c3aed,#f97316)">
  <div class="p-6 flex flex-col items-center gap-4">
    <div class="flex items-center gap-2.5 self-stretch"><div class="w-[38px] h-[38px] rounded-full border-2 border-white/70 flex items-center justify-center text-white font-black" style="background:linear-gradient(135deg,#60a5fa,#7c3aed)">A</div>
      <div class="text-white min-w-0"><div class="text-[15px] font-black leading-tight">Alice Mock</div><div class="text-[12px] opacity-80">@alice.mock.test</div></div></div>
    <div class="relative bg-white rounded-[22px] p-3">${qrSvg(212, { dots: true, color: '#4c1d95', hole: center ? 4 : 0 })}
      ${center ? `<img src="${ICON}" class="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[46px] h-[46px] rounded-[12px]">` : ''}</div>
    <div class="flex items-center gap-2 text-white text-[13px] font-black"><img src="${ICON}" class="w-[20px] h-[20px] rounded-[5px]">SkyReels</div></div></div>`;
const qrButtons = `<div class="mt-auto px-4 pb-6 flex gap-2">${btn('Download', 'Download')}${btn('Share', 'Share image', true)}</div>`;
const qrA = over(`${backHeader('QR code')}${qrCard(false)}<div class="text-center text-[12px] text-gray-400 mt-4">Point a phone's camera at it to open the post</div>${qrButtons}`, 680);
const qrB = over(`${backHeader('QR code')}${qrCard(true)}<div class="text-center text-[12px] text-gray-400 mt-4">Point a phone's camera at it to open the post</div>${qrButtons}`, 680);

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

const OPTIONS = [
  [main, 'Drawer principal · B', 'Con "Other apps" debajo de Share to… Dos personas elegidas.'],
  [mainNone, 'Sugerencia · nadie elegido', 'Mientras no elegís a nadie, "Send" queda gris y apagado (no desaparece, así nada salta de lugar al elegir).'],
  [mainCopied, 'Sugerencia · link copiado', 'Al tocar Copy link, el botón se pone verde con "Link copied" por 2 segundos. Así sabés que funcionó sin que se cierre nada.'],
  ['', '', ''],
  [qrA, 'QR · colores del post', 'Los colores salen de la foto del post (cada post tiene los suyos). Arriba, quién lo publicó con su @; abajo, nuestro logo y "SkyReels". Botones: Download (guarda la tarjeta en tu galería) y Share image.'],
  [qrB, 'QR · con el logo en el centro', 'Igual, con el logo de SkyReels en el medio del código, como muchos QR de marcas. Se sigue escaneando bien (el código se hace más resistente para eso).'],
  ['', '', ''], ['', '', ''],
  [share2, 'Share to · recientes 2', 'El preview del post arriba (igual que en el drawer principal), "Recent" con tus 2 últimas apps en botones anchos, "All" con el resto en cuadrados y "All apps" abajo de todo (el menú del teléfono).'],
  [share3, 'Share to · recientes 3', 'Lo mismo con 3 recientes por fila, un poco más chicos.'],
  [share0, 'Share to · primera vez', 'Si todavía no compartiste nada, no aparece "Recent": solo todas las apps y "All apps". Se va llenando a medida que usás la app.'],
];
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10">
<h1 class="text-[34px] font-black mb-1">Compartir post · ronda 4</h1>
<p class="text-gray-400 text-[15px] mb-7 max-w-[1700px]">Fila 1: el drawer principal elegido (B) y dos sugerencias de cómo responde. Fila 2: el QR con los colores del post (sin texto del post ni "Bluesky"), con y sin logo en el centro. Fila 3: "Share to" con preview, recientes, todas y "All apps". Los QR son reales.</p>
<div class="grid grid-cols-4 gap-x-8 gap-y-10 w-[1660px]">${OPTIONS.map(([p, t, d]) => p ? `<div>${phone(p)}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>` : '<div></div>').join('')}</div>
</body></html>`;
(async () => {
  const file = path.join(OUT, 'round4.html');
  fs.writeFileSync(file, html);
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1740, height: 900 }, deviceScaleFactor: 1.5 });
  await page.goto('file://' + file, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, 'options-4.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
