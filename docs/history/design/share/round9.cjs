// Share drawer round 9 (owner 2026-12-06): the SAME layout as today (title, preview, search,
// people, Copy link, Share to + QR, message + Send) drawn in the post menu's style; the
// search and the people grid share one card. Run: node docs/history/design/share/round9.cjs → options-9.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const SHOTS = path.join(__dirname, '../../../../tests/__screenshots__/linux/mobile');
const I = (name, size = 16, cls = '') => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: 2 }));
const img = (file) => `data:image/png;base64,${fs.readFileSync(path.join(SHOTS, file)).toString('base64')}`;

const PEOPLE = [
  ['Lucía', 'linear-gradient(135deg,#f97316,#db2777)'], ['Mateo', 'linear-gradient(135deg,#22d3ee,#2563eb)'],
  ['Sofi', 'linear-gradient(135deg,#a78bfa,#7c3aed)'], ['Tomás', 'linear-gradient(135deg,#34d399,#059669)'],
  ['Diego', 'linear-gradient(135deg,#f472b6,#8b5cf6)'], ['Ana', 'linear-gradient(135deg,#fb7185,#e11d48)'],
  ['Pablo', 'linear-gradient(135deg,#60a5fa,#4f46e5)'], ['Vale', 'linear-gradient(135deg,#2dd4bf,#0f766e)'],
];
const SEL = new Set(['Lucía', 'Sofi']);

const behind = `<div class="absolute inset-0" style="background:linear-gradient(170deg,#134e4a 0%,#115e59 45%,#0b2b2a 100%)"></div>
  <div class="absolute left-[60px] top-[170px] w-[420px] h-[420px] rounded-full" style="background:#5eead4;opacity:.55"></div>`;
const phone = (inner) => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 bg-black">${behind}
  <div class="absolute inset-0 bg-black/60 backdrop-blur-sm"></div>${inner}</div>`;
// Same sheet as the post menu.
const sheet = (inner) => `<div class="absolute left-0 right-0 bottom-0 bg-[#0a0a0a]/60 backdrop-blur-3xl saturate-150 rounded-t-[35px] border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] pb-4">
  <div class="w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-4"></div><div class="px-3 flex flex-col gap-2.5">${inner}</div></div>`;
const card = (inner, cls = '') => `<div class="bg-white/5 rounded-xl border border-white/5 overflow-hidden ${cls}">${inner}</div>`;
const tile = (icon, label, { active = false, brand = '' } = {}) => `<div class="flex flex-col items-center justify-center gap-1.5 h-[60px] rounded-xl border ${active ? 'bg-emerald-500/15 border-emerald-400/30' : 'bg-white/5 border-white/5'}">
  ${brand ? `<div class="w-[20px] h-[20px] rounded-full flex items-center justify-center text-white" style="background:${brand}">${I(icon, 11)}</div>` : I(icon, 16, active ? 'text-emerald-400' : 'text-white/90')}
  <span class="text-[10px] font-bold leading-none ${active ? 'text-emerald-300' : 'text-gray-300'}">${label}</span></div>`;
const tiles = (items, cols = 4) => `<div class="grid gap-1.5" style="grid-template-columns:repeat(${cols},minmax(0,1fr))">${items.join('')}</div>`;
const row = (icon, label, { sub = '', right = I('ChevronRight', 16, 'text-gray-600'), brand = '' } = {}) => `<div class="flex items-center gap-3 px-3.5 h-[43px] border-b border-white/5 last:border-0">
  ${brand ? `<div class="w-[20px] h-[20px] rounded-full flex items-center justify-center text-white shrink-0" style="background:${brand}">${I(icon, 11)}</div>` : I(icon, 18, 'text-gray-400 shrink-0')}
  <div class="flex-1 min-w-0"><div class="text-[13px] font-bold text-white leading-tight">${label}</div>${sub ? `<div class="text-[10.5px] text-gray-500 truncate">${sub}</div>` : ''}</div>${right}</div>`;
const smallLabel = (icon, t) => `<div class="flex items-center gap-1 px-1 mb-[5px] h-[13px] text-gray-500">${I(icon, 11.5)}<span class="text-[10px] font-bold text-gray-400 leading-none">${t}</span></div>`;
const searchBox = (cls = '') => `<div class="h-[34px] rounded-[12px] bg-black/25 border border-white/[0.06] flex items-center gap-2 px-2.5 text-gray-500 text-[12px] ${cls}">${I('Search', 14, 'text-gray-500')}Search people</div>`;
const avatar = ([name, bg], size = 44) => { const sel = SEL.has(name); return `<div class="flex flex-col items-center gap-1 min-w-0">
  <div class="relative rounded-full flex items-center justify-center text-white font-black ${sel ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-[#151515]' : ''}" style="width:${size}px;height:${size}px;background:${bg};font-size:${size * .36}px">${name[0]}
  ${sel ? `<div class="absolute -bottom-0.5 -right-0.5 w-[17px] h-[17px] rounded-full bg-blue-500 border-2 border-[#151515] flex items-center justify-center text-white">${I('Check', 10)}</div>` : ''}</div>
  <span class="text-[10px] font-bold ${sel ? 'text-white' : 'text-gray-400'} truncate max-w-full">${name}</span></div>`; };
const seeMore = (size = 44) => `<div class="flex flex-col items-center gap-1"><div class="rounded-full bg-white/[0.08] border border-white/10 flex items-center justify-center text-gray-300" style="width:${size}px;height:${size}px">${I('Ellipsis', 18)}</div><span class="text-[10px] font-bold text-gray-400">+12</span></div>`;
const peopleGrid = (n = 7, size = 44) => `<div class="grid grid-cols-4 gap-y-2.5">${PEOPLE.slice(0, n).map((p) => avatar(p, size)).join('')}${seeMore(size)}</div>`;
const preview = card(`<div class="flex items-center gap-2.5 p-2"><div class="w-[38px] h-[38px] rounded-lg shrink-0" style="background:linear-gradient(170deg,#14b8a6,#5eead4)"></div>
  <div class="min-w-0 flex-1"><div class="text-[12px] font-bold text-white">Bob Mock <span class="text-gray-500 font-medium">@bob.mock.test</span></div><div class="text-[11px] text-gray-400 truncate">A portrait photo with a caption that is long enough…</div></div></div>`);
const sendBar = (n = 2) => `<div class="flex gap-1.5"><div class="flex-1 h-[40px] rounded-xl bg-white/5 border border-white/5 flex items-center px-3 text-[12px] text-gray-500">Add a message…</div>
  <div class="h-[40px] px-4 rounded-xl ${n ? 'bg-blue-500 text-white' : 'bg-white/5 text-gray-500'} flex items-center gap-1.5 text-[12px] font-bold">${I('Send', 14)}Send${n ? ` (${n})` : ''}</div></div>`;


// Pieces in the menu's style, in today's order.
const title = (small = false) => small
  ? `<div class="flex items-center px-1 -mt-1"><span class="flex-1 text-[13px] font-bold text-white">Share post</span><div class="w-[26px] h-[26px] rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-gray-400">${I('X', 13)}</div></div>`
  : '';
const iconBox = (icon, green = false) => `<div class="w-[30px] h-[30px] rounded-lg ${green ? 'bg-emerald-500/15' : 'bg-white/[0.06]'} flex items-center justify-center shrink-0">${I(icon, 16, green ? 'text-emerald-400' : 'text-gray-300')}</div>`;
const copyRow = (copied = false) => card(`<div class="flex items-center gap-2.5 px-2.5 h-[48px] ${copied ? 'bg-emerald-500/10' : ''}">${iconBox(copied ? 'Check' : 'Link', copied)}
  <div class="min-w-0 flex-1"><div class="text-[12.5px] font-bold ${copied ? 'text-emerald-300' : 'text-white'} leading-tight">${copied ? 'Link copied' : 'Copy link'}</div><div class="text-[10.5px] text-gray-500 truncate">bsky.app/profile/bob.mock.test/post/portrait</div></div></div>`);
const halfCard = (icon, name, sub) => card(`<div class="flex items-center gap-2.5 px-2.5 h-[48px]">${iconBox(icon)}<div class="min-w-0"><div class="text-[12.5px] font-bold text-white leading-tight">${name}</div><div class="text-[10.5px] text-gray-500">${sub}</div></div></div>`, 'flex-1');
const halfTile = (icon, name) => `<div class="flex-1">${tile(icon, name)}</div>`;
const people = (label = false) => card(`<div class="p-2.5 flex flex-col gap-2.5">${label ? smallLabel('Send', 'Send to') : ''}${searchBox()}${peopleGrid()}</div>`);

const build = ({ titled = true, label = false, tilesRow = false, copied = false, n = 2 }) => sheet([
  title(titled),
  preview,
  people(label),
  copyRow(copied),
  tilesRow ? `<div class="flex gap-1.5">${halfTile('Share', 'Share to…')}${halfTile('QrCode', 'QR code')}</div>`
           : `<div class="flex gap-1.5">${halfCard('Share', 'Share to…', 'Other apps')}${halfCard('QrCode', 'QR code', 'Show it to scan')}</div>`,
  sendBar(n),
].join(''));

const s1 = build({ titled: true });
const s1copied = build({ titled: true, copied: true, n: 0 });
const s2 = build({ titled: false });
const s3 = build({ titled: true, label: true, tilesRow: true });

// "Share to" view of S1, same style.
const appTile = (icon, name, brand) => tile(icon, name, { brand });
const shareTo = sheet([
  `<div class="flex items-center gap-2 px-1 -mt-1"><div class="w-[26px] h-[26px] rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-gray-400">${I('ChevronLeft', 15)}</div><span class="flex-1 text-[13px] font-bold text-white">Share to</span></div>`,
  preview,
  `<div>${smallLabel('Clock', 'Recent')}${tiles([appTile('MessageCircle', 'WhatsApp', '#25D366'), appTile('Send', 'Telegram', '#229ED9')], 4)}</div>`,
  `<div>${smallLabel('LayoutGrid', 'All')}${tiles([appTile('X', 'X', '#000'), appTile('Facebook', 'Facebook', '#1877F2'), appTile('AtSign', 'Threads', '#000'), appTile('MessageSquare', 'Reddit', '#FF4500'),
    appTile('Linkedin', 'LinkedIn', '#0A66C2'), appTile('Mail', 'Email', '#6b7280'), appTile('MessageSquareText', 'SMS', '#22c55e'), tile('Ellipsis', 'All apps')], 4)}</div>`,
].join(''));

const shot = (file) => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0"><img src="${img(file)}" class="w-full h-full"></div>`;
const OPTIONS = [
  [shot('drawer-share.png'), 'Hoy · Share', 'Como es ahora. Mismo orden en todas las propuestas: título, post, búsqueda, personas, Copy link, Share to + QR, mensaje + Send.'],
  [shot('drawer-context-menu.png'), 'Referencia · menú de tres puntos', 'El estilo a imitar: vidrio más transparente, tarjetas grises finas (rounded-xl), letra chica en negrita, íconos grises, cuadritos de 60 px.'],
  [phone(s1), 'S1 · Mismo diseño, estilo del menú', 'Todo en su lugar, con el vidrio, las tarjetas y la letra del menú. El título queda chico ("Share post" + X pequeña). La búsqueda y las personas comparten una tarjeta de fondo.'],
  [phone(s1copied), 'S1 · Al copiar el link', 'La tarjeta de Copy link se tiñe de verde y dice "Link copied" por 2 segundos. Send gris hasta elegir a alguien.'],
  [phone(s2), 'S2 · Igual, sin título', 'Como S1 pero sin la fila del título (el menú tampoco tiene): empieza directo con el post. Se cierra deslizando, tocando afuera o con atrás.'],
  [phone(s3), 'S3 · Con etiqueta y cuadritos', 'Como S1, con "Send to" chiquito arriba de la búsqueda (como "After 6 seconds" en el menú), y Share to / QR code como los cuadritos del menú (ícono arriba, nombre abajo).'],
  [phone(shareTo), '"Share to" con este estilo', 'Cómo se vería la pantalla "Share to" dentro del mismo cajón: etiquetas chicas "Recent" / "All" y las apps como cuadritos del menú. El QR y "See more" seguirían la misma idea.'],
];
const page = (title, lead, body, width) => `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">${title}</h1>
<p class="text-gray-400 text-[15px] mb-7" style="max-width:${width}px">${lead}</p>${body}</body></html>`;
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-9.html');
  fs.writeFileSync(file, page('Compartir post · ronda 9', 'El mismo cajón de compartir de siempre (mismo orden), dibujado con el estilo del menú de tres puntos.',
    `<div class="grid grid-cols-4 gap-x-8 gap-y-10 w-[1660px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div>`, 1660));
  const p = await browser.newPage({ viewport: { width: 1740, height: 900 }, deviceScaleFactor: 1.5 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, 'options-9.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
