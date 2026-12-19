// Feed details drawer, round 4 (owner 2026-12-07): "How it works" says everything the rules hold.
// Sources are rows that open what they point to (a list's accounts, an account, a post), the words a
// feed looks for are shown, "Keeps" becomes "Only if" / "Leaves out", the grey extras line is gone
// (only "Listens to Show more / less" stays, explained, when true), ⋯ becomes Report, Share opens
// the same Share sheet as posts. Real data (round4-data.json): Gardening, Women in STEM, Treksky
// (SkyFeed) and Fungi Friends (Graze).
// Run: node docs/history/design/feed-info/round4.cjs → options-4.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const D = require('./round4-data.json');
const I = (name, size = 16, cls = '', sw = 2) => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: sw }));
const glass = 'bg-[#0a0a0a]/70 backdrop-blur-3xl';
const cardC = 'rounded-xl bg-white/5 border border-white/5';
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;');

const behind = `<div class="absolute inset-0 p-3 pt-[60px] space-y-2 blur-[3px] opacity-50">${[0,1,2,3,4,5,6,7,8,9].map(() => `<div class="h-[64px] rounded-xl bg-white/5 border border-white/10 flex items-center gap-3 px-3"><div class="w-9 h-9 rounded-xl bg-white/10"></div><div class="flex-1"><div class="h-3 w-32 rounded bg-white/20 mb-1.5"></div><div class="h-2 w-44 rounded bg-white/10"></div></div></div>`).join('')}</div><div class="absolute inset-0 bg-black/50"></div>`;
// `shift` scrolls the sheet's content up (the drawer scrolls inside itself).
const phone = (sheet, shift = 0) => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 bg-black">${behind}
  <div class="absolute inset-x-0 bottom-0 h-[92%] overflow-hidden ${glass} rounded-t-[35px] border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] z-10"><div class="w-10 h-1 rounded-full bg-white/20 mx-auto mt-3 relative z-10"></div><div style="transform:translateY(-${shift}px)">${sheet}</div></div></div>`;

const head = (f, name) => `<div class="flex items-center gap-3"><img src="${f.avatar}" class="w-14 h-14 rounded-2xl object-cover border border-white/10"><div class="min-w-0 flex-1"><div class="text-[19px] font-black text-white leading-tight truncate">${esc(name)}</div>
  <div class="flex items-center gap-1.5 mt-1 min-w-0"><img src="${f.cav}" class="w-4 h-4 rounded-full shrink-0"><span class="text-[11px] text-gray-300 font-bold truncate">${esc(f.cname)}</span><span class="text-[11px] text-blue-400 truncate">@${f.creator}</span></div></div>
  <button class="w-11 h-11 rounded-full bg-white/5 border border-white/10 flex flex-col items-center justify-center text-gray-200 shrink-0">${I('Heart', 15)}<span class="text-[8.5px] font-bold">${f.likes >= 10000 ? (f.likes / 1000).toFixed(1) + 'K' : f.likes}</span></button></div>`;
const desc = (t) => `<p class="text-[13px] text-gray-300 leading-relaxed">${esc(t).split('\n')[0]}</p>`;
const stat = (l, v, cls = 'text-white') => `<div class="flex-1 flex flex-col items-center py-2"><span class="text-[9px] font-bold text-gray-500 uppercase tracking-widest">${l}</span><span class="text-[12.5px] font-black ${cls}">${v}</span></div>`;
const facts = (created, tool) => `<div class="${cardC} flex divide-x divide-white/5">${stat('Status', '● Online', 'text-green-400')}${stat('Created', created)}${stat('Made with', tool)}</div>`;
const showLink = (open) => `<div class="w-full flex items-center justify-between px-1 h-6"><span class="text-[10px] font-bold text-gray-500 uppercase tracking-widest">How it works</span><span class="flex items-center gap-1 text-[11px] font-bold text-gray-400">${open ? 'Hide' : 'Show details'}${I('ChevronDown', 14, open ? 'rotate-180' : '')}</span></div>`;
const actions = `<div class="flex gap-2"><button class="flex-1 h-11 rounded-xl bg-white text-black font-bold text-[13px] flex items-center justify-center gap-2">${I('Bookmark', 16)}Save</button><button class="flex-1 h-11 rounded-xl bg-white/10 text-white font-bold text-[13px] flex items-center justify-center gap-2">${I('Pin', 16)}Pin to Home</button><button class="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-white flex items-center justify-center">${I('Share2', 17)}</button><button class="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-red-400 flex items-center justify-center">${I('Flag', 17)}</button></div>`;

// ---- the rules -----------------------------------------------------------------------------------
const title = (t) => `<div class="text-[9.5px] font-bold text-gray-500 uppercase tracking-widest px-1 mb-1">${t}</div>`;
const word = (w, cls = 'bg-white/10 text-white') => `<span class="h-[22px] px-2 rounded-md ${cls} text-[11px] font-bold flex items-center">${esc(w)}</span>`;
const more = (n, open) => `<span class="h-[22px] px-2 rounded-md border border-white/15 text-[11px] font-bold text-gray-300 flex items-center gap-1">${open ? 'Show less' : `+${n} more`}${I('ChevronDown', 12, open ? 'rotate-180' : '')}</span>`;
const words = (ws, extra = '') => `<div class="flex flex-wrap gap-1 mt-1.5">${ws.map((w) => word(w)).join('')}${extra}</div>`;
const cond = (icon, label, body, where = '') => `<div class="mt-1.5 rounded-lg bg-black/25 px-2.5 py-2"><div class="flex items-center gap-1.5 text-[11px] text-gray-400 font-bold">${I(icon, 12)}${label}${where ? `<span class="ml-auto text-[10px] font-medium text-gray-500">${where}</span>` : ''}</div>${body}</div>`;
// A source / rule row: icon, title, note, opens something (›) when there is more.
const row = (icon, t, note, opens, after = '', img = '') => `<div class="px-3 py-2.5 border-b border-white/5 last:border-0"><div class="flex items-center gap-3">${img ? `<img src="${img}" class="w-8 h-8 rounded-lg object-cover shrink-0">` : `<div class="w-8 h-8 rounded-lg bg-white/10 text-gray-200 flex items-center justify-center shrink-0">${I(icon, 15)}</div>`}<div class="min-w-0 flex-1"><div class="text-[12.5px] text-white font-bold truncate">${t}</div>${note ? `<div class="text-[10.5px] text-gray-500 truncate">${note}</div>` : ''}</div>${opens ? I('ChevronRight', 15, 'text-gray-500 shrink-0') : ''}</div>${after}</div>`;
const group = (t, rows) => `<div>${title(t)}<div class="${cardC}">${rows}</div></div>`;
const sentence = (s) => `<p class="text-[12.5px] text-gray-200 leading-snug px-1 [&_b]:text-white">${s}</p>`;
const order = (icon, t) => `<div class="flex items-center justify-between ${cardC} px-3 h-11"><span class="text-[9.5px] font-bold text-gray-500 uppercase tracking-widest">Order</span><span class="flex items-center gap-1.5 text-[12px] font-bold text-white">${I(icon, 14, 'text-gray-400')}${t}</span></div>`;
const also = (t, s) => `<div class="flex gap-2.5 ${cardC} px-3 py-2.5"><span class="text-gray-400 mt-0.5">${I('ThumbsUp', 14)}</span><div><div class="text-[12px] font-bold text-white">${t}</div><div class="text-[10.5px] text-gray-500 leading-snug">${s}</div></div></div>`;
const sheet = (...parts) => `<div class="px-5 pt-6 pb-6 flex flex-col gap-3.5">${parts.join('')}</div>`;

// 1 · Gardening: a list of accounts, only posts that say 🌱 or #gardeningfeed, newest first, + a post.
const G = D.Gardening, GL = D.glist;
const gardening = sheet(head(G, 'Gardening'), desc(G.desc), facts('Apr 2023', 'SkyFeed'), showLink(true),
  sentence('<b>Posts from the 4,226 accounts in “Gardeners” that say 🌱 or #gardeningfeed</b>, newest first, plus one pinned post.'),
  group('Takes posts from', row('Users', esc(GL.name), `A list · 4,226 accounts · by @${GL.by} · last 24 h`, true, cond('TextSearch', 'Only if it says', words(['🌱', '#gardeningfeed']), 'in the text')) +
    row('FileText', '“📌 Welcome to the gardening feed! Open this thread…”', 'One post, always in the feed', true)),
  order('ArrowDownWideNarrow', 'Newest first'), actions);

// 2 · Women in STEM: three groups, each with its own condition, then one list left out.
const W = D['Women in STEM'], L = D.lists;
const wis = sheet(head(W, 'Women in STEM'), desc(W.desc), facts('Nov 2023', 'SkyFeed'), showLink(true),
  sentence('<b>Posts tagged #WomenInSTEM, posts with 👩‍🔬 from 5 science lists, and Physgal’s posts that invite you to post</b>, newest first.'),
  group('Takes posts from',
    row('Hash', '#WomenInSTEM', 'A tag · last 7 days', false) +
    row('Users', '5 lists · 4,644 accounts', `${esc(L[1].name)}, ${esc(L[2].name)}, ${esc(L[3].name)}, ${esc(L[0].name)}, followers of an account`, true, cond('TextSearch', 'Only if it says', words(['👩‍🔬', '👩🏻‍🔬', '👩🏽‍🔬', '👩🏿‍🔬'], more(2, false)), 'in the text')) +
    row('', esc(W.didp[1]), `@${W.didp[0]} · one account`, true, cond('TextSearch', 'Only if it says', words(['Anyone can post to this feed using #WomenInSTEM'])), W.didp[2])),
  group('Leaves out', row('UserX', 'Accounts in “Women In STEM Block List”', 'A list · 5 accounts', true)),
  order('ArrowDownWideNarrow', 'Newest first'));

// 3 · a list opened: a view of the same sheet (slides in, ← back), its accounts.
const listView = `<div class="px-5 pt-5 pb-6 flex flex-col gap-3"><div class="flex items-center gap-2 h-9"><span class="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-white">${I('ArrowLeft', 17)}</span><span class="flex-1 text-center text-[13px] font-bold text-white">List</span><span class="w-9 h-9 rounded-full bg-white/5 flex items-center justify-center text-gray-300">${I('X', 16)}</span></div>
  <div class="${cardC} p-3 flex gap-3"><img src="${G.avatar}" class="w-12 h-12 rounded-xl object-cover"><div class="min-w-0"><div class="text-[15px] font-black text-white">${esc(GL.name)}</div><div class="text-[11px] text-gray-400">4,226 accounts · by <span class="text-blue-400">@${GL.by}</span></div><div class="text-[11px] text-gray-500 leading-snug mt-1 line-clamp-3">${esc(GL.desc)}</div></div></div>
  <div class="text-[10.5px] text-gray-500 px-1">The feed reads the posts of every account in this list.</div>
  <div class="${cardC}">${GL.members.map(([h, n, a]) => `<div class="flex items-center gap-3 px-3 py-2 border-b border-white/5 last:border-0">${a ? `<img src="${a}" class="w-[34px] h-[34px] rounded-full object-cover">` : `<div class="w-[34px] h-[34px] rounded-full bg-white/10"></div>`}<div class="min-w-0 flex-1"><div class="text-[12.5px] font-bold text-white truncate">${esc(n || h)}</div><div class="text-[10.5px] text-gray-500 truncate">@${h}</div></div>${I('ChevronRight', 14, 'text-gray-600')}</div>`).join('')}</div></div>`;

// 4 · Treksky: every new post, only if it mentions Star Trek words (all shown when opened), leaves out a lot.
const T = D.Treksky;
const TW = ['startrek', 'treksky', 'spock', 'picard', 'janeway', 'klingon', 'vulcan', 'deep space nine', 'tpol', 'jem hadar', 'tribble', 'kobayashi maru', 'uhura', 'worf', 'starfleet', 'warp core', 'tricorder', 'holodeck', 'borg cube', 'seven of nine', 'q continuum', 'ferengi', 'lcars', 'captain kirk'];
const trek = sheet(showLink(true),
  sentence('<b>Every new post on Bluesky that mentions Star Trek</b> (one of 296 words), no replies, plus the posts of one list, newest first.'),
  group('Takes posts from',
    row('Globe', 'Every new post on Bluesky', 'From any server · last 7 days', false,
      cond('TextSearch', 'Only if it mentions one of 296', words(TW, more(272, false)), 'text · photo descriptions') +
      cond('MessageSquareOff', 'Not replies', '') + cond('UserX', 'Not from accounts in “Trek blocks”', '')) +
    row('Users', 'Treksky crew', 'A list · 86 accounts', true)),
  group('Leaves out',
    row('TextSearch', 'Posts that say…', 'in the text', false, words(['Films you’ve watched more than six times with a gif', 'not star trek', 'isn’t Star Trek', 'pay gorn'], more(9, false))) +
    row('Languages', 'Posts in Japanese', '', false) +
    row('CopyMinus', 'Repeats', 'The same post only once', false)),
  order('ArrowDownWideNarrow', 'Newest first'));

// 5 · Fungi Friends (Graze): rules private, order known, listens to Show more / less.
const F = D['Fungi Friends'];
const fungi = sheet(head(F, 'Fungi Friends'), desc(F.desc), facts('Oct 2025', 'Graze'), showLink(true),
  `<div class="${cardC} p-3 flex gap-3"><span class="text-gray-400 mt-0.5">${I('Lock', 15)}</span><p class="text-[12.5px] text-gray-300 leading-snug">Graze doesn't publish how it picks posts. Only its order is public.</p></div>`,
  order('ArrowDownWideNarrow', 'Newest first'),
  also('Listens to “Show more / less like this”', 'In a post’s menu (⋯), those buttons tell this feed what you want to see more or less of.'), actions);

// 6 · Share: the same sheet as a post's, with the feed at the top.
const PEOPLE = [...GL.members.slice(0, 7).map((m) => m[2] || ''), ''];
const share = `<div class="px-4 pt-6 pb-6 flex flex-col gap-2"><div class="${cardC} p-2.5 flex items-center gap-3"><img src="${G.avatar}" class="w-11 h-11 rounded-xl object-cover"><div class="min-w-0"><div class="text-[13px] font-bold text-white">Gardening</div><div class="text-[11px] text-gray-500">Feed by @${G.creator}</div></div></div>
  <div class="${cardC} p-2.5"><div class="h-9 rounded-lg bg-black/25 flex items-center gap-2 px-3 text-[12px] text-gray-500">${I('Search', 14)}Search people</div><div class="grid grid-cols-4 gap-y-3 mt-3">${PEOPLE.map((a, k) => `<div class="flex flex-col items-center gap-1">${k === 7 ? `<div class="w-14 h-14 rounded-full bg-white/10 flex items-center justify-center text-[12px] font-bold">+24</div>` : `<img src="${a}" class="w-14 h-14 rounded-full object-cover bg-white/10">`}<span class="text-[10px] text-gray-400 truncate w-16 text-center">${k === 7 ? 'See more' : esc((GL.members[k][1] || GL.members[k][0]).split(' ')[0])}</span></div>`).join('')}</div></div>
  <div class="${cardC} h-11 flex items-center gap-3 px-3 text-[13px] font-bold text-white">${I('Link', 15, 'text-gray-400')}Copy link</div>
  <div class="grid grid-cols-2 gap-2"><div class="${cardC} h-11 flex items-center gap-3 px-3 text-[13px] font-bold text-white">${I('Send', 15, 'text-gray-400')}Share to…</div><div class="${cardC} h-11 flex items-center gap-3 px-3 text-[13px] font-bold text-white">${I('QrCode', 15, 'text-gray-400')}QR code</div></div>
  <div class="flex gap-2"><div class="flex-1 h-11 rounded-xl bg-black/25 border border-white/5 flex items-center px-3 text-[12px] text-gray-500">Add a message…</div><div class="h-11 px-4 rounded-xl bg-white/10 text-gray-400 font-bold text-[13px] flex items-center">Send</div></div></div>`;

const OPTIONS = [
  [phone(gardening), '1 · Gardening (abierto)', 'Las fuentes son filas. Cada una lleva abajo su condición ("Only if it says 🌱 · #gardeningfeed", y dónde mira: el texto). Las que tienen más info llevan › y se abren (la lista, el post). Abajo, la bandera reemplaza a ⋯: es Report directo.'],
  [phone(wis, 330), '2 · Women in STEM (bajando)', 'Un feed con 3 grupos, cada uno con su propia condición. "Leaves out" (deja afuera) reemplaza a "Keeps". Cuando son muchas palabras se ven las primeras y "+n more" las despliega ahí mismo.'],
  [phone(listView), '3 · Tocar una lista', 'Se abre dentro del mismo panel (se desliza, como "See more" en Share; ← o atrás vuelve). Nombre, quién la hizo, descripción y todas sus cuentas; tocar una abre su tarjeta.'],
  [phone(trek), '4 · Treksky (abierto)', '"Every new post on Bluesky" = todo lo que se publica en la red, de cualquier servidor, últimos 7 días. Las 296 palabras que busca se pueden ver todas. "Leaves out": frases, idioma, repetidos.'],
  [phone(fungi), '5 · Graze (reglas privadas)', 'Graze no publica cómo elige, pero sí el orden, así que se muestra. La línea gris de antes desaparece: "Listens to Show more / less" aparece solo si es así, explicado. "No labels" y "Any kind of post" se van (no decían nada).'],
  [phone(share), '6 · Share', 'El mismo panel de compartir de los posts, con el feed arriba: mandar por mensaje, Copy link, Share to… (WhatsApp, etc.) y QR.'],
];

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-4.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Feed · detalles, ronda 4</h1>
<p class="text-gray-400 text-[15px] mb-7">"How it works" con todo lo que dicen las reglas, en palabras claras. Datos reales de Gardening, Women in STEM, Treksky (SkyFeed) y Fungi Friends (Graze).</p>
<div class="grid grid-cols-3 gap-x-8 gap-y-10 w-[1260px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: 1.2 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(OUT, 'options-4.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
