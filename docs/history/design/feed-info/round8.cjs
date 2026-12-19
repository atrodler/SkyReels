// Feed details drawer, round 8 (owner 2026-12-07): option B of round 7, with the down arrow centred
// between the boxes (titles stay small, top left) and a minimal mark for rules that apply to only one
// source: four marks to choose from. Real data: Treksky, Women in STEM, Gardening.
// Run: node docs/history/design/feed-info/round8.cjs → options-8.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const D = require('./round4-data.json');
const RULES = require('./round5-rules.json');
const I = (name, size = 16, cls = '', sw = 2) => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: sw }));
const glass = 'bg-[#0a0a0a]/70 backdrop-blur-3xl';
const cardC = 'rounded-xl bg-white/5 border border-white/5';
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');

const behind = `<div class="absolute inset-0 p-3 pt-[60px] space-y-2 blur-[3px] opacity-50">${[0,1,2,3,4,5,6,7,8,9].map(() => `<div class="h-[64px] rounded-xl bg-white/5 border border-white/10 flex items-center gap-3 px-3"><div class="w-9 h-9 rounded-xl bg-white/10"></div><div class="flex-1"><div class="h-3 w-32 rounded bg-white/20 mb-1.5"></div><div class="h-2 w-44 rounded bg-white/10"></div></div></div>`).join('')}</div><div class="absolute inset-0 bg-black/50"></div>`;
const phone = (sheet) => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 bg-black">${behind}
  <div class="absolute inset-x-0 bottom-0 max-h-[92%] overflow-hidden ${glass} rounded-t-[35px] border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] z-10"><div class="w-10 h-1 rounded-full bg-white/20 mx-auto mt-3 relative z-10"></div>${sheet}</div></div>`;

const head = (f, name) => `<div class="flex items-center gap-3"><img src="${f.avatar}" class="w-14 h-14 rounded-2xl object-cover border border-white/10"><div class="min-w-0 flex-1"><div class="text-[19px] font-black text-white leading-tight truncate">${esc(name)}</div>
  <div class="flex items-center gap-1.5 mt-1 min-w-0"><img src="${f.cav}" class="w-4 h-4 rounded-full shrink-0"><span class="text-[11px] text-gray-300 font-bold truncate">${esc(f.cname)}</span><span class="text-[11px] text-blue-400 truncate">@${f.creator}</span></div></div>
  <button class="w-11 h-11 rounded-full bg-white/5 border border-white/10 flex flex-col items-center justify-center text-gray-200 shrink-0">${I('Heart', 15)}<span class="text-[8.5px] font-bold">${f.likes >= 10000 ? (f.likes / 1000).toFixed(1) + 'K' : f.likes}</span></button></div>`;
const desc = (t) => `<p class="text-[13px] text-gray-300 leading-relaxed">${esc(t).split('\n')[0]}</p>`;
const stat = (l, v, cls = 'text-white') => `<div class="flex-1 flex flex-col items-center py-2"><span class="text-[9px] font-bold text-gray-500 uppercase tracking-widest">${l}</span><span class="text-[12.5px] font-black ${cls}">${v}</span></div>`;
const facts = (created, tool) => `<div class="${cardC} flex divide-x divide-white/5">${stat('Status', '● Online', 'text-green-400')}${stat('Created', created)}${stat('Made with', tool)}</div>`;
const showLink = `<div class="w-full flex items-center justify-between px-1 h-6"><span class="text-[10px] font-bold text-gray-500 uppercase tracking-widest">How it works</span><span class="flex items-center gap-1 text-[11px] font-bold text-gray-400">Hide${I('ChevronDown', 14, 'rotate-180')}</span></div>`;
const actions = `<div class="flex gap-2"><button class="flex-1 h-11 rounded-xl bg-white text-black font-bold text-[13px] flex items-center justify-center gap-2">${I('Bookmark', 16)}Save</button><button class="flex-1 h-11 rounded-xl bg-white/10 text-white font-bold text-[13px] flex items-center justify-center gap-2">${I('Pin', 16)}Pin to Home</button><button class="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-white flex items-center justify-center">${I('Share2', 17)}</button><button class="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-red-400 flex items-center justify-center">${I('Flag', 17)}</button></div>`;
const sheet = (...parts) => `<div class="px-5 pt-6 pb-4 flex flex-col gap-3.5">${parts.join('')}</div>`;

// ---- the flow: small title outside, the box full of chips ------------------------------------------
const chip = (icon, t, { opens = false, extra = '', img = '', mark = '' } = {}) => `<span class="h-[26px] px-2 rounded-lg bg-white/10 text-[11px] font-bold text-white flex items-center gap-1 max-w-full">${mark}${img ? `<img src="${img}" class="w-4 h-4 rounded-full">` : I(icon, 12, 'text-gray-400 shrink-0')}<span class="truncate">${t}</span>${extra ? `<span class="text-gray-400 font-medium">${extra}</span>` : ''}${opens ? I('ChevronRight', 12, 'text-gray-500 shrink-0 -mr-0.5') : ''}</span>`;
const chips = (c) => `<div class="flex flex-wrap gap-1">${c.join('')}</div>`;
const title = (t, first) => `<div class="relative h-[16px] mb-0.5 px-1 flex items-end text-[8.5px] font-bold text-gray-500 uppercase tracking-widest">${t}${first ? '' : `<span class="absolute left-1/2 -translate-x-1/2 bottom-0">${I('ArrowDown', 12, 'text-gray-500')}</span>`}</div>`;
const box = (t, inner, first = false) => `<div>${title(t, first)}<div class="rounded-lg bg-black/20 p-1.5">${inner}</div></div>`;
// Option A: a source with its own rules, right under it.
const own = (label, c) => `<div class="flex items-center gap-1.5 pl-2"><span class="text-[9px] font-bold ${label === 'Includes' ? 'text-emerald-400/80' : 'text-red-400/80'} w-[58px] shrink-0 whitespace-nowrap">${label === 'Includes' ? '+ includes' : '− excludes'}</span>${chips(c)}</div>`;
const srcBlock = (src, inc = [], exc = []) => `<div class="flex flex-col gap-1">${chips([src])}${inc.length ? own('Includes', inc) : ''}${exc.length ? own('Excludes', exc) : ''}</div>`;
const sep = '<div class="h-px bg-white/5 my-0.5"></div>';
// Option B: the source's icon as a small mark on its rules.
const mk = (icon) => `<span class="w-[16px] h-[16px] rounded-full bg-blue-500/25 text-blue-300 flex items-center justify-center shrink-0">${I(icon, 10)}</span>`;
const flowCard = (sentence, boxes, also = '') => `<div class="${cardC} overflow-hidden"><p class="px-3 pt-3 text-[12.5px] text-gray-200 leading-snug [&_b]:text-white">${sentence}</p><div class="space-y-1.5 p-2.5 pt-2">${boxes.join('')}</div>${also}</div>`;
const order = box('Order', chips([chip('ArrowDownWideNarrow', 'Newest first')]));


// Marks for "only for this source". Each takes the source's colour.
const C = { blue: ['#60a5fa', 'rgba(96,165,250,.14)', 'rgba(96,165,250,.45)'], amber: ['#fbbf24', 'rgba(251,191,36,.14)', 'rgba(251,191,36,.45)'] };
const dot = (c) => `<span class="w-[7px] h-[7px] rounded-full shrink-0" style="background:${C[c][0]}"></span>`;
const MARKS = {
  dot: { mark: (c) => dot(c), legend: true },                         // M1 a dot before the rule
  link: { mark: (c) => dot(c), src: (c) => dot(c), legend: false },   // M2 the same dot on the source: colour links them
  edge: { style: (c) => `box-shadow: inset 2px 0 0 ${C[c][0]}`, src: (c) => dot(c), legend: false }, // M3 a coloured line on the chip's left
  tint: { style: (c) => `background:${C[c][1]}; box-shadow: inset 0 0 0 1px ${C[c][2]}`, legend: false, srcTint: true }, // M4 tinted chip
};
const chipM = (icon, t, o = {}, m, c) => {
  if (!m || !c) return chip(icon, t, o);
  const html = chip(icon, t, { ...o, mark: m.mark ? m.mark(c) : '' });
  return m.style ? html.replace('<span class="h-[26px]', `<span style="${m.style(c)}" class="h-[26px]`) : html;
};
const srcChip = (icon, t, o, m, c) => {
  if (!m || !c) return chip(icon, t, o);
  if (m.srcTint) return chipM(icon, t, o, m, c);
  return m.src ? chip(icon, t, { ...o, mark: m.src(c) }) : chip(icon, t, o);
};

const T = D.Treksky;
const tb = RULES.Treksky.branches[0];
const tInc = tb.only.find((r) => r.words);
const tExc = tb.out.find((r) => r.words);
const trekSentence = '<b>Posts about Star Trek from all of Bluesky, plus a list of fans</b>, newest first.';
const trek = (m) => sheet(head(T, 'Treksky'), desc(T.desc), facts('Jul 2026', 'SkyFeed'), showLink, flowCard(trekSentence, [
  box('Sources · 2', chips([srcChip('Globe', 'All of Bluesky', { opens: true }, m, 'blue'), chip('Users', 'Trek Accounts', { opens: true, extra: '16' })]), true),
  box('Includes', chips([chipM('TextSearch', 'Matching words', { opens: true, extra: String(tInc.words.length) }, m, 'blue')])),
  box('Excludes', chips([chipM('MessageSquareOff', 'Replies', {}, m, 'blue'), chipM('Users', 'Off Topic Trek', { opens: true, extra: '43' }, m, 'blue'), chipM('TextSearch', 'Matching words', { opens: true, extra: String(tExc.words.length) }, m, 'blue'), chip('Languages', 'Japanese'), chip('CopyMinus', 'Repeats')])),
  order,
], m.legend ? `<div class="px-3 py-2 border-t border-white/5 flex items-center gap-1.5 text-[10px] text-gray-500">${dot('blue')}<span>only for posts from All of Bluesky</span></div>` : ''), actions);

// Women in STEM: two sources with rules of their own → two colours.
const W = D['Women in STEM'];
const wisSentence = '<b>Posts with #WomenInSTEM, 👩‍🔬 posts from 5 science lists, and Physgal’s invites</b>, newest first.';
const wis = (m) => sheet(head(W, 'Women in STEM'), desc(W.desc), facts('Nov 2023', 'SkyFeed'), showLink, flowCard(wisSentence, [
  box('Sources · 7', chips([chip('Hash', '#WomenInSTEM'), srcChip('Users', '5 lists of accounts', { opens: true, extra: '4,644' }, m, 'blue'), srcChip('', 'Physgal ⚛️', { opens: true, img: W.didp[2] }, m, 'amber')]), true),
  box('Includes', chips([chipM('TextSearch', 'Matching words', { opens: true, extra: '6' }, m, 'blue'), chipM('TextSearch', 'Matching words', { opens: true, extra: '1' }, m, 'amber')])),
  box('Excludes', chips([chip('Users', 'Women In STEM Block List', { opens: true, extra: '5' })])),
  order,
]), actions);

// Gardening: one source, nothing to mark.
const G = D.Gardening;
const also = `<div class="px-3 py-2 border-t border-white/5 flex items-center gap-2 text-[10.5px] text-gray-400">${I('ThumbsUp', 12)}<span>Listens to “Show more / less like this”</span>${I('ChevronRight', 12, 'text-gray-500 ml-auto')}</div>`;
const garden = sheet(head(G, 'Gardening'), desc(G.desc), facts('Apr 2023', 'SkyFeed'), showLink, flowCard('<b>Posts from the “Gardeners” list that say 🌱 or #gardeningfeed</b>, newest first.', [
  box('Sources · 2', chips([chip('Users', 'Gardeners', { opens: true, extra: '4,226' }), chip('Pin', 'A pinned post', { opens: true })]), true),
  box('Includes', chips([chip('TextSearch', 'Matching words', { opens: true, extra: '2' })])),
  order,
], also), actions);

const OPTIONS = [
  [phone(trek(MARKS.dot)), 'M1 · Punto + leyenda', 'Un punto de color delante de cada regla de una sola fuente, y una línea abajo que dice de qué fuente es.'],
  [phone(trek(MARKS.link)), 'M2 · Punto también en la fuente (recomendada)', 'El mismo punto aparece en “All of Bluesky”: el color une la regla con su fuente, sin leyenda.'],
  [phone(trek(MARKS.edge)), 'M3 · Línea de color al costado', 'Una rayita de color en el borde izquierdo de la regla; la fuente lleva el punto. Sin leyenda.'],
  [phone(trek(MARKS.tint)), 'M4 · Chip teñido', 'La fuente y sus reglas llevan el mismo fondo de color suave. Sin leyenda.'],
  [phone(wis(MARKS.link)), 'M2 con dos fuentes · Women in STEM', 'Cuando dos fuentes tienen reglas propias, cada una tiene su color (azul, ámbar).'],
  [phone(garden), 'Gardening · una sola fuente', 'Nada que marcar: todo aplica a todo.'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-8.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Feed · detalles, ronda 8</h1>
<p class="text-gray-400 text-[15px] mb-7">Opción B con la flecha centrada entre recuadros y cuatro marcas minimalistas para “solo aplica a esta fuente”. Datos reales.</p>
<div class="grid grid-cols-3 gap-x-8 gap-y-10 w-[1250px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: 1.2 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(OUT, 'options-8.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
