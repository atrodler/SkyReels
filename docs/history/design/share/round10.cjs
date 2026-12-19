// Share drawer round 10 (owner 2026-12-06): options for the grid's "See more" place.
// Run: node docs/history/design/share/round10.cjs → options-10.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const I = (name, size = 16, cls = '', sw = 2) => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: sw }));

const PEOPLE = [
  ['Lucía', 'linear-gradient(135deg,#f97316,#db2777)'], ['Mateo', 'linear-gradient(135deg,#22d3ee,#2563eb)'],
  ['Sofi', 'linear-gradient(135deg,#a78bfa,#7c3aed)'], ['Tomás', 'linear-gradient(135deg,#34d399,#059669)'],
  ['Diego', 'linear-gradient(135deg,#f472b6,#8b5cf6)'], ['Ana', 'linear-gradient(135deg,#fb7185,#e11d48)'],
  ['Pablo', 'linear-gradient(135deg,#60a5fa,#4f46e5)'],
];
// The next people (the ones behind "See more").
const NEXT = [['Vale', 'linear-gradient(135deg,#2dd4bf,#0f766e)'], ['Juan', 'linear-gradient(135deg,#facc15,#ea580c)'], ['Mia', 'linear-gradient(135deg,#c084fc,#db2777)'], ['Leo', 'linear-gradient(135deg,#38bdf8,#0d9488)']];
const SEL = new Set(['Lucía']);
const SZ = 56;
const face = ([name, bg], size, extra = '') => `<div class="rounded-full flex items-center justify-center text-white font-black shrink-0 ${extra}" style="width:${size}px;height:${size}px;background:${bg};font-size:${size * .36}px">${name[0]}</div>`;
const avatar = (p) => { const sel = SEL.has(p[0]); return `<div class="flex flex-col items-center gap-1 min-w-0">
  <div class="relative rounded-full border-2 ${sel ? 'border-blue-500' : 'border-transparent'}">${face(p, SZ - 4)}
  ${sel ? `<div class="absolute -bottom-0.5 -right-0.5 w-[18px] h-[18px] rounded-full bg-blue-500 border-2 border-[#151515] flex items-center justify-center text-white">${I('Check', 10, '', 3.5)}</div>` : ''}</div>
  <span class="text-[10px] font-bold ${sel ? 'text-white' : 'text-gray-400'} truncate max-w-full">${p[0]}</span></div>`; };
const cell = (circle, label, labelCls = 'text-gray-400') => `<div class="flex flex-col items-center gap-1"><div class="relative" style="width:${SZ}px;height:${SZ}px">${circle}</div><span class="text-[10px] font-bold ${labelCls}">${label}</span></div>`;
const round = (inner, cls) => `<div class="w-full h-full rounded-full flex items-center justify-center ${cls}">${inner}</div>`;

const CELLS = {
  today: cell(round(`<div class="flex flex-col items-center leading-none text-blue-300">${I('ChevronsDown', 15)}<span class="text-[9.5px] font-bold mt-0.5">+7</span></div>`, 'border border-dashed border-white/25 bg-white/[0.06]'), 'See more', 'text-blue-300'),
  // M1: the next people's faces, stacked.
  m1: cell(`<div class="w-full h-full rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center">
      <div class="flex -space-x-2.5">${NEXT.slice(0, 3).map(p => face(p, 22, 'border-2 border-[#1a1a1a]')).join('')}</div></div>
      <div class="absolute -bottom-0.5 -right-1 h-[18px] min-w-[18px] px-1 rounded-full bg-white text-black text-[9.5px] font-black flex items-center justify-center border-2 border-[#151515]">+7</div>`, 'See more'),
  // M2: the number, big.
  m2: cell(round(`<span class="text-[17px] font-black text-white tracking-tight">+7</span>`, 'bg-white/[0.08] border border-white/10'), 'See more'),
  // M3: a mosaic of the next 4, darkened, with the number.
  m3: cell(`<div class="w-full h-full rounded-full overflow-hidden grid grid-cols-2 grid-rows-2">${NEXT.map(([, bg]) => `<div style="background:${bg}"></div>`).join('')}</div>
      <div class="absolute inset-0 rounded-full bg-black/55 border border-white/15 flex items-center justify-center text-[15px] font-black text-white">+7</div>`, 'See more'),
  // M4: an arrow (it slides to the side), count badge.
  m4: cell(round(I('ArrowRight', 20, 'text-white', 2.25), 'bg-white/[0.08] border border-white/10') +
      `<div class="absolute -top-0.5 -right-1 h-[18px] min-w-[18px] px-1 rounded-full bg-blue-500 text-white text-[9.5px] font-black flex items-center justify-center border-2 border-[#151515]">7</div>`, 'See all'),
  // M5: people icon + number inside, like a mini tile.
  m5: cell(round(`<div class="flex flex-col items-center leading-none text-gray-200">${I('Users', 18)}<span class="text-[10px] font-black mt-1">+7</span></div>`, 'bg-white/[0.08] border border-white/10'), 'See more'),
  // M6: the 8th person's face, faded, with the number on top.
  m6: cell(`${face(NEXT[0], SZ, 'opacity-90')}<div class="absolute inset-0 rounded-full bg-black/60 backdrop-blur-[2px] flex items-center justify-center text-[16px] font-black text-white">+7</div>`, 'See more'),
};

const people = (key) => `<div class="w-[366px] bg-white/5 rounded-xl border border-white/5 p-2.5 flex flex-col gap-2.5">
  <div class="h-[36px] rounded-[12px] bg-black/25 border border-white/[0.06] flex items-center gap-2 px-2.5 text-gray-500 text-[12px]">${I('Search', 14)}Search people</div>
  <div class="grid grid-cols-4 gap-y-2.5">${PEOPLE.map(avatar).join('')}${CELLS[key]}</div></div>`;
const panel = (key) => `<div class="p-3 rounded-[24px]" style="background:linear-gradient(170deg,#0f3a37,#0b1f1e)"><div class="p-3 rounded-[20px] bg-[#0a0a0a]/70">${people(key)}</div></div>`;

const OPTIONS = [
  ['today', 'Hoy', 'Círculo punteado con flechas hacia abajo, "+7" y "See more" en azul. Las flechas hacia abajo no coinciden con lo que pasa (la lista entra desde el costado).'],
  ['m1', 'M1 · Caras apiladas', 'Las caras de las próximas 3 personas, encimadas, y un globito blanco "+7". Dice "hay más gente acá" sin palabras.'],
  ['m2', 'M2 · El número grande', 'Solo "+7" grande y en blanco, dentro de un círculo gris como las tarjetas del menú. Lo más simple y limpio.'],
  ['m3', 'M3 · Mosaico', 'Las próximas 4 personas en cuartos dentro del círculo, oscurecidas, con "+7" encima (como un álbum de fotos).'],
  ['m4', 'M4 · Flecha al costado', 'Una flecha → (la lista entra desde el costado) con un globito azul "7" en la esquina, como un aviso. Debajo: "See all".'],
  ['m5', 'M5 · Ícono de personas', 'Ícono de grupo de personas con "+7" debajo, dentro del círculo gris. Parecido a hoy pero sin punteado ni azul.'],
  ['m6', 'M6 · La próxima persona', 'La foto de la 8ª persona, oscurecida y un poco borrosa, con "+7" encima (como Instagram cuando hay más fotos).'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-10.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-8"><h1 class="text-[28px] font-black mb-1">"See more" en la cuadrilla · ronda 10</h1>
<p class="text-gray-400 text-[14px] mb-6">El último lugar de la cuadrilla cuando hay más de 8 personas (tocándolo se abre la lista completa).</p>
<div class="grid grid-cols-3 gap-x-6 gap-y-8 w-[1250px]">${OPTIONS.map(([k, t, d]) => `<div>${panel(k)}<h2 class="text-[17px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[400px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1320, height: 900 }, deviceScaleFactor: 2 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, 'options-10.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
