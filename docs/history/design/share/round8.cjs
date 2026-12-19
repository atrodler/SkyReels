// Share drawer round 8 (owner 2026-12-06): the share drawer in the post menu's style
// (three dots, ContextMenuDrawer): no title, 4 quick tiles, cards bg-white/5 rounded-xl,
// rows with chevrons, small bold labels. Run: node docs/history/design/share/round8.cjs → options-8.png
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

// M1: the menu's layout as is: quick tiles on top, then a people card, then send.
const m1 = sheet([
  tiles([tile('Link', 'Copy link'), tile('Share', 'Share to…'), tile('QrCode', 'QR code'), tile('Ellipsis', 'More apps')]),
  card(`<div class="p-2.5 flex flex-col gap-2.5">${searchBox()}${peopleGrid()}</div>`),
  sendBar(),
].join(''));

// M2: like the menu's playback card: small labels over each part; apps as brand tiles.
const m2 = sheet([
  preview,
  card(`<div class="px-2.5 py-2">${smallLabel('Send', 'Send to')}<div class="flex flex-col gap-2.5">${searchBox()}${peopleGrid()}</div></div>`),
  `<div>${smallLabel('Share', 'Share to')}${tiles([tile('MessageCircle', 'WhatsApp', { brand: '#25D366' }), tile('Send', 'Telegram', { brand: '#229ED9' }), tile('X', 'X', { brand: '#000' }), tile('Ellipsis', 'All apps')])}</div>`,
  sendBar(),
].join(''));

// M3: the menu's rows: people first, then Copy link / Share to / QR as rows with chevrons.
const m3 = sheet([
  card(`<div class="p-2.5 flex flex-col gap-2.5">${searchBox()}${peopleGrid()}</div>`),
  card(row('Link', 'Copy link', { sub: 'bsky.app/profile/bob.mock.test/post/portrait', right: `<span class="text-[11px] font-bold text-gray-500">Copy</span>` }) + row('Share', 'Share to…', { sub: 'WhatsApp, Telegram, X…' }) + row('QrCode', 'QR code', { sub: 'Show it to scan' })),
  sendBar(),
].join(''));

// M4: M1 with "Copy link" just tapped: the tile turns green, like Hide/Save turn blue in the menu.
const m4 = sheet([
  tiles([tile('Check', 'Link copied', { active: true }), tile('Share', 'Share to…'), tile('QrCode', 'QR code'), tile('Ellipsis', 'More apps')]),
  card(`<div class="p-2.5 flex flex-col gap-2.5">${searchBox()}${peopleGrid()}</div>`),
  sendBar(0),
].join(''));

const shot = (file) => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0"><img src="${img(file)}" class="w-full h-full"></div>`;
const OPTIONS = [
  [shot('drawer-context-menu.png'), 'Referencia · menú de tres puntos', 'Así es hoy el menú: sin título, cuatro cuadritos arriba, tarjetas grises translúcidas, letra chica en negrita, filas con flechita.'],
  [shot('drawer-share.png'), 'Hoy · Share', 'El de compartir: título grande con X, cajas más altas y redondeadas, letra más grande. Por eso se siente de otra familia.'],
  [phone(m1), 'M1 · Cuadritos arriba', 'Igual que el menú: arriba cuatro cuadritos (Copy link, Share to…, QR code, More apps = el menú del sistema). Debajo, una tarjeta con la búsqueda y las personas; abajo, mensaje + Send. Sin título ni X (se cierra deslizando o tocando afuera, como el menú).'],
  [phone(m4), 'M1 · Al copiar el link', 'El cuadrito se pone verde y dice "Link copied", como en el menú se marcan Save u Hide. Send queda gris hasta elegir a alguien.'],
  [phone(m2), 'M2 · Con etiquetas chicas', 'Como la tarjeta de reproducción del menú: cada parte con su nombre chiquito arriba ("Send to", "Share to"). La vista previa del post queda arriba en una fila compacta. Las apps (WhatsApp, Telegram, X, All apps) son cuadritos directamente.'],
  [phone(m3), 'M3 · Con filas', 'Primero las personas; después Copy link, Share to… y QR code como las filas del menú (las de Mute), con su flechita. Más parecido a la parte de abajo del menú.'],
];
const page = (title, lead, body, width) => `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">${title}</h1>
<p class="text-gray-400 text-[15px] mb-7" style="max-width:${width}px">${lead}</p>${body}</body></html>`;
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-8.html');
  fs.writeFileSync(file, page('Compartir post · ronda 8', 'El cajón de compartir con el estilo del menú de tres puntos. Arriba a la izquierda, los dos como son hoy.',
    `<div class="grid grid-cols-3 gap-x-8 gap-y-10 w-[1240px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div>`, 1240));
  const p = await browser.newPage({ viewport: { width: 1320, height: 900 }, deviceScaleFactor: 1.5 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, 'options-8.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
