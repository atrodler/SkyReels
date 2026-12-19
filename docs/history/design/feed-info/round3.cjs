// Feed details drawer, round 3 (owner 2026-12-07): header (photo, name, creator, ❤️ likes to tap),
// one summary line (status · created · made with), then "Show details" opening the whole algorithm
// at once (no folds inside), nothing said twice, no link (Share has it), no "What it shows".
// Real data: "Nature Photography 📷" (SkyFeed) — its record's rules and its latest 30 posts.
// Run: node docs/history/design/feed-info/round3.cjs → options-3.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const I = (name, size = 16, cls = '', sw = 2) => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: sw }));
const AV = 'https://cdn.bsky.app/img/avatar/plain/did:plc:cngpbn4gngkf7oenuzysanng/bafkreic5jgfemahnopxuxzh5ewod4isll4htyqbgcppe2c7r6n7lie7qy4';
const CREATOR = 'https://cdn.bsky.app/img/avatar/plain/did:plc:cngpbn4gngkf7oenuzysanng/bafkreiccbzzhxnpes7ik32vfidvix7pmpend7osmiyanoqgvgmw5yolfiu';
const TOP = ["https://cdn.bsky.app/img/avatar/plain/did:plc:qjg7t7f6ijhdrgar6wt43u7t/bafkreiaf5izi5eqswm6wehcpxymbthcye56hwnqmad5ebtapdmqet5cu2i", "https://cdn.bsky.app/img/avatar/plain/did:plc:lcc46zgyhccizspgvac6g5yv/bafkreics5klgnjlass3qsliy6cgbrvzyu5ecvkrs5ujdqwc344zcs72ezu", "https://cdn.bsky.app/img/avatar/plain/did:plc:ikog4kcdm3ywcgln7slf4adf/bafkreibwm3f6dqklstfr4npvpz55d43kplxu6nbzazefr2ipkauikdq3we", "https://cdn.bsky.app/img/avatar/plain/did:plc:mqc5s47ujj4g4jybtibxuyrd/bafkreigfcgblv7czffbhk6soe4h27jyt6d4wowz6awapcn7yyaklar3mri"];
const NAME = 'Nature Photography 📷';
const DESC = 'Nature photography collected from the Birds, Mammals, Reptiles &amp; Amphibians, Fungi Friends, Marine Life, and Naturalists feeds.';
const glass = 'bg-[#0a0a0a]/70 backdrop-blur-3xl';
const cardC = 'rounded-xl bg-white/5 border border-white/5';

const behind = `<div class="absolute inset-0 p-3 pt-[60px] space-y-2 blur-[3px] opacity-50">${[0,1,2,3,4,5,6,7,8,9].map(() => `<div class="h-[64px] rounded-xl bg-white/5 border border-white/10 flex items-center gap-3 px-3"><div class="w-9 h-9 rounded-xl bg-white/10"></div><div class="flex-1"><div class="h-3 w-32 rounded bg-white/20 mb-1.5"></div><div class="h-2 w-44 rounded bg-white/10"></div></div></div>`).join('')}</div><div class="absolute inset-0 bg-black/50"></div>`;
const phone = (sheet) => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 bg-black">${behind}
  <div class="absolute inset-x-0 bottom-0 max-h-[94%] overflow-hidden ${glass} rounded-t-[35px] border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] z-10"><div class="w-10 h-1 rounded-full bg-white/20 mx-auto mt-3"></div>${sheet}</div></div>`;

// ---- pieces -------------------------------------------------------------------------------
const head = `<div class="flex items-center gap-3"><img src="${AV}" class="w-14 h-14 rounded-2xl object-cover border border-white/10"><div class="min-w-0 flex-1"><div class="text-[19px] font-black text-white leading-tight truncate">${NAME}</div>
  <div class="flex items-center gap-1.5 mt-1"><img src="${CREATOR}" class="w-4 h-4 rounded-full"><span class="text-[11px] text-gray-300 font-bold">AvianWI</span><span class="text-[11px] text-blue-400">@avianwi13.bsky.social</span></div></div>
  <button class="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex flex-col items-center justify-center text-gray-200">${I('Heart', 15)}<span class="text-[8.5px] font-bold">573</span></button></div>`;
const desc = `<p class="text-[13px] text-gray-300 leading-relaxed">${DESC}</p>`;
const chip = (icon, txt, cls = 'text-gray-300') => `<span class="h-[26px] px-2.5 rounded-full bg-white/5 border border-white/5 flex items-center gap-1.5 text-[11px] font-bold ${cls}">${I(icon, 12)}${txt}</span>`;
const _chips = `<div class="flex flex-wrap gap-1.5">${chip('Heart', '573 likes')}${chip('CalendarDays', 'Since Jan 2024')}${chip('Wrench', 'SkyFeed')}${chip('CircleCheck', 'Online', 'text-green-400')}</div>`;
const actions = `<div class="flex gap-2"><button class="flex-1 h-11 rounded-xl bg-white text-black font-bold text-[13px] flex items-center justify-center gap-2">${I('Bookmark', 16)}Save</button><button class="flex-1 h-11 rounded-xl bg-white/10 text-white font-bold text-[13px] flex items-center justify-center gap-2">${I('Pin', 16)}Pin to Home</button><button class="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-white flex items-center justify-center">${I('Share2', 17)}</button><button class="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-gray-300 flex items-center justify-center">${I('Ellipsis', 17)}</button></div>`;
// A folding section like today's "Algorithm & Logic": the title line with a summary, a chevron.
const fold = (title, summary, open, body = '') => `<div><div class="flex items-center justify-between px-1 mb-1.5"><span class="text-[10px] font-bold text-gray-500 uppercase tracking-widest">${title}</span><span class="flex items-center gap-1.5 text-[10.5px] text-gray-500">${summary}${I('ChevronDown', 14, open ? 'rotate-180 text-gray-400' : 'text-gray-600')}</span></div>${open ? body : ''}</div>`;
const foldRow = (icon, title, summary, open, body = '') => `<div class="${cardC} overflow-hidden"><div class="flex items-center gap-3 px-3 h-[46px]"><span class="text-gray-400">${I(icon, 16)}</span><span class="flex-1 text-[13px] font-bold text-white">${title}</span><span class="text-[11px] text-gray-500">${summary}</span>${I('ChevronDown', 15, open ? 'rotate-180 text-gray-300' : 'text-gray-600')}</div>${open ? `<div class="border-t border-white/5">${body}</div>` : ''}</div>`;

// The rules (record field skyfeedBuilder) in plain words.
const STEPS = [
  ['Download', 'Takes <b>Birds! 🦉</b>', 'only posts with 15+ likes'],
  ['Plus', 'Adds 5 feeds', 'Mammals, Reptiles/Amphibians, Fungi Friends, Marine Life, Naturalists'],
  ['Hash', 'Adds posts tagged <b>#📷🪺</b>', ''],
  ['Image', 'Keeps only posts with photos', ''],
  ['ArrowDownWideNarrow', 'Newest first', ''],
];
const steps = (boxed = true) => `<div class="${boxed ? cardC : ''} px-3 py-1">${STEPS.map(([ic, t, s], k) => `<div class="flex gap-3 py-2 ${k < STEPS.length - 1 ? 'border-b border-white/5' : ''}"><div class="w-6 h-6 rounded-lg bg-white/10 text-gray-200 flex items-center justify-center shrink-0 mt-0.5">${I(ic, 13)}</div><div class="min-w-0"><div class="text-[12.5px] text-white font-medium [&_b]:font-bold">${t}</div>${s ? `<div class="text-[10.5px] text-gray-500 leading-snug">${s}</div>` : ''}</div></div>`).join('')}</div>`;
const flow = `<div class="space-y-1.5 p-2.5">
  <div class="rounded-lg bg-black/20 p-2.5"><div class="text-[9.5px] font-bold text-gray-500 uppercase tracking-widest mb-1.5">Sources · 7</div><div class="flex flex-wrap gap-1">${['Birds! 🦉 <i class="not-italic text-gray-400">15+ likes</i>', 'Mammals! 🦊', 'Reptiles 🐍', 'Fungi Friends', 'Marine Life 🦑', 'Naturalists 🌿', '#📷🪺'].map(n => `<span class="h-[24px] px-2 rounded-lg bg-white/10 text-[11px] font-bold text-white flex items-center gap-1">${n}</span>`).join('')}</div></div>
  <div class="flex justify-center text-gray-600">${I('ArrowDown', 13)}</div>
  <div class="rounded-lg bg-black/20 p-2.5 flex items-center justify-between"><span class="text-[9.5px] font-bold text-gray-500 uppercase tracking-widest">Keeps</span>${chip('Image', 'Posts with photos')}</div>
  <div class="flex justify-center text-gray-600">${I('ArrowDown', 13)}</div>
  <div class="rounded-lg bg-black/20 p-2.5 flex items-center justify-between"><span class="text-[9.5px] font-bold text-gray-500 uppercase tracking-widest">Order</span>${chip('ArrowDownWideNarrow', 'Newest first')}</div></div>`;

// ---- summary line styles (status · created · made with; the likes are on the heart) -------
const dot = '<span class="text-gray-600">·</span>';
const line1 = `<div class="flex items-center gap-2 text-[11.5px] font-bold text-gray-300 whitespace-nowrap"><span class="flex items-center gap-1.5 text-green-400"><span class="w-1.5 h-1.5 rounded-full bg-green-400 shadow-[0_0_6px_#4ade80]"></span>Online</span>${dot}<span class="flex items-center gap-1">${I('CalendarDays', 12, 'text-gray-500')}Jan 2024</span>${dot}<span class="flex items-center gap-1">${I('Wrench', 12, 'text-gray-500')}SkyFeed</span></div>`;
const stat = (l, v, cls = 'text-white') => `<div class="flex-1 flex flex-col items-center py-2"><span class="text-[9px] font-bold text-gray-500 uppercase tracking-widest">${l}</span><span class="text-[12.5px] font-black ${cls}">${v}</span></div>`;
const line2 = `<div class="${cardC} flex divide-x divide-white/5">${stat('Status', '● Online', 'text-green-400')}${stat('Created', 'Jan 2024')}${stat('Made with', 'SkyFeed')}</div>`;
const line3 = `<div class="flex gap-1.5">${chip('CircleCheck', 'Online', 'text-green-400')}${chip('CalendarDays', 'Jan 2024')}${chip('Wrench', 'SkyFeed')}</div>`;

// ---- "Show details" buttons -----------------------------------------------------------------
const showBtn = (open) => `<button class="w-full h-9 rounded-xl ${cardC} text-[12px] font-bold text-gray-300 flex items-center justify-center gap-1.5">${open ? 'Hide details' : 'Show details'}${I('ChevronDown', 14, open ? 'rotate-180' : '')}</button>`;
const showLink = (open) => `<button class="w-full flex items-center justify-between px-1 h-6"><span class="text-[10px] font-bold text-gray-500 uppercase tracking-widest">How it works</span><span class="flex items-center gap-1 text-[11px] font-bold text-gray-400">${open ? 'Hide' : 'Show details'}${I('ChevronDown', 14, open ? 'rotate-180' : '')}</span></button>`;

// ---- details (all at once; only what wasn't said above) ---------------------------------------
const sentence = `<p class="text-[12.5px] text-gray-200 leading-snug"><b class="text-white">Photos from 7 nature feeds and the #📷🪺 tag</b>, newest first.</p>`;
const extras = (inner = true) => `<div class="flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-gray-500 ${inner ? 'px-3 py-2.5 border-t border-white/5' : 'px-1'}"><span class="flex items-center gap-1">${I('ThumbsUp', 11)}Doesn't take “show more / less”</span><span class="flex items-center gap-1">${I('Clapperboard', 11)}Any kind of post</span><span class="flex items-center gap-1">${I('Tag', 11)}No labels</span></div>`;
const detailsA = `<div class="${cardC} overflow-hidden"><div class="px-3 pt-3 pb-1">${sentence}</div>${steps(false)}${extras()}</div>`;
const detailsB = `<div class="${cardC} overflow-hidden"><div class="p-3 pb-0">${sentence}</div>${flow}${extras()}</div>`;
const STEPS_N = STEPS.map(([ic, t, s], k) => [k + 1, t, s]);
const detailsC = `<div class="${cardC} overflow-hidden"><div class="px-3 py-1">${STEPS_N.map(([n, t, s], k) => `<div class="flex gap-3 py-2 ${k < STEPS_N.length - 1 ? 'border-b border-white/5' : ''}"><span class="w-5 h-5 rounded-full bg-white text-black text-[10px] font-black flex items-center justify-center shrink-0 mt-0.5">${n}</span><div><div class="text-[12.5px] text-white font-medium [&_b]:font-bold">${t}</div>${s ? `<div class="text-[10.5px] text-gray-500 leading-snug">${s}</div>` : ''}</div></div>`).join('')}</div>${extras()}</div>`;
const detailsPrivate = `<div class="${cardC} overflow-hidden"><div class="p-3 flex gap-3"><span class="text-gray-400 mt-0.5">${I('Lock', 15)}</span><p class="text-[12.5px] text-gray-300 leading-snug">Its rules aren't public: only the people who made it know how it picks posts.</p></div><div class="flex flex-wrap gap-x-3 gap-y-1 text-[10.5px] text-gray-500 px-3 py-2.5 border-t border-white/5"><span class="flex items-center gap-1">${I('ThumbsUp', 11)}Takes “show more / less”</span><span class="flex items-center gap-1">${I('Clapperboard', 11)}Videos only</span><span class="flex items-center gap-1">${I('Tag', 11)}No labels</span></div></div>`;

const sheet = (summary, show, details) => phone(`<div class="p-5 pt-4 space-y-3">${head}${desc}${summary}${show}${details}${actions}<div class="h-2"></div></div>`);
const OPTIONS = [
  [sheet(line1, showBtn(false), ''), 'H1 · Línea simple (cerrado)', 'Una sola línea chica: estado · desde cuándo · con qué está hecho. Debajo, "Show details" como en G3.'],
  [sheet(line1, showBtn(true), detailsA), 'H1 · abierto', 'Todo junto, sin apartados internos: una frase que lo resume, los pasos y, abajo en gris, lo que no se dijo antes (si acepta "show more/less", tipo de posts, etiquetas).'],
  [sheet(line2, showLink(false), ''), 'H2 · Tres datos (cerrado)', 'Los mismos 3 datos en una fila con su nombre chiquito arriba. "Show details" queda a la derecha del título "How it works", como el de hoy.'],
  [sheet(line2, showLink(true), detailsB), 'H2 · abierto', 'Se abre como el diagrama: fuentes → qué deja pasar → orden, con la frase arriba y los extras abajo.'],
  [sheet(line3, showBtn(false), ''), 'H3 · Chips (cerrado)', 'Los datos como tres chips en una fila.'],
  [sheet(line3, showBtn(true), detailsC), 'H3 · abierto', 'Pasos numerados (1, 2, 3…), sin frase: lo más corto.'],
  [sheet(line1, showBtn(true), detailsPrivate), 'Un feed con reglas privadas', 'Para un feed de Graze o de Bluesky (no publican sus reglas): se dice en una línea y se muestran los extras. Ejemplo inventado.'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-3.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Feed · detalles, ronda 3</h1>
<p class="text-gray-400 text-[15px] mb-7">Arriba foto, nombre, creador y ❤️ con sus likes (se puede tocar). Una línea de resumen, "Show details" cerrado por defecto y todo junto al abrir. Datos reales de "Nature Photography 📷".</p>
<div class="grid grid-cols-4 gap-x-8 gap-y-10 w-[1660px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1750, height: 900 }, deviceScaleFactor: 1.2 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: path.join(OUT, 'options-3.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
