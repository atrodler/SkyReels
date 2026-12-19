// Feeds tab round 2 (owner 2026-12-07): today's layout + topics at the bottom, right above the dock (never touched).
// Run: node docs/history/design/feeds/round2.cjs → options-2.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const I = (name, size = 16, cls = '', sw = 2) => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: sw }));
const PAL = [['#0f766e', '#5eead4'], ['#1e3a8a', '#60a5fa'], ['#7c2d12', '#fb923c'], ['#4c1d95', '#c084fc'], ['#14532d', '#86efac'],
  ['#831843', '#f9a8d4'], ['#0c4a6e', '#38bdf8'], ['#713f12', '#fde047'], ['#3f3f46', '#e4e4e7'], ['#7f1d1d', '#fca5a5'], ['#164e63', '#67e8f9'], ['#365314', '#bef264']];
const ph = (i, cls = '') => { const [a, b] = PAL[i % 12]; return `<div class="${cls} overflow-hidden relative" style="background:linear-gradient(${150 + i * 25}deg,${a},${b})"><div class="absolute rounded-full" style="left:${30 + (i * 31) % 40}%;top:${30 + (i * 17) % 40}%;width:60%;aspect-ratio:1;transform:translate(-50%,-50%);background:${b};opacity:.5"></div></div>`; };
const FEEDS = [
  ['Discover Art!', 'Art from all over Bluesky', 'artfeed.bsky.social', '12.4k', 3],
  ['Nature Photography', 'Landscapes, wildlife and more', 'nature.photos', '8.1k', 4],
  ['Science', 'Papers, labs and discoveries', 'scisky.social', '21k', 1],
  ['Birds!', 'All birds, all the time', 'birdwatch.bsky.social', '5.6k', 2],
  ['Film Photography', 'Analog, grain and light', 'filmshooters.net', '3.2k', 7],
  ['What\'s Cooking', 'Home cooking and recipes', 'cooks.bsky.social', '9.9k', 9],
  ['Gaming', 'Screenshots and clips', 'gamers.social', '14k', 5],
  ['Space 🔭', 'Telescopes and the night sky', 'astro.bsky.social', '4.4k', 6],
];
const SAVED = [0, 2, 3];

const header = `<div class="absolute top-0 inset-x-0 h-[52px] flex items-start justify-between px-3 pt-[6px] z-20 bg-[#0a0a0a]/90 border-b border-white/5">
  <div class="w-10 h-10 rounded-full bg-black/40 border border-white/10 flex items-center justify-center text-white">${I('Menu', 18)}</div>
  <div class="h-10 rounded-full bg-black/40 border border-white/10 flex items-center gap-2 px-1 text-white">
    <div class="w-9 flex justify-center text-gray-300">${I('Compass', 16)}</div><div class="h-8 px-3 rounded-full bg-white text-black text-[13px] font-bold flex items-center gap-1.5">${I('Grid3x3', 15)}Feeds</div>${I('TrendingUp', 16, 'text-gray-300')}<span class="w-px h-5 bg-white/15"></span>${I('Search', 16, 'text-gray-300 mr-2')}</div>
  <div class="w-10 h-10 rounded-full bg-black/40 border border-white/10 flex items-center justify-center text-white">${I('Bell', 17)}</div></div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[56px] bg-black flex items-center justify-around text-gray-400 z-20">${I('House', 20)}<div class="w-12 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white">${I('Compass', 22)}</div><div class="w-11 h-8 rounded-lg bg-white text-black flex items-center justify-center">${I('Plus', 20, '', 3)}</div>${I('MessageCircle', 20)}${I('User', 20)}</div>`;
const phone = (inner, over = '') => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 bg-black">${header}
  <div class="absolute inset-x-0 top-[52px] bottom-[56px] overflow-hidden px-3 py-2">${inner}</div>${over}${dock}</div>`;
const section = (title, count, color) => `<div class="flex items-center justify-between py-2.5 border-b border-white/5 mb-2"><div class="flex items-center gap-2.5"><span class="w-1 h-4 rounded-full ${color}"></span><span class="text-[12px] font-black tracking-[0.2em] text-white">${title}</span><span class="px-1.5 rounded bg-white/10 text-[10px] font-bold text-gray-300">${count}</span></div><div class="w-7 h-7 rounded-lg bg-white/5 flex items-center justify-center text-gray-400">${I('ChevronUp', 14)}</div></div>`;
const avatar = (i, s = 36) => `<div class="rounded-xl overflow-hidden shrink-0 border border-white/10" style="width:${s}px;height:${s}px">${ph(FEEDS[i][4], 'w-full h-full')}</div>`;
const card = (i, { saved = SAVED.includes(i), onHome = false, chevron = false, strip = false } = {}) => { const [n, d, h, subs] = FEEDS[i];
  return `<div class="relative rounded-xl border ${onHome ? 'bg-blue-500/10 border-blue-500/30' : saved ? 'bg-white/5 border-white/10' : 'bg-black/20 border-white/5'} p-2.5 mb-1.5">
  <div class="flex items-center gap-3">${avatar(i)}<div class="flex-1 min-w-0"><div class="flex items-center gap-1.5"><span class="text-[13px] font-bold text-white truncate">${n}</span>${onHome ? `<span class="px-1.5 h-[15px] rounded bg-blue-500 text-[8.5px] font-black text-white flex items-center gap-0.5">${I('Play', 7, '', 3)}ON HOME</span>` : ''}</div>
  <div class="text-[10px] text-gray-400 truncate">${d}</div><div class="text-[9px] uppercase tracking-wide mt-0.5"><span class="text-blue-400">@${h}</span><span class="text-gray-600"> · ${subs} likes</span></div></div>
  ${chevron ? `<div class="w-9 h-9 rounded-lg bg-white/5 flex items-center justify-center text-gray-300">${I('Play', 15, '', 2.5)}</div>` : `<div class="text-gray-600 px-1">${I('Info', 18)}</div>`}
  <div class="w-9 h-9 rounded-lg flex items-center justify-center border ${saved ? 'bg-blue-600 border-blue-500 text-white' : 'bg-white/5 border-white/5 text-gray-400'}">${I(saved ? 'BookmarkCheck' : 'Bookmark', 16)}</div></div>
  ${strip ? `<div class="grid grid-cols-4 gap-1 mt-2">${[0, 1, 2, 3].map(k => ph(FEEDS[i][4] + k * 3, 'h-[58px] rounded-lg')).join('')}</div>` : ''}</div>`; };

// Today's layout: Featured + Popular lists, as in the app.
const list = (a = [0, 1, 2, 3], b = [4, 5, 6, 7]) => `${section('FEATURED', a.length, 'bg-cyan-400')}${a.map(i => card(i)).join('')}${section('POPULAR', 46, 'bg-fuchsia-500')}${b.map(i => card(i)).join('')}`;
const fade = `<div class="absolute inset-x-0 bottom-[56px] h-[110px] bg-gradient-to-t from-black/85 to-transparent z-10 pointer-events-none"></div>`;
const over = (bar) => `${fade}<div class="absolute inset-x-0 bottom-[56px] z-20 pb-2.5">${bar}</div>`;
const T = [['All', 'Sparkles'], ['Art', 'Palette'], ['Nature', 'Leaf'], ['Photography', 'Camera'], ['Science', 'FlaskConical'], ['Animals', 'PawPrint'], ['Food', 'UtensilsCrossed'], ['Gaming', 'Gamepad2'], ['Books', 'BookOpen']];
const glass = 'bg-black/50 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.45)]';
const iconBtn = (ic, cls = 'text-gray-300') => `<div class="w-[34px] h-[32px] shrink-0 flex items-center justify-center ${cls}">${I(ic, 15)}</div>`;
const named = (n, ic, on) => `<div class="h-[32px] px-3 rounded-full shrink-0 flex items-center gap-1.5 text-[12px] font-bold ${on ? 'bg-white text-black' : 'text-gray-300'}">${I(ic, 13)}${n}</div>`;
const sep = `<span class="w-px h-5 bg-white/15 mx-0.5 shrink-0"></span>`;

// G1 · Explore's bar exactly: the chosen topic with its name, the rest icons, then "Choose topics".
const g1 = phone(list(), over(`<div class="flex justify-center"><div class="h-[42px] rounded-full ${glass} flex items-center px-1">${named('Art', 'Palette', true)}${T.filter(t => t[0] !== 'Art').slice(0, 7).map(t => iconBtn(t[1])).join('')}${sep}${iconBtn('SlidersHorizontal')}</div></div>`));

// G2 · Glass chips with names, one per topic, scrolling sideways.
const chip = (n, ic, on) => `<div class="h-[34px] px-3 rounded-full shrink-0 flex items-center gap-1.5 text-[12px] font-bold ${on ? 'bg-white text-black' : `${glass} text-white`}">${I(ic, 13)}${n}</div>`;
const g2 = phone(list([1, 4, 7, 5]), over(`<div class="flex gap-1.5 px-3 overflow-hidden">${T.map((t, k) => chip(t[0], t[1], k === 2)).join('')}</div>`));

// G3 · One glass bar, every topic with its name, scrolling; the edges fade.
const g3 = phone(list([0, 3, 2, 1]), over(`<div class="mx-3 relative h-[42px] rounded-full ${glass} flex items-center gap-0.5 px-1 overflow-hidden">${T.map((t, k) => named(t[0], t[1], k === 0)).join('')}<div class="absolute right-0 inset-y-0 w-12 bg-gradient-to-l from-black/90 to-transparent rounded-r-full"></div></div>`));

// G4 · Text-only tabs with a line under the chosen one, on a full-width glass strip (like a tab bar).
const g4 = phone(list([2, 0, 7, 6]), `${fade}<div class="absolute inset-x-0 bottom-[56px] z-20 h-[44px] ${glass.replace('shadow-[0_8px_30px_rgba(0,0,0,0.45)]', '')} border-x-0 border-b-0 flex items-end gap-5 px-4 overflow-hidden">${T.map((t, k) => `<div class="shrink-0 pb-2.5 text-[12.5px] font-bold ${k === 4 ? 'text-white border-b-2 border-white -mb-px' : 'text-gray-400'}">${t[0]}</div>`).join('')}</div>`);

// G5 · Compact: one glass button with the chosen topic (+ arrow) that opens the topics; a search button beside it.
const g5 = phone(list([6, 1, 0, 3]), over(`<div class="flex justify-center gap-2"><div class="h-[42px] px-4 rounded-full ${glass} flex items-center gap-2 text-[13px] font-bold text-white">${I('Gamepad2', 15)}Gaming<span class="text-gray-400">${I('ChevronUp', 15)}</span></div><div class="w-[42px] h-[42px] rounded-full ${glass} flex items-center justify-center text-white">${I('Search', 16)}</div></div>`));

// G6 · G1's shape with names under small icons (two lines), like the dock but smaller and glass.
const stack = (n, ic, on) => `<div class="w-[46px] shrink-0 flex flex-col items-center gap-0.5 py-1 rounded-2xl ${on ? 'bg-white text-black' : 'text-gray-300'}">${I(ic, 15)}<span class="text-[8.5px] font-bold truncate w-full text-center">${n}</span></div>`;
const g6 = phone(list([4, 2, 1, 5]), over(`<div class="flex justify-center"><div class="h-[50px] rounded-[22px] ${glass} flex items-center gap-0.5 px-1">${T.slice(0, 7).map((t, k) => stack(t[0] === 'Photography' ? 'Photos' : t[0], t[1], k === 4)).join('')}${sep}${iconBtn('SlidersHorizontal')}</div></div>`));

// G7 · G1 in a lighter look: white frosted glass with dark icons (stands out over the dark list).
const g7 = phone(list([1, 0, 2, 3]), over(`<div class="flex justify-center"><div class="h-[42px] rounded-full bg-white/80 backdrop-blur-xl border border-white/40 shadow-[0_8px_30px_rgba(0,0,0,0.5)] flex items-center px-1">
  <div class="h-[32px] px-3 rounded-full bg-black text-white flex items-center gap-1.5 text-[12px] font-bold">${I('Leaf', 13)}Nature</div>${T.filter(t => t[0] !== 'Nature').slice(0, 7).map(t => iconBtn(t[1], 'text-gray-700')).join('')}<span class="w-px h-5 bg-black/15 mx-0.5"></span>${iconBtn('SlidersHorizontal', 'text-gray-700')}</div></div>`));

const shot = `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0"><img src="data:image/png;base64,${fs.readFileSync(path.join(OUT, 'today.png')).toString('base64')}" class="w-full h-full"></div>`;
const OPTIONS = [
  [shot, 'Hoy', 'El layout original, que se mantiene en todas las opciones.'],
  [g1, 'G1 · Igual que Explore', 'La misma barra de Explore: el tema elegido con su nombre, los demás solo ícono y el botón para elegir temas. Las dos pestañas se sienten iguales.'],
  [g2, 'G2 · Chips de vidrio sueltos', 'Cada tema es un botoncito de vidrio con su nombre; se deslizan de costado. Más fácil de leer, ocupa todo el ancho.'],
  [g3, 'G3 · Barra con nombres', 'Una sola barra de vidrio con todos los nombres, que se desliza; el borde derecho se desvanece para mostrar que hay más.'],
  [g4, 'G4 · Pestañas de texto', 'Solo texto, con una línea bajo el elegido, sobre una franja de vidrio de lado a lado. Muy limpio, estilo revista.'],
  [g5, 'G5 · Un solo botón', 'Un botón con el tema elegido (Gaming ⌃) que abre la lista de temas, y al lado un botón para buscar feeds. Lo más compacto.'],
  [g6, 'G6 · Íconos con nombre', 'Como G1, pero cada ícono lleva su nombre chiquito abajo: se entiende cada tema sin tener que tocarlo.'],
  [g7, 'G7 · Vidrio claro', 'La forma de G1 en vidrio blanco con íconos oscuros: resalta sobre la lista oscura y se distingue de la barra de Explore.'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-2.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Feeds · temas abajo</h1>
<p class="text-gray-400 text-[15px] mb-7">El layout de hoy, con los temas flotando justo arriba del dock (el dock no cambia). Elegir un tema muestra Featured y Popular de ese tema.</p>
<div class="grid grid-cols-4 gap-x-8 gap-y-10 w-[1660px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1740, height: 900 }, deviceScaleFactor: 1.25 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, 'options-2.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
