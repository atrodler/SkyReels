// Explore round 4 (owner 2026-12-07): separating the content from the header without a black header, and many more topics.
// Run: node docs/history/design/explore/round4.cjs → options-4.png + options-5.png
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

const FEEDS = ['Earth Pics', 'Film Photo', 'Birds', 'Sky & Clouds', 'Art Daily', 'Macro', 'Street', 'Cats', 'Mountains', 'Ocean', 'Sketches', 'Gardens'];
const tile = (i, cls, { source = false } = {}) => `<div class="relative rounded-xl overflow-hidden ${cls}">${photo(i, 'absolute inset-0')}
  ${source ? `<div class="absolute left-1.5 top-1.5 max-w-[85%] px-1.5 h-[16px] rounded-full bg-black/45 backdrop-blur text-[8.5px] font-bold text-white/90 flex items-center gap-1 truncate">${I('Rss', 8, '', 2.5)}${FEEDS[i]}</div>` : ''}
  <div class="absolute left-1.5 bottom-1.5 right-1.5 flex items-center gap-1 text-[10px] font-bold text-white">${av(i, 14)}<span class="flex-1 truncate">${NAMES[i]}</span>${I('Heart', 9, '', 2.5)}${likes(i)}</div>${i % 3 === 1 ? vid : ''}</div>`;
const full = (o = {}, start = 0) => `<div class="grid grid-cols-3 gap-1.5 px-1.5" style="grid-auto-rows:124px">${['col-span-2 row-span-2', '', '', '', '', '', '', 'col-span-2 row-span-2', '', '', 'col-span-2 row-span-2', '', ''].map((c, k) => tile((start + k) % 12, c, o)).join('')}</div>`;


const barChip = (label, icon, on) => `<div class="h-[32px] px-3 rounded-full shrink-0 flex items-center gap-1.5 text-[12px] font-bold ${on ? 'bg-white text-black' : 'text-gray-300'}">${I(icon, 13)}${label}</div>`;
const iconOnly = (icon, cls = 'text-gray-300') => `<div class="w-[34px] h-[32px] shrink-0 flex items-center justify-center ${cls}">${I(icon, 15)}</div>`;
const sep = `<span class="w-px h-5 bg-white/15 mx-0.5 shrink-0"></span>`;
const v3bar = (inner) => `<div class="flex justify-center pb-2.5"><div class="h-[42px] max-w-[366px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center gap-0.5 px-1 overflow-hidden">${inner}</div></div>`;
const todayBar = v3bar(`${barChip('Mix', 'Shuffle', true)}${['Leaf', 'Camera', 'Palette', 'PawPrint', 'UtensilsCrossed'].map(i => iconOnly(i)).join('')}${sep}${iconOnly('SlidersHorizontal')}`);

// ── Part A: separating the content from the header ─────────────────────────────
// `scrolled` shifts the mosaic up so it passes under the header (the state where the glass shows).
const grid = (start, shift = 0) => `<div style="transform:translateY(${-shift}px)">${full({ source: true }, start)}</div>`;
// Blurred copy of the content's own colors behind the header (so the glass has something to show at the top too).
const ambient = (start, h = 110, op = 0.55) => `<div class="absolute top-0 inset-x-0 z-10 overflow-hidden pointer-events-none" style="height:${h}px;-webkit-mask-image:linear-gradient(to bottom,#000 40%,transparent);mask-image:linear-gradient(to bottom,#000 40%,transparent)">
  <div style="filter:blur(28px) saturate(1.4);opacity:${op};transform:scale(1.3) translateY(10px)">${full({}, start)}</div></div>`;
// Progressive blur: several backdrop-blur layers, each fading out lower down.
const progBlur = (h = 96) => [2, 4, 8, 16].map((b, k) => `<div class="absolute top-0 inset-x-0 z-10 pointer-events-none" style="height:${h}px;backdrop-filter:blur(${b}px);-webkit-backdrop-filter:blur(${b}px);-webkit-mask-image:linear-gradient(to bottom,#000 ${20 + k * 12}%,transparent ${60 + k * 10}%);mask-image:linear-gradient(to bottom,#000 ${20 + k * 12}%,transparent ${60 + k * 10}%)"></div>`).join('')
  + `<div class="absolute top-0 inset-x-0 z-10 pointer-events-none bg-gradient-to-b from-black/45 to-transparent" style="height:${h}px"></div>`;
const pair = (a, b) => `<div class="flex gap-3">${a}${b}</div>`;
const mini = (inner, pad = 'pt-0', extra = '') => phone(`${inner}`, pad, todayBar).replace('w-[390px] h-[844px]', 'w-[390px] h-[844px]').replace('<div class="absolute inset-x-0 top-0 bottom-[56px]', `${extra}<div class="absolute inset-x-0 top-0 bottom-[56px]`);

// H1 · Starts below the header; a glass band appears behind the header once you scroll (the content blurs under it).
const h1a = mini(grid(0), 'pt-[56px]');
const h1b = mini(grid(0, 260), 'pt-[56px]', `<div class="absolute top-0 inset-x-0 h-[56px] z-10 bg-black/25 backdrop-blur-2xl saturate-150 border-b border-white/10"></div>`);
// H2 · Ambient light: the colors of the first photos glow, blurred, behind the header — from the start.
const h2a = mini(grid(3), 'pt-[56px]', ambient(3));
const h2b = mini(grid(3, 260), 'pt-[56px]', `<div class="absolute top-0 inset-x-0 h-[56px] z-10 bg-black/20 backdrop-blur-2xl saturate-150"></div>`);
// H3 · Progressive blur: content under the header as today, but it blurs and darkens gradually towards the top.
const h3a = mini(grid(6), 'pt-[8px]', progBlur());
const h3b = mini(grid(6, 260), 'pt-[8px]', progBlur());
// H4 · Content in a pane with rounded top corners, below the header; the ambient glow fills the space behind.
const pane = (start, shift = 0) => `<div class="h-full rounded-t-[24px] overflow-hidden border-t border-white/10 bg-black">${grid(start, shift)}</div>`;
const h4a = mini(pane(9), 'pt-[58px]', ambient(9, 140, 0.7));
const h4b = mini(pane(9, 260), 'pt-[58px]', ambient(2, 140, 0.7));

const label = (t) => `<div class="text-[11px] font-bold text-gray-500 uppercase tracking-wider mt-2">${t}</div>`;
const A = [
  [pair(mini(grid(0), 'pt-[8px]'), mini(grid(0, 260), 'pt-[8px]')), 'Hoy', 'El contenido pasa por debajo del encabezado desde el primer momento.'],
  [pair(h1a, h1b), 'H1 · Arranca abajo + banda de vidrio al deslizar', 'Al principio el mosaico empieza justo debajo del encabezado. Al deslizar, aparece detrás de los botones una banda de vidrio esmerilado: el contenido se ve borroso a través de ella.'],
  [pair(h2a, h2b), 'H2 · Luz ambiente', 'Igual que H1, pero desde el principio los colores de las primeras fotos se reflejan borrosos detrás del encabezado. Nunca queda negro: el vidrio siempre tiene color que mostrar.'],
  [pair(h3a, h3b), 'H3 · Desenfoque progresivo', 'El contenido sigue llegando arriba, pero se va desenfocando y oscureciendo poco a poco hacia el borde. Los botones se separan sin cortar la imagen en seco.'],
  [pair(h4a, h4b), 'H4 · Panel con esquinas redondeadas', 'El mosaico va en un panel con las esquinas de arriba redondeadas, debajo del encabezado; detrás brilla la luz ambiente de H2. Se nota claro dónde empieza el contenido.'],
];

// ── Part B: many topics ─────────────────────────────────────────────────────
const ALL = [
  ['Visual', [['Nature', 'Leaf'], ['Photography', 'Camera'], ['Art', 'Palette'], ['Architecture', 'Building2'], ['Fashion', 'Shirt']]],
  ['Life', [['Animals', 'PawPrint'], ['Food', 'UtensilsCrossed'], ['Travel', 'Plane'], ['Sports', 'Trophy']]],
  ['Culture', [['Movies', 'Clapperboard'], ['Books', 'BookOpen'], ['Gaming', 'Gamepad2'], ['Music', 'Music']]],
  ['World', [['Science', 'FlaskConical'], ['Space', 'Rocket'], ['Technology', 'Cpu'], ['Society', 'Users'], ['Politics', 'Landmark'], ['News', 'Newspaper']]],
];
const TEXTY = ['Sports', 'Music', 'Technology', 'Politics', 'News', 'Society'];
const PINNED = ['Nature', 'Photography', 'Art', 'Animals'];
const IN_MIX = ['Nature', 'Photography', 'Art', 'Architecture', 'Animals', 'Food', 'Travel', 'Movies', 'Gaming', 'Science', 'Space', 'Technology', 'Politics'];
const iconOf = (n) => ALL.flatMap(g => g[1]).find(t => t[0] === n)[1];

const backdrop = (start) => `<div class="absolute inset-0 z-30 bg-black/40 backdrop-blur-sm"></div>`;
const sheet = (inner, h) => `<div class="absolute inset-x-0 bottom-0 z-40 rounded-t-[35px] bg-[#0a0a0a]/75 backdrop-blur-3xl border-t border-white/10 px-3 pb-4" style="height:${h}px"><div class="w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-3"></div>${inner}</div>`;
const withSheet = (start, inner, h) => phone(full({ source: true }, start), 'pt-[8px]', todayBar).replace(/<\/div>$/, `${backdrop()}${sheet(inner, h)}</div>`);
const head = (t, sub) => `<div class="px-1 mb-2"><div class="text-[13px] font-bold text-white">${t}</div><div class="text-[11px] text-gray-500 leading-snug">${sub}</div></div>`;
const searchField = `<div class="h-[36px] rounded-xl bg-black/25 border border-white/5 flex items-center gap-2 px-3 text-[12px] text-gray-500 mb-2.5">${I('Search', 14)}Search topics</div>`;
const fewTag = `<span class="ml-1 px-1 rounded bg-white/10 text-[8.5px] font-bold text-gray-400">${I('ImageOff', 8, 'inline -mt-px')} few photos</span>`;

// K1 · Bar: Mix + up to 4 pinned topics + "All topics". The rest still feed Mix.
const k1 = phone(full({ source: true }, 0), 'pt-[8px]', v3bar(`${barChip('Mix', 'Shuffle', true)}${PINNED.map(n => iconOnly(iconOf(n))).join('')}${sep}<div class="h-[32px] px-2.5 shrink-0 rounded-full flex items-center gap-1 text-[11px] font-bold text-gray-300">${I('LayoutGrid', 14)}+9</div>`));

// K2 · "All topics" sheet: grouped chips. Tap = in Mix (blue check). Pin = also in the bar (max 4).
const chip = (n) => { const on = IN_MIX.includes(n), pin = PINNED.includes(n);
  return `<div class="h-[34px] pl-2 pr-2.5 rounded-full border flex items-center gap-1.5 text-[11.5px] font-bold ${on ? 'bg-white/10 border-white/20 text-white' : 'bg-white/[0.03] border-white/5 text-gray-500'}">
  ${on ? `<span class="w-[16px] h-[16px] rounded-full bg-blue-500 flex items-center justify-center text-white">${I('Check', 10, '', 3.5)}</span>` : I(iconOf(n), 14)}${n}${TEXTY.includes(n) ? `<span class="text-gray-500">${I('ImageOff', 10)}</span>` : ''}${pin ? `<span class="text-amber-300 -mr-0.5">${I('Pin', 11, '', 2.5)}</span>` : ''}</div>`; };
const k2 = withSheet(5, `${head('Topics', 'Mix uses every topic you check. Pinned ones (📌, up to 4) also show in the bar. Hold a topic to pin it.')}${searchField}
  <div class="flex flex-col gap-2.5">${ALL.map(([g, ts]) => `<div><div class="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1.5 px-1">${g}</div><div class="flex flex-wrap gap-1.5">${ts.map(t => chip(t[0])).join('')}</div></div>`).join('')}</div>
  <div class="mt-3 px-1 text-[10px] text-gray-500 flex items-center gap-1">${I('ImageOff', 10)} Mostly text: brings fewer photos and videos.</div>`, 560);

// K3 · Bar scrolls sideways with every checked topic; the edges fade out.
const k3 = phone(full({ source: true }, 8), 'pt-[8px]', `<div class="flex justify-center pb-2.5"><div class="relative h-[42px] w-[366px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center gap-0.5 px-1 overflow-hidden">
  ${barChip('Mix', 'Shuffle', false)}${iconOnly('Leaf')}${iconOnly('Camera')}${barChip('Architecture', 'Building2', true)}${['PawPrint', 'UtensilsCrossed', 'Plane', 'Clapperboard', 'Gamepad2'].map(i => iconOnly(i)).join('')}
  <div class="absolute right-[38px] top-0 bottom-0 w-10 bg-gradient-to-l from-black/80 to-transparent"></div>
  <div class="absolute right-0 top-0 bottom-0 pl-0.5 pr-1 flex items-center bg-black/70">${sep}${iconOnly('SlidersHorizontal')}</div></div></div>`);

// K4 · List with two switches per topic: "Bar" and "Mix".
const sw = (on) => `<div class="w-[32px] h-[19px] rounded-full ${on ? 'bg-blue-500' : 'bg-white/15'} relative shrink-0"><div class="absolute top-[2px] ${on ? 'right-[2px]' : 'left-[2px]'} w-[15px] h-[15px] rounded-full bg-white"></div></div>`;
const row = (n) => `<div class="h-[42px] flex items-center gap-2.5 px-2.5 border-b border-white/5"><span class="w-[26px] h-[26px] rounded-lg bg-white/[0.06] flex items-center justify-center text-gray-300">${I(iconOf(n), 14)}</span>
  <span class="flex-1 text-[12px] font-bold text-white">${n}${TEXTY.includes(n) ? fewTag : ''}</span><span class="w-[44px] flex justify-center">${PINNED.includes(n) ? `<span class="text-amber-300">${I('Pin', 14, '', 2.5)}</span>` : `<span class="text-gray-600">${I('Pin', 14)}</span>`}</span><span class="w-[44px] flex justify-center">${sw(IN_MIX.includes(n))}</span></div>`;
const k4 = withSheet(2, `${head('Topics', 'Choose what goes in Mix, and pin up to 4 to the bar.')}
  <div class="flex text-[9.5px] font-bold uppercase tracking-wider text-gray-500 px-2.5 mb-1"><span class="flex-1">Topic</span><span class="w-[44px] text-center">Bar</span><span class="w-[44px] text-center">Mix</span></div>
  <div class="rounded-xl bg-white/5 border border-white/5 overflow-hidden">${['Nature', 'Photography', 'Art', 'Animals', 'Architecture', 'Movies', 'Gaming', 'Technology', 'Society', 'Politics', 'News'].map(row).join('')}</div>`, 640);

const B = [
  [k1, 'K1 · Barra corta + "Todos"', 'En la barra: Mix y hasta 4 temas fijados. El botón "+9" abre todos los temas. Los que no están en la barra igual se mezclan en Mix.'],
  [k2, 'K2 · Todos los temas, por grupos', 'Tocar un tema = entra en Mix (tilde azul). Mantenerlo apretado = fijarlo en la barra (📌). Grupos: Visual, Vida, Cultura, Mundo. 🚫🖼 = casi todo texto.'],
  [k3, 'K3 · Barra que se desliza', 'Todos los temas elegidos van en la barra y se desliza de costado; el borde se desvanece. Simple, pero con muchos temas cuesta encontrar uno.'],
  [k4, 'K4 · Lista con "Barra" y "Mix"', 'Una lista con dos columnas: fijar en la barra y meter en Mix. Más explícito que K2, pero más largo de recorrer.'],
];

const page = (title, sub, items, cols) => `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">${title}</h1><p class="text-gray-400 text-[15px] mb-7 max-w-[1400px]">${sub}</p>
<div class="grid ${cols} gap-x-10 gap-y-10 w-fit">${items.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug max-w-[780px]">${d}</p></div>`).join('')}</div></body></html>`;
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  for (const [name, html] of [
    ['options-4', page('Explore · Separar el contenido del encabezado', 'Cada opción en dos momentos: al abrir (izquierda) y después de deslizar (derecha). Ninguna deja el encabezado negro: el vidrio siempre muestra color detrás.', A, 'grid-cols-2')],
    ['options-5', page('Explore · Muchos más temas', 'Nuevos temas: Architecture, Fashion, Sports, Movies, Books, Gaming, Music, Space, Technology, Society, Politics, News. 🚫🖼 marca los que traen casi solo texto (pocas fotos/videos).', B, 'grid-cols-4')],
  ]) {
    const file = path.join(OUT, name + '.html');
    fs.writeFileSync(file, html);
    const p = await browser.newPage({ viewport: { width: 1800, height: 900 }, deviceScaleFactor: 1.25 });
    await p.goto('file://' + file, { waitUntil: 'networkidle' });
    await p.waitForTimeout(800);
    await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
    fs.unlinkSync(file);
  }
  await browser.close();
})();
