// Explore round 3 (owner 2026-12-07): C2 with the content under the header and the topics at the bottom, over the content.
// Run: node docs/history/design/explore/round3.cjs → options-3.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const SHOTS = path.join(__dirname, '../../../../tests/__screenshots__/linux/mobile');
const I = (name, size = 16, cls = '', sw = 2) => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: sw }));
const img = (file) => `data:image/png;base64,${fs.readFileSync(path.join(SHOTS, file)).toString('base64')}`;

// Fake "photos": a gradient and a soft shape.
const PAL = [['#0f766e', '#5eead4'], ['#1e3a8a', '#60a5fa'], ['#7c2d12', '#fb923c'], ['#4c1d95', '#c084fc'], ['#14532d', '#86efac'],
  ['#831843', '#f9a8d4'], ['#0c4a6e', '#38bdf8'], ['#713f12', '#fde047'], ['#3f3f46', '#e4e4e7'], ['#7f1d1d', '#fca5a5'], ['#164e63', '#67e8f9'], ['#365314', '#bef264']];
const photo = (i, cls = '', style = '') => { const [a, b] = PAL[i % PAL.length]; const x = 20 + (i * 37) % 60, y = 25 + (i * 23) % 50;
  return `<div class="${cls.includes("absolute") ? "" : "relative"} overflow-hidden ${cls}" style="background:linear-gradient(${150 + i * 20}deg,${a},${b});${style}">
  <div class="absolute rounded-full" style="left:${x}%;top:${y}%;width:55%;aspect-ratio:1;transform:translate(-50%,-50%);background:${b};opacity:.55"></div>
  <div class="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/50 to-transparent"></div></div>`; };
const NAMES = ['Lucía', 'Mateo', 'Sofi', 'Tomás', 'Diego', 'Ana', 'Pablo', 'Vale', 'Juan', 'Mia', 'Leo', 'Emma'];
const av = (i, size = 18) => `<div class="rounded-full border border-white/40 shrink-0" style="width:${size}px;height:${size}px;background:linear-gradient(135deg,${PAL[(i + 3) % 12][1]},${PAL[(i + 5) % 12][0]})"></div>`;
const likes = (i) => `${(i * 137) % 900 + 40}`;
const meta = (i) => `<div class="absolute left-1.5 bottom-1.5 flex items-center gap-1 text-[10px] font-bold text-white">${I('Heart', 10, '', 2.5)}${likes(i)}</div>`;
const vid = `<div class="absolute right-1.5 top-1.5 text-white drop-shadow">${I('Play', 11, '', 2.5)}</div>`;

const header = `<div class="absolute top-0 inset-x-0 h-[54px] flex items-center justify-between px-3 z-20">
  <div class="w-10 h-10 rounded-full bg-black/40 backdrop-blur border border-white/10 flex items-center justify-center text-white">${I('Menu', 18)}</div>
  <div class="h-10 rounded-full bg-black/40 backdrop-blur border border-white/10 flex items-center gap-2 px-1 text-white">
    <div class="h-8 px-3 rounded-full bg-white text-black text-[13px] font-bold flex items-center gap-1.5">${I('Compass', 15)}Explore</div>${I('Grid3x3', 16, 'text-gray-300')}${I('TrendingUp', 16, 'text-gray-300')}<span class="w-px h-5 bg-white/15"></span>${I('Search', 16, 'text-gray-300 mr-2')}</div>
  <div class="w-10 h-10 rounded-full bg-black/40 backdrop-blur border border-white/10 flex items-center justify-center text-white">${I('Bell', 17)}</div></div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[56px] bg-black flex items-center justify-around text-gray-400 z-20">${I('House', 20)}<div class="w-12 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white">${I('Compass', 22)}</div><div class="w-11 h-8 rounded-lg bg-white text-black flex items-center justify-center">${I('Plus', 20, '', 3)}</div>${I('MessageCircle', 20)}${I('User', 20)}</div>`;
const phone = (inner, pad = 'pt-[58px]', over = '') => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 bg-black">${header}
  <div class="absolute inset-x-0 top-0 bottom-[56px] overflow-hidden ${pad}">${inner}</div><div class="absolute inset-x-0 bottom-[56px] z-20">${over}</div>${dock}</div>`;


// E6 tiles (owner's choice), optionally with where the post comes from.
const FEEDS = ['Earth Pics', 'Film Photo', 'Birds', 'Sky & Clouds', 'Art Daily', 'Macro', 'Street', 'Cats', 'Mountains', 'Ocean', 'Sketches', 'Gardens'];
const tile = (i, cls, { source = false } = {}) => `<div class="relative rounded-xl overflow-hidden ${cls}">${photo(i, 'absolute inset-0')}
  ${source ? `<div class="absolute left-1.5 top-1.5 max-w-[85%] px-1.5 h-[16px] rounded-full bg-black/45 backdrop-blur text-[8.5px] font-bold text-white/90 flex items-center gap-1 truncate">${I('Rss', 8, '', 2.5)}${FEEDS[i]}</div>` : ''}
  <div class="absolute left-1.5 bottom-1.5 right-1.5 flex items-center gap-1 text-[10px] font-bold text-white">${av(i, 14)}<span class="flex-1 truncate">${NAMES[i]}</span>${I('Heart', 9, '', 2.5)}${likes(i)}</div>${i % 3 === 1 ? vid : ''}</div>`;
const mosaic = (o = {}, start = 0) => `<div class="grid grid-cols-3 gap-1.5 px-1.5" style="grid-auto-rows:124px">${[['col-span-2 row-span-2'], [''], [''], [''], [''], [''], [''], ['col-span-2 row-span-2'], [''], ['']].map(([c], k) => tile((start + k) % 12, c, o)).join('')}</div>`;


const TOPICS = [['Mix', 'Shuffle'], ['Nature', 'Leaf'], ['Photography', 'Camera'], ['Art', 'Palette'], ['Animals', 'PawPrint'], ['Travel', 'Plane'], ['Food', 'UtensilsCrossed']];
const glassChip = (label, icon, on) => `<div class="h-[32px] px-3 rounded-full shrink-0 flex items-center gap-1.5 text-[12px] font-bold ${on ? 'bg-white text-black' : 'bg-black/45 backdrop-blur-xl border border-white/15 text-white'}">${I(icon, 13)}${label}</div>`;
const fade = `<div class="absolute inset-x-0 bottom-0 h-[90px] bg-gradient-to-t from-black/80 to-transparent pointer-events-none"></div>`;
const top0 = 'pt-0';
// The mosaic starting at the very top (under the header, as today) — more rows so it fills the screen.
const full = (o = {}, start = 0) => `<div class="grid grid-cols-3 gap-1.5 px-1.5" style="grid-auto-rows:124px">${['col-span-2 row-span-2', '', '', '', '', '', '', 'col-span-2 row-span-2', '', '', 'col-span-2 row-span-2', '', ''].map((c, k) => tile((start + k) % 12, c, o)).join('')}</div>`;

// V1 · Content under the header (as today); a row of glass chips floating over the content, right above the dock.
const v1 = phone(full({ source: true }, 0), top0, `${fade}<div class="relative flex gap-1.5 px-2 pb-2.5 overflow-hidden">${TOPICS.map((t, k) => glassChip(t[0], t[1], k === 1)).join('')}</div>`);

// V2 · The chips inside one glass bar (like the tabs pill at the top), floating above the dock.
const bar = (inner) => `<div class="relative mx-2 mb-2.5 h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center gap-1 px-1 overflow-hidden">${inner}</div>`;
const barChip = (label, icon, on) => `<div class="h-[32px] px-3 rounded-full shrink-0 flex items-center gap-1.5 text-[12px] font-bold ${on ? 'bg-white text-black' : 'text-gray-300'}">${I(icon, 13)}${label}</div>`;
const v2 = phone(full({ source: true }, 3), top0, bar(TOPICS.map((t, k) => barChip(t[0], t[1], k === 0)).join('')));

// V3 · Same shape as the top pill: the chosen topic with its name, the others only an icon.
const iconOnly = (icon) => `<div class="w-[34px] h-[32px] shrink-0 flex items-center justify-center text-gray-300">${I(icon, 15)}</div>`;
const v3 = phone(full({ source: true }, 6), top0, `<div class="flex justify-center pb-2.5"><div class="h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center gap-0.5 px-1">
  ${barChip('Nature', 'Leaf', true)}${TOPICS.filter(t => t[0] !== 'Nature').map(t => iconOnly(t[1])).join('')}<span class="w-px h-5 bg-white/15 mx-0.5"></span>${iconOnly('SlidersHorizontal')}</div></div>`);

// V4 · Content just below the header (no empty band: 4 px gap), chips at the bottom as V1.
const v4 = phone(full({ source: true }, 1), 'pt-[52px]', `${fade}<div class="relative flex gap-1.5 px-2 pb-2.5 overflow-hidden">${TOPICS.map((t, k) => glassChip(t[0], t[1], k === 0)).join('')}</div>`);

// V5 · V2 + a "+" at the end to choose which topics show (the "what do you like" sheet).
const v5 = phone(full({ source: true }, 9), top0, `<div class="relative mx-2 mb-2.5 flex items-center gap-1.5"><div class="flex-1 min-w-0 h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center gap-1 px-1 overflow-hidden">${TOPICS.map((t, k) => barChip(t[0], t[1], k === 2)).join('')}</div>
  <div class="w-[42px] h-[42px] shrink-0 rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center justify-center text-white">${I('Plus', 18)}</div></div>`);

// V6 · Scrolling down folds the bar into one small button with the topic; scrolling up opens it again.
const v6 = phone(full({ source: true }, 4), top0, `<div class="flex justify-end px-3 pb-2.5"><div class="h-[38px] px-3.5 rounded-full bg-black/55 backdrop-blur-xl border border-white/15 flex items-center gap-1.5 text-[12px] font-bold text-white">${I('Leaf', 14)}Nature${I('ChevronUp', 14, 'text-gray-400')}</div></div>`);

const shot = (file) => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0"><img src="${img(file)}" class="w-full h-full"></div>`;
const OPTIONS = [
  [shot('search.png'), 'Hoy', 'El contenido empieza bien arriba, por debajo del encabezado.'],
  [v1, 'V1 · C2 con temas abajo', 'El mosaico arranca arriba de todo, debajo del encabezado (como hoy). Los temas flotan sobre el contenido, justo arriba del dock, con un leve oscurecido para que se lean.'],
  [v2, 'V2 · Temas en una barra de vidrio', 'Igual, pero los temas van dentro de una barra de vidrio redondeada, como el "tabs pill" de arriba. Arriba y abajo quedan parejos.'],
  [v3, 'V3 · Igual al pill de arriba', 'La barra copia la forma del pill de arriba: el tema elegido con su nombre y los demás solo con ícono. Al final, un ícono para elegir qué temas mostrar.'],
  [v4, 'V4 · Contenido apenas debajo', 'Si preferís que no quede tapado por el encabezado: el mosaico arranca justo debajo, sin franja vacía (4 px). Temas abajo como V1.'],
  [v5, 'V5 · Barra + "+"', 'Como V2, con un botón "+" al lado para elegir tus temas (abre "What do you like to see?").'],
  [v6, 'V6 · Se achica al bajar', 'Al deslizar hacia abajo la barra se achica a un botoncito con el tema elegido (a la derecha); al subir o tocarlo vuelve a abrirse. Deja ver más contenido.'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-3.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Explore · C2 con los temas abajo</h1>
<p class="text-gray-400 text-[15px] mb-7">Mosaico E6 con la etiqueta del feed en cada post (C2). El contenido llega hasta arriba como hoy, y los temas flotan sobre el contenido, arriba del dock.</p>
<div class="grid grid-cols-4 gap-x-8 gap-y-10 w-[1660px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1740, height: 900 }, deviceScaleFactor: 1.5 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, 'options-3.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
