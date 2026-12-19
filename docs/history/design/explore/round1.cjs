// Explore layouts, round 1 (owner 2026-12-07): other ways to show the Explore tab.
// Run: node docs/history/design/explore/round1.cjs → options-1.png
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

// E1 · Masonry: two columns, each post at its own shape, author + likes below.
const masonryCard = (i, h) => `<div class="mb-2"><div class="relative rounded-xl overflow-hidden">${photo(i, 'w-full', `height:${h}px`)}${i % 3 === 0 ? vid : ''}</div>
  <div class="flex items-center gap-1.5 mt-1 px-0.5">${av(i, 16)}<span class="text-[11px] font-bold text-gray-300 truncate flex-1">${NAMES[i]}</span><span class="flex items-center gap-0.5 text-[10px] text-gray-500">${I('Heart', 10)}${likes(i)}</span></div></div>`;
const e1 = phone(`<div class="grid grid-cols-2 gap-2 px-2"><div>${[0, 2, 4, 6].map((i, k) => masonryCard(i, [230, 170, 260, 200][k])).join('')}</div><div>${[1, 3, 5, 7].map((i, k) => masonryCard(i, [160, 250, 190, 240][k])).join('')}</div></div>`);

// E2 · Vertical tiles 3 × n (9:16), like a Reels/TikTok discover page.
const e2 = phone(`<div class="grid grid-cols-3 gap-[2px]">${Array.from({ length: 12 }, (_, i) => `<div class="relative">${photo(i, 'w-full', 'aspect-ratio:9/16')}${meta(i)}${i % 2 ? vid : ''}</div>`).join('')}</div>`, 'pt-0');

// E3 · Big cards, one per row, with author and caption (a preview of the feed).
const bigCard = (i) => `<div class="mx-2 mb-2.5 rounded-2xl overflow-hidden bg-white/5 border border-white/5"><div class="relative">${photo(i, 'w-full', 'aspect-ratio:4/5')}${i % 2 ? vid : ''}
  <div class="absolute left-3 right-3 bottom-3 text-white"><div class="flex items-center gap-2 mb-1">${av(i, 24)}<span class="text-[13px] font-bold">${NAMES[i]}</span><span class="ml-auto flex items-center gap-1 text-[11px] font-bold">${I('Heart', 12, '', 2.5)}${likes(i)}</span></div>
  <div class="text-[12px] text-white/85 leading-snug">A golden hour walk by the river, the light was unreal today ✨</div></div></div></div>`;
const e3 = phone(`${bigCard(2)}${bigCard(5)}`);

// E4 · Topic rows: a title per topic and a strip of tiles you swipe sideways.
const row = (title, icon, start) => `<div class="mb-4"><div class="flex items-center gap-1.5 px-3 mb-2 text-white">${I(icon, 14, 'text-gray-400')}<span class="text-[14px] font-bold flex-1">${title}</span><span class="text-[11px] font-bold text-gray-500 flex items-center">See all${I('ChevronRight', 12)}</span></div>
  <div class="flex gap-2 px-3 overflow-hidden">${[0, 1, 2, 3].map(k => `<div class="relative shrink-0 rounded-xl overflow-hidden" style="width:118px">${photo(start + k, 'w-full', 'aspect-ratio:3/4')}${meta(start + k)}</div>`).join('')}</div></div>`;
const e4 = phone(`<div class="pt-1">${row('Trending now', 'Flame', 0)}${row('Photography', 'Camera', 4)}${row('Art & design', 'Palette', 8)}${row('Nature', 'Leaf', 2)}</div>`);

// E5 · A big featured post on top (swipe for the next), then a 2-column grid.
const e5 = phone(`<div class="px-2"><div class="relative rounded-2xl overflow-hidden">${photo(6, 'w-full', 'height:300px')}
  <div class="absolute left-3 top-3 px-2 py-0.5 rounded-full bg-black/50 backdrop-blur text-[10px] font-bold text-white flex items-center gap-1">${I('Sparkles', 10)}Featured</div>
  <div class="absolute left-3 right-3 bottom-3 text-white flex items-center gap-2">${av(6, 26)}<div class="flex-1"><div class="text-[13px] font-bold">${NAMES[6]}</div><div class="text-[11px] text-white/75">Northern lights from the cabin</div></div>
  <div class="flex gap-1">${[0, 1, 2, 3].map(k => `<span class="w-1.5 h-1.5 rounded-full ${k ? 'bg-white/40' : 'bg-white'}"></span>`).join('')}</div></div></div>
  <div class="grid grid-cols-2 gap-2 mt-2">${[1, 3, 4, 9].map(i => `<div class="relative rounded-xl overflow-hidden">${photo(i, 'w-full', 'aspect-ratio:1')}${meta(i)}</div>`).join('')}</div></div>`);

// E6 · Today's mosaic, in the menu's style: rounded tiles with gaps, author on each.
const tile = (i, cls) => `<div class="relative rounded-xl overflow-hidden ${cls}">${photo(i, 'absolute inset-0')}<div class="absolute left-1.5 bottom-1.5 right-1.5 flex items-center gap-1 text-[10px] font-bold text-white">${av(i, 14)}<span class="flex-1 truncate">${NAMES[i]}</span>${I('Heart', 9, '', 2.5)}${likes(i)}</div>${i % 3 === 1 ? vid : ''}</div>`;
const e6 = phone(`<div class="grid grid-cols-3 gap-1.5 px-1.5" style="grid-auto-rows:124px">${tile(0, 'col-span-2 row-span-2')}${tile(1, '')}${tile(2, '')}${tile(3, '')}${tile(4, '')}${tile(5, '')}${tile(6, '')}${tile(7, 'col-span-2 row-span-2')}${tile(8, '')}${tile(9, '')}</div>`);

const shot = (file) => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0"><img src="${img(file)}" class="w-full h-full"></div>`;
const OPTIONS = [
  [shot('search.png'), 'Hoy', 'Cuadrícula pegada de 3 columnas con un cuadro grande, solo con el número de likes.'],
  [e1, 'E1 · Mosaico tipo Pinterest', 'Dos columnas; cada post con su forma real (vertical, cuadrado, horizontal), sin recortar. Autor y likes debajo de cada uno.'],
  [e2, 'E2 · Tiras verticales', 'Tres columnas de cuadros altos (9:16), como la pantalla de descubrir de TikTok/Reels: muestra más del post, ideal para videos.'],
  [e3, 'E3 · Tarjetas grandes', 'Un post por fila, grande, con autor, likes y el texto encima. Se lee como una vista previa del feed; muestra menos posts a la vez.'],
  [e4, 'E4 · Filas por tema', 'Un título por tema (Trending, Photography, Art...) y una tira que se desliza de costado, como Netflix. "See all" abre el tema completo.'],
  [e5, 'E5 · Destacado + cuadrícula', 'Un post grande destacado arriba (se desliza al siguiente), y debajo una cuadrícula de 2 columnas.'],
  [e6, 'E6 · El mosaico de hoy, con estilo', 'Igual que hoy pero con esquinas redondeadas, espacio entre cuadros (como las tarjetas del menú) y el autor en cada uno.'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-1.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Explore · otras formas de verlo</h1>
<p class="text-gray-400 text-[15px] mb-7">La misma pestaña Explore (mismo encabezado y dock); solo cambia cómo se muestran los posts.</p>
<div class="grid grid-cols-4 gap-x-8 gap-y-10 w-[1660px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1740, height: 900 }, deviceScaleFactor: 1.5 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, 'options-1.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
