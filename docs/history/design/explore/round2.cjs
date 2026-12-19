// Explore content, round 2 (owner 2026-12-07): E6 mosaic + ways to pick topics and get variety.
// Run: node docs/history/design/explore/round2.cjs → options-2.png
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
const phone = (inner, pad = 'pt-[58px]') => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 bg-black">${header}
  <div class="absolute inset-x-0 top-0 bottom-[56px] overflow-hidden ${pad}">${inner}</div>${dock}</div>`;


// E6 tiles (owner's choice), optionally with where the post comes from.
const FEEDS = ['Earth Pics', 'Film Photo', 'Birds', 'Sky & Clouds', 'Art Daily', 'Macro', 'Street', 'Cats', 'Mountains', 'Ocean', 'Sketches', 'Gardens'];
const tile = (i, cls, { source = false } = {}) => `<div class="relative rounded-xl overflow-hidden ${cls}">${photo(i, 'absolute inset-0')}
  ${source ? `<div class="absolute left-1.5 top-1.5 max-w-[85%] px-1.5 h-[16px] rounded-full bg-black/45 backdrop-blur text-[8.5px] font-bold text-white/90 flex items-center gap-1 truncate">${I('Rss', 8, '', 2.5)}${FEEDS[i]}</div>` : ''}
  <div class="absolute left-1.5 bottom-1.5 right-1.5 flex items-center gap-1 text-[10px] font-bold text-white">${av(i, 14)}<span class="flex-1 truncate">${NAMES[i]}</span>${I('Heart', 9, '', 2.5)}${likes(i)}</div>${i % 3 === 1 ? vid : ''}</div>`;
const mosaic = (o = {}, start = 0) => `<div class="grid grid-cols-3 gap-1.5 px-1.5" style="grid-auto-rows:124px">${[['col-span-2 row-span-2'], [''], [''], [''], [''], [''], [''], ['col-span-2 row-span-2'], [''], ['']].map(([c], k) => tile((start + k) % 12, c, o)).join('')}</div>`;

const chip = (label, { on = false, icon = '' } = {}) => `<div class="h-[30px] px-3 rounded-full shrink-0 flex items-center gap-1.5 text-[12px] font-bold ${on ? 'bg-white text-black' : 'bg-white/[0.07] border border-white/10 text-gray-300'}">${icon ? I(icon, 13) : ''}${label}</div>`;
const chips = (list, on = 0) => `<div class="flex gap-1.5 px-2 pb-2 overflow-hidden">${list.map((c, k) => chip(c[0], { on: k === on, icon: c[1] })).join('')}</div>`;
const TOPICS = [['Mix', 'Shuffle'], ['Nature', 'Leaf'], ['Photography', 'Camera'], ['Art', 'Palette'], ['Animals', 'PawPrint'], ['Travel', 'Plane'], ['Food', 'UtensilsCrossed']];

// C1 · Topic chips under the header; "Mix" (everything, varied) is the default.
const c1 = phone(`${chips(TOPICS)}${mosaic()}`);

// C2 · Same chips, each post says which community feed it came from (tap → that feed).
const c2 = phone(`${chips(TOPICS, 1)}${mosaic({ source: true }, 2)}`);

// C3 · "Popular / Mixed / Hidden gems" segment: how much likes count.
const seg = (opts, on) => `<div class="mx-2 mb-2 h-[34px] p-[3px] rounded-full bg-white/[0.06] border border-white/10 flex">${opts.map((o, k) => `<div class="flex-1 rounded-full flex items-center justify-center gap-1 text-[11.5px] font-bold ${k === on ? 'bg-white text-black' : 'text-gray-400'}">${I(o[1], 12)}${o[0]}</div>`).join('')}</div>`;
const c3 = phone(`${seg([['Popular', 'Flame'], ['Mixed', 'Shuffle'], ['Hidden gems', 'Gem']], 2)}${chips(TOPICS, 0)}${mosaic({}, 5)}`);

// C4 · Topic cards above the mosaic: big colourful tiles you swipe sideways.
const card = (label, icon, i, on = false) => `<div class="relative shrink-0 w-[104px] h-[64px] rounded-xl overflow-hidden ${on ? 'ring-2 ring-white' : ''}">${photo(i, 'absolute inset-0')}<div class="absolute inset-0 bg-black/30"></div>
  <div class="absolute left-2 bottom-1.5 text-white text-[12px] font-black flex items-center gap-1">${I(icon, 12, '', 2.5)}${label}</div></div>`;
const c4 = phone(`<div class="flex gap-1.5 px-1.5 pb-2 overflow-hidden">${card('Mix', 'Shuffle', 3, true)}${card('Nature', 'Leaf', 4)}${card('Photos', 'Camera', 6)}${card('Art', 'Palette', 5)}</div>${mosaic({}, 1)}`);

// C5 · First time: pick what you like (the same interests Bluesky keeps in Settings).
const interest = (label, icon, i, on) => `<div class="relative h-[74px] rounded-xl overflow-hidden">${photo(i, 'absolute inset-0')}<div class="absolute inset-0 ${on ? 'bg-black/10' : 'bg-black/50'}"></div>
  <div class="absolute left-2 bottom-1.5 text-white text-[12px] font-black flex items-center gap-1">${I(icon, 12, '', 2.5)}${label}</div>
  ${on ? `<div class="absolute right-1.5 top-1.5 w-[18px] h-[18px] rounded-full bg-blue-500 flex items-center justify-center text-white">${I('Check', 11, '', 3)}</div>` : ''}</div>`;
const LIST = [['Nature', 'Leaf', 1], ['Photography', 'Camera', 1], ['Art', 'Palette', 0], ['Animals', 'PawPrint', 1], ['Travel', 'Plane', 0], ['Food', 'UtensilsCrossed', 0], ['Science', 'FlaskConical', 1], ['Music', 'Music', 0], ['Books', 'BookOpen', 0], ['Comics', 'Smile', 0], ['Sports', 'Trophy', 0], ['Tech', 'Cpu', 0]];
const c5 = phone(`<div class="opacity-40">${mosaic({}, 0)}</div>
  <div class="absolute left-0 right-0 bottom-0 bg-[#0a0a0a]/80 backdrop-blur-3xl rounded-t-[35px] border-t border-white/10 px-3 pb-4">
    <div class="w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-3"></div>
    <div class="text-[16px] font-black text-white px-1">What do you like to see?</div><div class="text-[11.5px] text-gray-400 px-1 mb-3">Explore mixes posts from all over Bluesky about these. Change it any time.</div>
    <div class="grid grid-cols-3 gap-1.5">${LIST.map(([l, ic, on], k) => interest(l, ic, k, on)).join('')}</div>
    <div class="mt-3 h-[42px] rounded-xl bg-white text-black text-[13px] font-bold flex items-center justify-center">Show my Explore (4)</div></div>`);

// C6 · A header line telling where today's mix comes from: feeds you can tap to filter.
const feedDot = (i, label, on) => `<div class="flex flex-col items-center gap-1 shrink-0 w-[54px]"><div class="w-[42px] h-[42px] rounded-xl overflow-hidden ${on ? 'ring-2 ring-white' : 'opacity-90'}">${photo(i, 'w-full h-full')}</div><span class="text-[9.5px] font-bold ${on ? 'text-white' : 'text-gray-400'} truncate max-w-full">${label}</span></div>`;
const c6 = phone(`<div class="px-2 mb-1 flex items-center gap-1.5 text-[11px] text-gray-400">${I('Sparkles', 12, 'text-blue-300')}<span><b class="text-white">Today's mix</b> · from 24 community feeds</span></div>
  <div class="flex gap-1 px-1 pb-2 overflow-hidden">${feedDot(3, 'All', true)}${FEEDS.slice(0, 6).map((f, k) => feedDot(k, f, false)).join('')}</div>${mosaic({ source: true }, 4)}`);

const OPTIONS = [
  [c1, 'C1 · Temas arriba', 'Una fila de temas que se desliza debajo del encabezado. "Mix" (por defecto) junta posts variados de toda la red; tocar un tema muestra solo eso.'],
  [c2, 'C2 · Temas + de dónde viene', 'Como C1, y cada post muestra de qué feed de la comunidad salió (ej. "Earth Pics"). Tocándolo abrís ese feed y podés guardarlo.'],
  [c3, 'C3 · Popular / Mezcla / Joyitas', 'Además de los temas, un selector de cuánto pesan los likes: "Hidden gems" muestra posts buenos aunque tengan pocos likes.'],
  [c4, 'C4 · Tarjetas de temas', 'Los temas como tarjetas con foto que se deslizan de costado, más visuales que botones. El elegido queda con un borde blanco.'],
  [c5, 'C5 · Elegir gustos (primera vez)', 'La primera vez aparece "What do you like to see?" con temas para marcar (los mismos intereses que Bluesky guarda en Settings). Explore mezcla posts de esos temas.'],
  [c6, 'C6 · La mezcla de hoy', 'Una línea dice de dónde viene la mezcla ("24 community feeds") y una fila con esos feeds: tocás uno para ver solo ese.'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-2.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Explore · temas y variedad (diseño E6)</h1>
<p class="text-gray-400 text-[15px] mb-7">Con el mosaico E6. Hoy Explore usa solo el feed "Discover" de Bluesky (lo más popular); estas son formas de elegir temas y mezclar posts de muchos feeds.</p>
<div class="grid grid-cols-3 gap-x-8 gap-y-10 w-[1240px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1320, height: 900 }, deviceScaleFactor: 1.5 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, 'options-2.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
