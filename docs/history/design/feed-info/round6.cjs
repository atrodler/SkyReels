// Feed details drawer, round 6 (owner 2026-12-07, with a screenshot of round 3's look): back to
// round 3's compact rows — the step's title on the left, its chips on the right — with the titles
// kept. Every chip with more behind it (›) opens a simple view of the same sheet, with a search
// when it is a long list (words, accounts). Groups of sources: numbered ①② on the sources, and
// a rule that belongs to only one group carries its number. Real data: Treksky, Women in STEM,
// Gardening. Run: node docs/history/design/feed-info/round6.cjs → options-6.png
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

// ---- the flow (round 3's rows) -------------------------------------------------------------------
const num = (n) => `<span class="w-[15px] h-[15px] rounded-full bg-blue-500/25 text-blue-300 text-[9px] font-black flex items-center justify-center shrink-0">${n}</span>`;
const chip = (icon, t, { opens = false, extra = '', img = '', group = 0 } = {}) => `<span class="h-[26px] px-2 rounded-lg bg-white/10 text-[11px] font-bold text-white flex items-center gap-1 max-w-full">${group ? num(group) : ''}${img ? `<img src="${img}" class="w-4 h-4 rounded-full">` : I(icon, 12, 'text-gray-400 shrink-0')}<span class="truncate">${t}</span>${extra ? `<span class="text-gray-400 font-medium">${extra}</span>` : ''}${opens ? I('ChevronRight', 12, 'text-gray-500 shrink-0 -mr-0.5') : ''}</span>`;
const row = (title, chips) => `<div class="rounded-lg bg-black/20 px-2.5 py-2 flex items-center justify-between gap-3"><span class="text-[9.5px] font-bold text-gray-500 uppercase tracking-widest shrink-0">${title}</span><div class="flex flex-wrap justify-end gap-1">${chips.join('')}</div></div>`;
const arrow = `<div class="flex justify-center text-gray-600 -my-0.5">${I('ArrowDown', 12)}</div>`;
const flowCard = (sentence, rows, note = '', also = '') => `<div class="${cardC} overflow-hidden"><p class="px-3 pt-3 text-[12.5px] text-gray-200 leading-snug [&_b]:text-white">${sentence}</p><div class="space-y-1 p-2.5">${rows.join(arrow)}${note ? `<div class="flex items-center gap-1.5 px-1 pt-1 text-[10px] text-gray-500">${num(1)}${num(2)}<span>a rule with a number applies only to that source</span></div>` : ''}</div>${also}</div>`;
const order = row('Order', [chip('ArrowDownWideNarrow', 'Newest first')]);

// 1 · Treksky (the owner's example): two sources; the words, replies and a list apply only to ①.
const T = D.Treksky;
const tb = RULES.Treksky.branches[0];
const tInc = tb.only.find((r) => r.words);
const tExc = tb.out.find((r) => r.words);
const trek = sheet(head(T, 'Treksky'), desc(T.desc), facts('Jul 2026', 'SkyFeed'), showLink,
  flowCard('<b>Posts about Star Trek from all of Bluesky, plus a list of fans</b>, newest first.', [
    row('Sources · 2', [chip('Globe', 'All of Bluesky', { opens: true, group: 1 }), chip('Users', 'Trek Accounts', { opens: true, extra: '16', group: 2 })]),
    row('Includes', [chip('TextSearch', 'Matching words', { opens: true, extra: String(tInc.words.length), group: 1 })]),
    row('Excludes', [chip('MessageSquareOff', 'Replies', { group: 1 }), chip('Users', 'Off Topic Trek', { opens: true, extra: '43', group: 1 }), chip('TextSearch', 'Matching words', { opens: true, extra: String(tExc.words.length), group: 1 }), chip('Languages', 'Japanese'), chip('CopyMinus', 'Repeats')]),
    order,
  ], true), actions);

// 2 · Gardening: one source group, so no numbers.
const G = D.Gardening;
const also = `<div class="px-3 py-2 border-t border-white/5 flex items-center gap-2 text-[10.5px] text-gray-400">${I('ThumbsUp', 12)}<span>Listens to “Show more / less like this”</span>${I('ChevronRight', 12, 'text-gray-500 ml-auto')}</div>`;
const garden = sheet(head(G, 'Gardening'), desc(G.desc), facts('Apr 2023', 'SkyFeed'), showLink,
  flowCard('<b>Posts from the “Gardeners” list that say 🌱 or #gardeningfeed</b>, newest first.', [
    row('Sources · 2', [chip('Users', 'Gardeners', { opens: true, extra: '4,226' }), chip('Pin', 'A pinned post', { opens: true })]),
    row('Includes', [chip('TextSearch', 'Matching words', { opens: true, extra: '2' })]),
    order,
  ], false, also), actions);

// 3 · Women in STEM: three groups.
const W = D['Women in STEM'];
const wis = sheet(head(W, 'Women in STEM'), desc(W.desc), facts('Nov 2023', 'SkyFeed'), showLink,
  flowCard('<b>Posts with #WomenInSTEM, 👩‍🔬 posts from 5 science lists, and Physgal’s invites</b>, newest first.', [
    row('Sources · 7', [chip('Hash', '#WomenInSTEM', { group: 1 }), chip('Users', '5 lists of accounts', { opens: true, extra: '4,644', group: 2 }), chip('', 'Physgal ⚛️', { opens: true, img: W.didp[2], group: 3 })]),
    row('Includes', [chip('TextSearch', 'Matching words', { opens: true, extra: '6', group: 2 }), chip('TextSearch', 'Matching words', { opens: true, extra: '1', group: 3 })]),
    row('Excludes', [chip('Users', 'Women In STEM Block List', { opens: true, extra: '5' })]),
    order,
  ], true), actions);

// ---- the views (same sheet, ← back) --------------------------------------------------------------
const viewHead = (t) => `<div class="flex items-center gap-2 h-[30px]"><span class="w-[26px] h-[26px] rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-gray-400">${I('ChevronLeft', 15)}</span><span class="flex-1 text-[13px] font-bold text-white">${t}</span><span class="w-[26px] h-[26px] rounded-full bg-white/5 border border-white/5 flex items-center justify-center text-gray-400">${I('X', 13)}</span></div>`;
const search = (t) => `<div class="h-9 rounded-lg bg-black/25 border border-white/5 flex items-center gap-2 px-3 text-[12px] text-gray-500">${I('Search', 14)}${t}</div>`;
const line = (t) => `<p class="text-[11px] text-gray-400 leading-snug px-1">${t}</p>`;
const view = (...parts) => `<div class="px-5 pt-5 pb-4 flex flex-col gap-2.5">${parts.join('')}</div>`;
const word = (w) => `<span class="h-[22px] px-2 rounded-md bg-white/10 text-[11px] font-bold text-white flex items-center">${esc(w)}</span>`;
const wordsView = view(viewHead(`Includes · ${tInc.words.length} words`), line(`Posts from ① All of Bluesky must say at least one of these, in the text or photo descriptions.`), search('Find a word'),
  `<div class="${cardC} p-2.5 flex flex-wrap gap-1 max-h-[560px] overflow-hidden">${tInc.words.slice(0, 150).map(word).join('')}</div>`);
const TL = D.treklists.find((l) => l.type === 'remove');
const listView = view(viewHead('Off Topic Trek'), line(`① Excludes posts by the ${TL.count} accounts in this list · by @${TL.by}`), search('Find an account'),
  `<div class="${cardC}">${TL.members.map(([h, n, a]) => `<div class="flex items-center gap-3 px-3 py-2 border-b border-white/5 last:border-0">${a ? `<img src="${a}" class="w-[34px] h-[34px] rounded-full object-cover">` : `<div class="w-[34px] h-[34px] rounded-full bg-white/10"></div>`}<div class="min-w-0 flex-1"><div class="text-[12.5px] font-bold text-white truncate">${esc(n || h)}</div><div class="text-[10.5px] text-gray-500 truncate">@${h}</div></div>${I('ChevronRight', 14, 'text-gray-600')}</div>`).join('')}</div>`);
const allView = view(viewHead('All of Bluesky'), `<div class="${cardC} p-3 text-[12px] text-gray-300 leading-snug">Every new post on Bluesky, from any server. It reads the <b class="text-white">last 7 days</b>.</div>`);

const OPTIONS = [
  [phone(trek), '1 · Treksky', 'Como tu captura: el título a la izquierda y las pastillas a la derecha. Lo que aplica solo a una fuente lleva su número (①); lo que no tiene número aplica a todo. Lo que tiene › se abre.'],
  [phone(garden), '2 · Gardening', 'Una sola fuente → sin números. "Listens to Show more / less" queda como una línea chica abajo (solo si es verdad) y se abre para explicarlo.'],
  [phone(wis), '3 · Women in STEM', 'Tres fuentes con reglas propias: ① un tag, ② 5 listas (se abren todas juntas), ③ una cuenta.'],
  [phone(wordsView), '4 · Tocar "Matching words ›"', 'Vista simple: una línea que explica, un buscador y todas las palabras.'],
  [phone(listView), '5 · Tocar una lista', 'Una línea, buscador de cuentas y la lista. Tocar una cuenta abre su tarjeta.'],
  [phone(allView), '6 · Tocar "All of Bluesky ›"', 'Solo una frase: cuando no hay lista larga, no hay buscador.'],
];

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-6.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Feed · detalles, ronda 6</h1>
<p class="text-gray-400 text-[15px] mb-7">Las filas compactas de tu captura (título a la izquierda, pastillas a la derecha) con todo lo nuevo; cada pastilla con › abre una vista simple. Datos reales.</p>
<div class="grid grid-cols-3 gap-x-8 gap-y-10 w-[1260px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: 1.2 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(OUT, 'options-6.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
