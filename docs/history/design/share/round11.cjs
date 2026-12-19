// Share drawer round 11 (owner 2026-12-06): options for the grid's "See more" place.
// Run: node docs/history/design/share/round11.cjs → options-11.png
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

const badge = (inner, cls, pos = '-top-0.5 -right-1') => `<div class="absolute ${pos} h-[18px] min-w-[18px] px-1 rounded-full text-[9.5px] font-black flex items-center justify-center border-2 border-[#151515] ${cls}">${inner}</div>`;
const stack = (n = 3, size = 22) => `<div class="flex -space-x-2.5">${NEXT.slice(0, n).map(p => face(p, size, 'border-2 border-[#1a1a1a]')).join('')}</div>`;
const glass = 'bg-white/[0.08] border border-white/10';
const arrowLabel = (t) => `<span class="inline-flex items-center gap-0.5">${t}${I('ChevronRight', 11, '', 3)}</span>`;
const CELLS = {
  m1: cell(round(stack(), glass) + badge('+7', 'bg-white text-black', '-bottom-0.5 -right-1'), 'See more'),
  m4: cell(round(I('ArrowRight', 20, 'text-white', 2.25), glass) + badge('7', 'bg-blue-500 text-white'), 'See all'),
  // N1: M1's faces, M4's blue badge with the count; "See all" below.
  n1: cell(round(stack(), glass) + badge('+7', 'bg-blue-500 text-white'), 'See all'),
  // N2: M1's faces, the arrow as the corner badge.
  n2: cell(round(stack(), glass) + badge(I('ArrowRight', 10, '', 3), 'bg-blue-500 text-white w-[20px] h-[20px] !px-0', '-bottom-0.5 -right-1'), '+7 more'),
  // N3: M4's arrow in the middle, two little faces peeking from the top edge.
  n3: cell(round(I('ArrowRight', 19, 'text-white', 2.25), glass) + `<div class="absolute -top-1.5 left-1/2 -translate-x-1/2">${stack(2, 18)}</div>`, arrowLabel('+7 more')),
  // N4: faces filling the circle (bigger, 2 of them), a blue "7" on top like M4.
  n4: cell(round(stack(2, 28), glass) + badge('7', 'bg-blue-500 text-white'), arrowLabel('See all')),
  // N5: half and half: faces on the left, arrow on the right, inside one pill-shaped circle.
  n5: cell(round(`<div class="flex items-center gap-1">${stack(2, 20)}${I('ChevronRight', 14, 'text-white', 3)}</div>`, glass), 'See all · 7'),
  // N6: M1 with the label carrying the arrow, count in the badge.
  n6: cell(round(stack(), glass) + badge('+7', 'bg-white text-black', '-bottom-0.5 -right-1'), arrowLabel('See all')),
};

const people = (key) => `<div class="w-[366px] bg-white/5 rounded-xl border border-white/5 p-2.5 flex flex-col gap-2.5">
  <div class="h-[36px] rounded-[12px] bg-black/25 border border-white/[0.06] flex items-center gap-2 px-2.5 text-gray-500 text-[12px]">${I('Search', 14)}Search people</div>
  <div class="grid grid-cols-4 gap-y-2.5">${PEOPLE.map(avatar).join('')}${CELLS[key]}</div></div>`;
const panel = (key) => `<div class="p-3 rounded-[24px]" style="background:linear-gradient(170deg,#0f3a37,#0b1f1e)"><div class="p-3 rounded-[20px] bg-[#0a0a0a]/70">${people(key)}</div></div>`;

const OPTIONS = [
  ['m1', 'M1 · Caras apiladas (ronda 10)', 'Como referencia.'],
  ['m4', 'M4 · Flecha al costado (ronda 10)', 'Como referencia.'],
  ['n1', 'N1 · Caras + globito azul', 'Las caras de M1 con el globito azul de M4 arriba ("+7") y "See all" debajo.'],
  ['n2', 'N2 · Caras + flecha en el globito', 'Las caras de M1; el globito de la esquina es una flechita azul →. Debajo: "+7 more".'],
  ['n3', 'N3 · Flecha con caras asomando', 'La flecha de M4 en el centro y dos caritas asomándose por el borde de arriba. Debajo: "+7 more ›".'],
  ['n4', 'N4 · Dos caras grandes + azul', 'Dos caras más grandes llenando el círculo y el globito azul "7" de M4. Debajo: "See all ›".'],
  ['n5', 'N5 · Caras y flecha juntas', 'Dentro del círculo, dos caritas seguidas de una flechita ›. Debajo: "See all · 7".'],
  ['n6', 'N6 · M1 con flecha en el texto', 'Igual a M1, pero el texto dice "See all ›", con la flechita que indica que se abre al costado.'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-11.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-8"><h1 class="text-[28px] font-black mb-1">"See more" · ronda 11: mezclas de M1 y M4</h1>
<p class="text-gray-400 text-[14px] mb-6">El último lugar de la cuadrilla cuando hay más de 8 personas (tocándolo se abre la lista completa).</p>
<div class="grid grid-cols-4 gap-x-6 gap-y-8 w-[1680px]">${OPTIONS.map(([k, t, d]) => `<div>${panel(k)}<h2 class="text-[17px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[400px] max-w-full">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1750, height: 900 }, deviceScaleFactor: 2 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, 'options-11.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
