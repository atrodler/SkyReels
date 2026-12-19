// Feeds tab round 3 (owner 2026-12-07, free hand): new ways to show topics above the dock.
// Run: node docs/history/design/feeds/round3.cjs → options-3.png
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

const list = (a = [0, 1, 2, 3], b = [4, 5, 6, 7]) => `${section('FEATURED', a.length, 'bg-cyan-400')}${a.map(i => card(i)).join('')}${section('POPULAR', 46, 'bg-fuchsia-500')}${b.map(i => card(i)).join('')}`;
const fade = (h = 120, c = 'from-black via-black/80') => `<div class="absolute inset-x-0 bottom-[56px] z-10 bg-gradient-to-t ${c} to-transparent pointer-events-none" style="height:${h}px"></div>`;
const over = (bar, h) => `${fade(h)}<div class="absolute inset-x-0 bottom-[56px] z-20 pb-2.5">${bar}</div>`;
const glass = 'bg-black/50 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.45)]';
const T = [['All', 'Sparkles', '#a1a1aa'], ['Art', 'Palette', '#c084fc'], ['Nature', 'Leaf', '#4ade80'], ['Photography', 'Camera', '#facc15'], ['Science', 'FlaskConical', '#38bdf8'], ['Animals', 'PawPrint', '#fb923c'], ['Food', 'UtensilsCrossed', '#f87171'], ['Gaming', 'Gamepad2', '#f472b6'], ['Books', 'BookOpen', '#a3e635']];

// D1 · Camera dial: the topic names in a row like a phone camera's modes (PHOTO · VIDEO · PORTRAIT);
// the one in the middle is chosen (white, bigger), the others fade towards the edges. Swipe on it to turn.
const dial = (sel) => `<div class="relative h-[40px] flex items-center justify-center gap-6 overflow-hidden" style="-webkit-mask-image:linear-gradient(90deg,transparent,#000 25%,#000 75%,transparent)">
  ${T.slice(Math.max(0, sel - 3), sel + 4).map(([n], k, a) => { const on = n === T[sel][0]; return `<span class="shrink-0 uppercase tracking-[0.18em] ${on ? 'text-[13px] font-black text-white' : 'text-[11px] font-bold text-gray-500'}">${n}</span>`; }).join('')}</div>
  <div class="flex justify-center -mt-1"><span class="w-1.5 h-1.5 rounded-full bg-yellow-400"></span></div>`;
const d1 = phone(list([1, 4, 0, 3]), over(dial(4), 150));

// D2 · Topic covers: a row of small rounded cards made of that topic's photos, with the name on them;
// the chosen one is a bit bigger with a white border.
const cover = ([n, ic], k, on) => `<div class="relative shrink-0 rounded-2xl overflow-hidden ${on ? 'w-[86px] h-[64px] ring-2 ring-white' : 'w-[74px] h-[56px] opacity-80'} border border-white/10"><div class="absolute inset-0">${ph(k * 3 + 1, 'w-full h-full')}</div><div class="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
  <div class="absolute left-1.5 bottom-1 flex items-center gap-1 text-[10px] font-black text-white">${I(ic, 10, '', 2.5)}${n === 'Photography' ? 'Photos' : n}</div></div>`;
const d2 = phone(list([2, 1, 4, 7]), over(`<div class="flex items-end gap-2 px-3 overflow-hidden">${T.slice(1, 7).map((t, k) => cover(t, k, k === 1)).join('')}</div>`, 140));

// D3 · Island: a small glass capsule with the topic; drag it up (or tap) and it grows into a grid of every topic.
const island = `<div class="flex justify-center"><div class="h-[38px] pl-2 pr-3 rounded-full ${glass} flex items-center gap-2 text-[12.5px] font-bold text-white"><span class="w-[26px] h-[26px] rounded-full bg-white text-black flex items-center justify-center">${I('Palette', 13)}</span>Art<span class="text-gray-500 text-[11px] font-medium">· 24 feeds</span><span class="text-gray-400">${I('ChevronsUp', 14)}</span></div></div>`;
const d3a = phone(list([0, 3, 1, 2]), over(island, 100));
const grid = `<div class="mx-3 rounded-[28px] ${glass} bg-black/60 p-3"><div class="w-9 h-1 rounded-full bg-white/20 mx-auto mb-3"></div><div class="grid grid-cols-4 gap-2">
  ${[...T, ['Space', 'Rocket'], ['Movies', 'Clapperboard'], ['Music', 'Music']].map(([n, ic], k) => `<div class="h-[64px] rounded-2xl flex flex-col items-center justify-center gap-1 ${k === 1 ? 'bg-white text-black' : 'bg-white/5 text-gray-200'}">${I(ic, 18)}<span class="text-[9.5px] font-bold">${n === 'Photography' ? 'Photos' : n}</span></div>`).join('')}</div></div>`;
const d3b = phone(list([0, 3, 1, 2]), `<div class="absolute inset-0 z-10 bg-black/30 backdrop-blur-[2px]"></div>${over(grid, 0)}`);

// D4 · Color: every topic has its own color; the chosen one tints a soft glow rising from above the dock
// (like Explore's ambient light) and the sections' accent bars. The bar is just colored dots + the name.
const dots = (sel) => `<div class="flex justify-center"><div class="h-[40px] px-3 rounded-full ${glass} flex items-center gap-3">${T.map(([n, , c], k) => k === sel ? `<span class="h-[28px] px-2.5 rounded-full flex items-center gap-1.5 text-[12px] font-black text-black" style="background:${c}">${n}</span>` : `<span class="w-2.5 h-2.5 rounded-full" style="background:${c};opacity:.8"></span>`).join('')}</div></div>`;
const tint = (c) => `<div class="absolute inset-x-0 bottom-[56px] h-[260px] z-10 pointer-events-none" style="background:radial-gradient(120% 100% at 50% 100%, ${c}55, transparent 70%)"></div>`;
const d4 = phone(list([1, 2, 4, 3]).replace(/bg-cyan-400|bg-fuchsia-500/g, 'bg-green-400'), `${fade(110)}${tint('#4ade80')}<div class="absolute inset-x-0 bottom-[56px] z-20 pb-2.5">${dots(2)}</div>`);

// D5 · Magnifier (like a Mac dock): icons only; as the finger slides along, the icon under it grows and its name
// pops up above it. Shown mid-slide on "Science".
const mag = [0.8, 0.9, 1.05, 1.3, 1.7, 1.3, 1.05, 0.9, 0.8];
const d5 = phone(list([4, 1, 2, 0]), over(`<div class="flex justify-center"><div class="relative h-[46px] px-2 rounded-[20px] ${glass} flex items-end gap-1.5 pb-1.5">
  ${T.map(([n, ic], k) => `<div class="relative flex flex-col items-center">${k === 4 ? `<div class="absolute -top-[40px] px-2 h-[22px] rounded-lg bg-white text-black text-[11px] font-black flex items-center whitespace-nowrap">${n}</div>` : ''}<div class="rounded-xl flex items-center justify-center ${k === 4 ? 'bg-white text-black' : 'bg-white/10 text-gray-200'}" style="width:${28 * mag[k]}px;height:${28 * mag[k]}px">${I(ic, Math.round(14 * mag[k]))}</div></div>`).join('')}</div></div>`, 130));

// D6 · Ticker: one line of big bold text, the topics written in a row like a headline ("ART  NATURE  SCIENCE …"),
// the chosen one in white, the others outlined; no box at all, just the fade behind.
const d6 = phone(list([3, 0, 1, 2]), over(`<div class="px-4 flex items-baseline gap-4 overflow-hidden whitespace-nowrap" style="-webkit-mask-image:linear-gradient(90deg,#000 80%,transparent)">${T.slice(1).map(([n], k) => `<span class="text-[24px] font-black tracking-tight uppercase ${k === 2 ? 'text-white' : 'text-transparent'}" style="${k === 2 ? '' : '-webkit-text-stroke:1px rgba(255,255,255,.35)'}">${n}</span>`).join('')}</div>`, 120));

// D7 · Stack of pinned topics as small round "stories" (icon in a ring, name under), the chosen ring glowing.
const d7 = phone(list([5, 6, 0, 1]), over(`<div class="flex gap-3 px-3 overflow-hidden">${T.slice(0, 7).map(([n, ic, c], k) => `<div class="shrink-0 flex flex-col items-center gap-1 w-[48px]"><div class="w-[46px] h-[46px] rounded-full p-[2px]" style="background:${k === 5 ? `conic-gradient(${c},#fff,${c})` : 'rgba(255,255,255,.12)'}"><div class="w-full h-full rounded-full bg-black/80 backdrop-blur flex items-center justify-center ${k === 5 ? 'text-white' : 'text-gray-400'}">${I(ic, 18)}</div></div><span class="text-[9.5px] font-bold ${k === 5 ? 'text-white' : 'text-gray-500'} truncate w-full text-center">${n === 'Photography' ? 'Photos' : n}</span></div>`).join('')}</div>`, 140));

const OPTIONS = [
  [d1, 'D1 · Dial de cámara', 'Los temas en fila como los modos de la cámara del celular (FOTO · VIDEO · RETRATO). El del medio es el elegido; deslizás sobre la fila para girarla. Sin cajas, muy liviano.'],
  [d2, 'D2 · Portadas', 'Cada tema es una tarjetita hecha con fotos de sus feeds y su nombre. La elegida es más grande y con borde blanco. Visual, como Explore.'],
  [d3a, 'D3 · Isla (cerrada)', 'Una cápsula chica con el tema y cuántos feeds tiene. Tocarla o arrastrarla hacia arriba…'],
  [d3b, 'D3 · Isla (abierta)', '…la hace crecer en una grilla con todos los temas. Elegís uno y se vuelve a achicar. Ocupa muy poco mientras mirás la lista.'],
  [d4, 'D4 · Color por tema', 'Cada tema tiene su color: el elegido tiñe una luz suave que sube desde el dock (como la luz ambiente de Explore) y las barritas de las secciones. La barra son puntos de color + el nombre.'],
  [d5, 'D5 · Lupa (dock de Mac)', 'Solo íconos; al pasar el dedo, el ícono bajo el dedo crece y su nombre aparece arriba. Soltás y queda elegido. Se ve mientras deslizás sobre "Science".'],
  [d6, 'D6 · Titular', 'Los temas escritos grandes en una línea, como un titular: el elegido en blanco, los demás solo con el contorno. Sin caja, se desliza de costado.'],
  [d7, 'D7 · Círculos tipo historias', 'Cada tema es un círculo con su ícono y nombre, como las historias; el elegido tiene un anillo de color. Familiar y fácil de tocar.'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-3.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Feeds · temas abajo, ideas nuevas</h1>
<p class="text-gray-400 text-[15px] mb-7">Mismo layout de hoy; los temas justo arriba del dock (que no cambia). Ideas menos "barra de botones".</p>
<div class="grid grid-cols-4 gap-x-8 gap-y-10 w-[1660px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1740, height: 900 }, deviceScaleFactor: 1.25 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, 'options-3.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
