// Share drawer, round 2 (owner 2026-12-06): one screen, no horizontal scroll, no QR /
// Save / Quote / Repost; D1's preview on top, then search, people grid (≤3 rows,
// multi-select), rounded-square actions, blue "Send (n)" with a message box.
// Run: node docs/history/design/share/round2.cjs → options-2.png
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

// E1: 4 columns × 2 rows, two wide tiles, Send bar always there.
const e1 = sheet(`${header()}${preview}${search()}${grid(4, 2, 58)}${gap(18)}
  ${tiles([COPY, SHARE_TO])}${sendBar(2)}`, 560);

// E2: 5 × 3 smaller avatars (15 people), 4 tiles (two favourite apps up front).
const e2 = sheet(`${header()}${preview}${search()}${grid(5, 3, 48)}${gap(16)}
  ${tiles([COPY, WA, TG, SHARE_TO])}${sendBar(2)}`, 640);

// E3: nothing chosen yet → actions at the bottom; choosing people swaps them for the Send bar.
const e3a = sheet(`${header()}${preview}${search()}${grid(4, 3, 54, PEOPLE, { sel: false })}${gap(18)}
  <div class="mt-auto pb-5">${tiles([COPY, SHARE_TO])}</div>`, 640);
const e3b = sheet(`${header()}${preview}${search()}${grid(4, 3, 54)}${gap(18)}${sendBar(2)}`, 640);

// E4: people as rounded-square cards, like the tiles (3 × 3).
const e4 = sheet(`${header()}${preview}${search()}
  <div class="grid grid-cols-3 gap-2 px-4">${PEOPLE.slice(0, 9).map(personCard).join('')}</div>${gap(10)}
  ${tiles([COPY, SHARE_TO])}${sendBar(2)}`, 720);

// E5: chosen people become chips in the search box ("To: …"), like an email; actions are wide tiles.
const e5 = sheet(`${header()}${preview}
  <div class="mx-4 mb-3 min-h-[44px] rounded-[14px] bg-white/5 border border-white/10 flex flex-wrap items-center gap-1.5 px-2 py-1.5 shrink-0">
    <span class="text-[13px] text-gray-500 pl-1 pr-0.5">To</span>${chip('Lucía', PEOPLE[0][1])}${chip('Sofi', PEOPLE[2][1])}<span class="text-[13px] text-gray-500 pl-1">Search…</span></div>
  ${label('Recent chats')}${grid(5, 1, 50)}${gap(10)}${label('Following')}${grid(5, 1, 50, PEOPLE.slice(5))}${gap(16)}
  ${tiles([wideTile('Link', 'Copy link', 'bsky.app/profile/alice…'), wideTile('Share', 'Share to…', 'Other apps')])}${sendBar(2)}`, 650);

// E6: searching: the grid shows only who matches; the actions stay where they are.
const MATCHES = [PEOPLE[1], ['Martina', 'linear-gradient(135deg,#f0abfc,#a21caf)'], PEOPLE[12], ['Marcos', 'linear-gradient(135deg,#a3e635,#4d7c0f)'], ['Maru', 'linear-gradient(135deg,#67e8f9,#0e7490)']];
const e6 = sheet(`${header()}${preview}${search('Ma', true)}${label('5 people')}${grid(4, 2, 58, MATCHES)}${gap(18)}
  ${tiles([COPY, SHARE_TO])}${sendBar(2)}`, 580);

// "Share to…": a second drawer on top with the apps + the phone's own menu (all installed apps).
const APPS = [
  ['WhatsApp', '#25D366', I('MessageCircle', 24)], ['Telegram', '#2AABEE', I('Send', 22)], ['X', '#000', '<span class="text-[20px] font-black">𝕏</span>'],
  ['Facebook', '#1877F2', '<span class="text-[24px] font-black">f</span>'], ['Messenger', 'linear-gradient(135deg,#00B2FF,#A033FF)', I('Zap', 22)],
  ['Threads', '#000', '<span class="text-[22px] font-black">@</span>'], ['Reddit', '#FF4500', I('Bot', 22)], ['LinkedIn', '#0A66C2', '<span class="text-[18px] font-black">in</span>'],
  ['Email', '#4b5563', I('Mail', 22)], ['SMS', '#16a34a', I('MessageSquare', 22)],
];
const appTile = ([name, bg, icon]) => `<div class="h-[84px] rounded-[16px] bg-white/5 border border-white/10 flex flex-col items-center justify-center gap-2">
  <div class="w-[40px] h-[40px] rounded-full flex items-center justify-center text-white" style="background:${bg}">${icon}</div><div class="text-[11px] font-bold text-white">${name}</div></div>`;
const shareTo = `<div class="absolute inset-0 bg-black/40"></div>` + sheet(`<div class="h-[46px] px-4 flex items-center shrink-0 gap-2"><div class="w-[30px] h-[30px] -ml-1 rounded-full bg-white/10 flex items-center justify-center text-white">${I('ChevronLeft', 18)}</div><h2 class="text-[18px] font-black text-white flex-1">Share to</h2><div class="w-[30px] h-[30px] rounded-full bg-white/10 flex items-center justify-center text-gray-300">${I('X', 16)}</div></div>
  ${preview}<div class="grid grid-cols-4 gap-2 px-4">${APPS.map(appTile).join('')}
  <div class="col-span-2 h-[84px] rounded-[16px] bg-white/10 border border-white/15 flex items-center justify-center gap-2.5 text-white"><div class="w-[40px] h-[40px] rounded-full bg-white/10 flex items-center justify-center">${I('Smartphone', 20)}</div><div><div class="text-[13px] font-bold">All apps</div><div class="text-[10.5px] text-gray-400">The phone's own menu</div></div></div></div>
  <p class="px-5 pt-4 text-[12px] text-gray-500 leading-snug">Each one opens that app with the post's link ready to send. "All apps" opens the phone's share menu (Instagram, Discord, Signal… whatever is installed).</p>`, 520);

const OPTIONS = [
  [e1, 'E1 · Grilla de 4 × 2', '8 personas grandes (tus chats recientes primero, después gente que seguís). Abajo dos cuadrados: Copy link y Share to…, y la barra de envío.'],
  [e2, 'E2 · Grilla de 5 × 3', '15 personas más chicas. Además de Copy link y Share to…, WhatsApp y Telegram a un toque (o las dos apps que más uses).'],
  [e3a, 'E3 · Sin elegir a nadie', 'Las acciones ocupan el fondo del drawer mientras no elegiste a nadie…'],
  [e3b, 'E3 · Con personas elegidas', '…y al elegir personas, en su lugar aparece la barra con el mensaje y "Send (2)". Menos cosas a la vez en pantalla.'],
  [e4, 'E4 · Personas en cuadrados', 'Cada persona es un cuadrado redondeado, igual que las acciones de abajo. Elegido = cuadrado azul con tilde. 3 × 3.'],
  [e5, 'E5 · Destinatarios en la búsqueda', 'Los elegidos aparecen como etiquetas dentro de la caja ("To: Lucía, Sofi"), como en un mail. Dos filas: chats recientes y gente que seguís. Acciones anchas con el link visible.'],
  [e6, 'E6 · Buscando', 'Cómo se ve al escribir: la grilla muestra solo a quien coincide (aplica a cualquier opción). Los ya elegidos siguen marcados aunque no coincidan.'],
  [shareTo, '"Share to…" (segundo drawer)', 'Se abre encima, con las apps más usadas en cuadrados y "All apps" = el menú del teléfono con todo lo instalado. Atrás vuelve al primer drawer.'],
];
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10">
<h1 class="text-[34px] font-black mb-1">Compartir post · ronda 2</h1>
<p class="text-gray-400 text-[15px] mb-7 max-w-[1700px]">Todo en una sola pantalla, sin scroll horizontal ni QR, sin Save/Quote/Repost. Arriba el preview de D1 y la búsqueda; personas en grilla (máximo 3 filas, varias a la vez, 🔒 = no acepta mensajes tuyos); acciones en cuadrados redondeados; "Send (n)" azul con el mensaje opcional. En todas hay 2 personas elegidas (Lucía y Sofi).</p>
<div class="grid grid-cols-4 gap-x-8 gap-y-10 w-[1660px]">${OPTIONS.map(([p, t, d]) => `<div>${phone(p)}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div>
</body></html>`;
(async () => {
  const file = path.join(OUT, 'round2.html');
  fs.writeFileSync(file, html);
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1740, height: 900 }, deviceScaleFactor: 1.5 });
  await page.goto('file://' + file, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, 'options-2.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
