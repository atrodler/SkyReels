// Feed details drawer, round 5 (owner 2026-12-07): "How it works" short again, like round 3's flow —
// every rule is one chip inside its box (Sources → Includes → Excludes → Order), chips with more
// behind them have › and open a view of the same sheet (a list's accounts, the words, "All of
// Bluesky"...). "Only if" → "Includes", "Leaves out" → "Excludes". Real data (round5-rules.json,
// made by describeFeed from the feeds' records): Treksky, Women in STEM, Gardening.
// Run: node docs/history/design/feed-info/round5.cjs → options-5.png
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
// The sheet is as tall as its content (no empty room at the bottom: owner).
const phone = (sheet, shift = 0) => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 bg-black">${behind}
  <div class="absolute inset-x-0 bottom-0 max-h-[90%] overflow-hidden ${glass} rounded-t-[35px] border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] z-10"><div class="w-10 h-1 rounded-full bg-white/20 mx-auto mt-3 relative z-10"></div><div style="margin-top:-${shift}px">${sheet}</div></div></div>`;

const head = (f, name) => `<div class="flex items-center gap-3"><img src="${f.avatar}" class="w-14 h-14 rounded-2xl object-cover border border-white/10"><div class="min-w-0 flex-1"><div class="text-[19px] font-black text-white leading-tight truncate">${esc(name)}</div>
  <div class="flex items-center gap-1.5 mt-1 min-w-0"><img src="${f.cav}" class="w-4 h-4 rounded-full shrink-0"><span class="text-[11px] text-gray-300 font-bold truncate">${esc(f.cname)}</span><span class="text-[11px] text-blue-400 truncate">@${f.creator}</span></div></div>
  <button class="w-11 h-11 rounded-full bg-white/5 border border-white/10 flex flex-col items-center justify-center text-gray-200 shrink-0">${I('Heart', 15)}<span class="text-[8.5px] font-bold">${f.likes >= 10000 ? (f.likes / 1000).toFixed(1) + 'K' : f.likes}</span></button></div>`;
const desc = (t) => `<p class="text-[13px] text-gray-300 leading-relaxed">${esc(t).split('\n')[0]}</p>`;
const stat = (l, v, cls = 'text-white') => `<div class="flex-1 flex flex-col items-center py-2"><span class="text-[9px] font-bold text-gray-500 uppercase tracking-widest">${l}</span><span class="text-[12.5px] font-black ${cls}">${v}</span></div>`;
const facts = (created, tool) => `<div class="${cardC} flex divide-x divide-white/5">${stat('Status', '● Online', 'text-green-400')}${stat('Created', created)}${stat('Made with', tool)}</div>`;
const showLink = `<div class="w-full flex items-center justify-between px-1 h-6"><span class="text-[10px] font-bold text-gray-500 uppercase tracking-widest">How it works</span><span class="flex items-center gap-1 text-[11px] font-bold text-gray-400">Hide${I('ChevronDown', 14, 'rotate-180')}</span></div>`;
const actions = `<div class="flex gap-2"><button class="flex-1 h-11 rounded-xl bg-white text-black font-bold text-[13px] flex items-center justify-center gap-2">${I('Bookmark', 16)}Save</button><button class="flex-1 h-11 rounded-xl bg-white/10 text-white font-bold text-[13px] flex items-center justify-center gap-2">${I('Pin', 16)}Pin to Home</button><button class="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-white flex items-center justify-center">${I('Share2', 17)}</button><button class="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-red-400 flex items-center justify-center">${I('Flag', 17)}</button></div>`;
const sheet = (...parts) => `<div class="px-5 pt-6 pb-4 flex flex-col gap-3.5">${parts.join('')}</div>`;

// ---- the flow: one chip per rule; › = opens its details ------------------------------------------
const chip = (icon, t, opens = false, extra = '', img = '') => `<span class="h-[26px] px-2 rounded-lg bg-white/10 text-[11px] font-bold text-white flex items-center gap-1 max-w-full">${img ? `<img src="${img}" class="w-4 h-4 rounded-full">` : I(icon, 12, 'text-gray-400 shrink-0')}<span class="truncate">${t}</span>${extra ? `<span class="text-gray-400 font-medium">${extra}</span>` : ''}${opens ? I('ChevronRight', 12, 'text-gray-500 shrink-0 -mr-0.5') : ''}</span>`;
const chips = (...c) => `<div class="flex flex-wrap gap-1">${c.join('')}</div>`;
const step = (t, body, inline = false) => `<div class="rounded-lg bg-black/20 p-2.5 ${inline ? 'flex items-center justify-between gap-3' : ''}"><div class="text-[9.5px] font-bold text-gray-500 uppercase tracking-widest ${inline ? '' : 'mb-1.5'}">${t}</div>${body}</div>`;
const arrow = `<div class="flex justify-center text-gray-600">${I('ArrowDown', 13)}</div>`;
// A group inside Sources: its sources, then its own Includes / Excludes as small labelled chip rows.
const sub = (label, c) => `<div class="flex items-start gap-1.5"><span class="text-[9.5px] font-bold text-gray-500 w-[52px] shrink-0 pt-[7px]">${label}</span>${chips(...c)}</div>`;
const groupBox = (src, inc = [], exc = []) => `<div class="rounded-lg bg-white/[0.03] border border-white/5 p-2 flex flex-col gap-1.5">${chips(...src)}${inc.length ? sub('Includes', inc) : ''}${exc.length ? sub('Excludes', exc) : ''}</div>`;
const flowCard = (sentence, steps, also = '') => `<div class="${cardC} overflow-hidden"><p class="p-3 pb-0 text-[12.5px] text-gray-200 leading-snug [&_b]:text-white">${sentence}</p><div class="space-y-1.5 p-2.5">${steps.join(arrow)}</div>${also}</div>`;
const order = step('Order', chip('ArrowDownWideNarrow', 'Newest first'), true);

// 1 · Treksky: two groups; the first has its own words and exclusions.
const T = RULES.Treksky;
const tb = T.branches[0];
const tInc = tb.only.find((r) => r.words);
const tExcWords = tb.out.find((r) => r.words);
const trekFlow = flowCard('<b>Posts about Star Trek from all of Bluesky, plus a list of fans</b>, newest first.', [
  step('Sources · 2', `<div class="flex flex-col gap-1.5">${groupBox([chip('Globe', 'All of Bluesky', true)], [chip('TextSearch', 'Matching words', true, String(tInc.words.length))], [chip('MessageSquareOff', 'Replies'), chip('TextSearch', 'Matching words', true, String(tExcWords.words.length)), chip('Users', 'Trek blocks', true)])}${groupBox([chip('Users', 'Treksky crew', true)])}</div>`),
  step('Excludes', chips(chip('Languages', 'Japanese'), chip('CopyMinus', 'Repeats'))),
  order,
]);
const trek = sheet(showLink, trekFlow);

// 2 · the words view: the whole cloud, in its own view of the sheet.
const viewHead = (t) => `<div class="flex items-center gap-2 h-[30px]"><span class="w-[26px] h-[26px] rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-gray-400">${I('ChevronLeft', 15)}</span><span class="flex-1 text-[13px] font-bold text-white">${t}</span><span class="w-[26px] h-[26px] rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-gray-400">${I('X', 13)}</span></div>`;
const word = (w) => `<span class="h-[22px] px-2 rounded-md bg-white/10 text-[11px] font-bold text-white flex items-center">${esc(w)}</span>`;
const wordsView = (side, rule, n = 999) => `<div class="px-5 pt-5 pb-4 flex flex-col gap-2.5">${viewHead('Matching words')}
  <div class="${cardC} p-3"><div class="text-[12.5px] text-white font-bold">${side === 'in' ? 'Includes posts that say any of these' : 'Excludes posts that say any of these'}</div><div class="text-[10.5px] text-gray-500 mt-0.5">${rule.words.length} words · looks in the ${rule.where || 'text'}</div></div>
  ${rule.words.length > 40 ? `<div class="h-9 rounded-lg bg-black/25 border border-white/5 flex items-center gap-2 px-3 text-[12px] text-gray-500">${I('Search', 14)}Find a word</div>` : ''}
  <div class="${cardC} p-2.5 flex flex-wrap gap-1">${rule.words.slice(0, n).map(word).join('')}</div></div>`;

// 3 · "All of Bluesky" explained.
const allView = `<div class="px-5 pt-5 pb-4 flex flex-col gap-2.5">${viewHead('All of Bluesky')}
  <div class="${cardC} p-3 flex gap-3"><div class="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-gray-200 shrink-0">${I('Globe', 18)}</div><div><div class="text-[12.5px] text-white font-bold">Every new post on Bluesky</div><div class="text-[11px] text-gray-400 leading-snug mt-1">Everything people publish, from any server — including people who run their own. The feed only reads the <b class="text-gray-200">last 7 days</b>, then keeps what matches its rules.</div></div></div></div>`;

// 4 · Women in STEM: three groups, one list excluded.
const W = D['Women in STEM'];
const wisFlow = flowCard('<b>Posts with #WomenInSTEM, 👩‍🔬 posts from 5 science lists, and Physgal’s invites</b>, newest first.', [
  step('Sources · 7', `<div class="flex flex-col gap-1.5">${groupBox([chip('Hash', '#WomenInSTEM')])}${groupBox([chip('Users', 'Bluesci 🧪', true), chip('Users', 'For Science! 🧪', true), chip('Users', '#EduSky 🍎', true), chip('Users', 'SciArt Feed Artist List 🐡', true), chip('Users', 'Followers of @afreeparticle.com', true)], [chip('TextSearch', 'Matching words', true, '6')])}${groupBox([chip('', 'Physgal ⚛️', true, '', W.didp[2])], [chip('TextSearch', 'Matching words', true, '1')])}</div>`),
  step('Excludes', chips(chip('Users', 'Women In STEM Block List', true))),
  order,
]);
const wis = sheet(head(W, 'Women in STEM'), desc(W.desc), facts('Nov 2023', 'SkyFeed'), showLink, wisFlow, actions);

// 5 · Gardening: one group — its words go to Includes; the welcome post as "Always shows".
const G = D.Gardening;
const also = `<div class="px-3 py-2.5 border-t border-white/5 flex gap-2.5"><span class="text-gray-400 mt-0.5">${I('ThumbsUp', 13)}</span><div><div class="text-[11.5px] font-bold text-gray-200">Listens to “Show more / less like this”</div><div class="text-[10.5px] text-gray-500 leading-snug">In a post’s menu (⋯), those buttons tell this feed what you want to see more or less of.</div></div></div>`;
const gardenFlow = flowCard('<b>Posts from the “Gardeners” list that say 🌱 or #gardeningfeed</b>, newest first, plus one post it always shows.', [
  step('Sources · 2', chips(chip('Users', 'Gardeners', true, '4,226'), chip('Pin', 'Always shows a post', true))),
  step('Includes', chips(chip('TextSearch', 'Matching words', true, '2'))),
  order,
], also);
const garden = sheet(head(G, 'Gardening'), desc(G.desc), facts('Apr 2023', 'SkyFeed'), showLink, gardenFlow, actions);

const OPTIONS = [
  [phone(garden), '1 · Gardening', 'Corto otra vez: una cajita por paso, una "pastilla" por regla. "Only if" pasa a ser "Includes". Las que tienen › se abren en otra vista del mismo panel (la lista, las palabras, el post).'],
  [phone(trek), '2 · Treksky (solo "How it works")', 'Un feed con 2 grupos: cada grupo es una cajita dentro de Sources, con sus propias pastillas "Includes" / "Excludes". Todo queda dentro de los recuadros. "All of Bluesky" en vez de la frase larga.'],
  [phone(wordsView('in', tInc, 160)), '3 · Tocar "Matching words ›"', 'Se abre la nube de palabras en otra vista (← vuelve). Arriba dice si incluye o excluye y dónde busca. Con muchas palabras aparece "Find a word" para buscar.'],
  [phone(wordsView('out', tExcWords)), '4 · Palabras excluidas', 'Lo mismo para las que deja afuera: "Excludes posts that say any of these".'],
  [phone(allView), '5 · Tocar "All of Bluesky ›"', 'El detalle largo vive acá: todo lo que se publica, de cualquier servidor, últimos 7 días.'],
  [phone(wis), '6 · Women in STEM', '3 grupos (un tag; 5 listas con su condición; una cuenta con la suya) y una lista excluida. "Excludes" junta todo: idiomas, repetidos, listas, palabras, etiquetas.'],
];

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-5.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Feed · detalles, ronda 5</h1>
<p class="text-gray-400 text-[15px] mb-7">"How it works" resumido: una pastilla por regla dentro de cada recuadro; lo que tiene › se abre en otra vista. Datos reales de Gardening, Treksky y Women in STEM.</p>
<div class="grid grid-cols-3 gap-x-8 gap-y-10 w-[1260px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: 1.2 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(OUT, 'options-5.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
