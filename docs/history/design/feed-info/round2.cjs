// Feed details drawer, round 2 (owner 2026-12-07): between F1 and F3, every piece of data
// Bluesky gives, no content preview, and the algorithm's detail folded away like today.
// Real data: "Nature Photography 📷" (SkyFeed) — its record's rules and its latest 30 posts.
// Run: node docs/history/design/feed-info/round2.cjs → options-2.png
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
const chips = `<div class="flex flex-wrap gap-1.5">${chip('Heart', '573 likes')}${chip('CalendarDays', 'Since Jan 2024')}${chip('Wrench', 'SkyFeed')}${chip('CircleCheck', 'Online', 'text-green-400')}</div>`;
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
// Measured on the latest 30 posts (real numbers, 2026-12-07).
const MEAS = [['Image', 'Photos', '100%'], ['Video', 'Videos', '0%'], ['MessageCircle', 'Replies', '3%'], ['Languages', 'English', '90%'], ['Zap', 'New posts', '~1/min'], ['Heart', 'Avg. likes', '11']];
const measured = (cols = 3, inner = false) => `<div class="grid grid-cols-${cols} gap-1.5 ${inner ? 'p-2.5' : ''}">${MEAS.map(([ic, l, v]) => `<div class="${inner ? 'rounded-lg bg-black/20' : cardC} py-2 flex flex-col items-center"><span class="text-[15px] font-black text-white">${v}</span><span class="text-[9.5px] font-bold text-gray-500 flex items-center gap-1">${I(ic, 10)}${l}</span></div>`).join('')}</div>`;
const people = `<div class="flex items-center gap-2 px-3 py-2.5 border-t border-white/5"><span class="text-[10.5px] text-gray-500 font-bold">Posts most</span><div class="flex -space-x-2">${TOP.map(u => `<img src="${u}" class="w-6 h-6 rounded-full border-2 border-[#151515]">`).join('')}</div><span class="text-[10.5px] text-gray-400">@earlofphotos and 18 more</span></div>`;
// Every fact Bluesky gives about the feed, as a small table.
const FACTS = [['Wrench', 'Made with', 'SkyFeed'], ['CircleCheck', 'Status', '<span class="text-green-400">Online</span>'], ['CalendarDays', 'Created', 'Jan 11, 2024'], ['Clapperboard', 'Kind', 'Any posts'], ['ThumbsUp', 'Show more / less', 'Not taken'], ['Tag', 'Labels', 'None']];
const facts = (inner = false) => `<div class="${inner ? '' : cardC} px-3 py-0.5 grid grid-cols-2 gap-x-4">${FACTS.map(([ic, l, v]) => `<div class="flex items-center justify-between py-2 border-b border-white/5 text-[11px]"><span class="text-gray-500 flex items-center gap-1.5">${I(ic, 12)}${l}</span><span class="font-bold text-white">${v}</span></div>`).join('')}</div>`;
const link = `<div class="${cardC} h-[38px] flex items-center gap-2 px-3 text-[10.5px] text-gray-500 font-mono">${I('Link', 12)}<span class="flex-1 truncate">bsky.app/profile/avianwi13.bsky.social/feed/aaaeu3w7ci7aw</span>${I('Copy', 12)}</div>`;
const sentence = `<div class="${cardC} p-3 flex gap-3"><span class="w-8 h-8 rounded-lg bg-white/10 text-white flex items-center justify-center shrink-0">${I('Sparkles', 15)}</span><p class="text-[12.5px] text-gray-200 leading-snug"><b class="text-white">Photos from 7 nature feeds and the #📷🪺 tag</b>, newest first. About one new post a minute.</p></div>`;

// ---- options ------------------------------------------------------------------------------
// G1 · F1 + folds: today's title-line folds ("How it works", "What it shows", "Details").
const g1 = (open) => phone(`<div class="p-5 pt-4 space-y-3.5">${head}${desc}${chips}
  ${fold('How it works', '5 steps · public', open, steps())}
  ${fold('What it shows', 'latest 30 posts', open, `${measured()}<div class="${cardC} mt-1.5">${people.replace('border-t border-white/5', '')}</div>`)}
  ${fold('Details', 'SkyFeed · 2024', false)}${actions}<div class="h-2"></div></div>`);

// G2 · F1 + F3's diagram: folding cards; "How it works" opens as the sources → keeps → order diagram.
const g2 = phone(`<div class="p-5 pt-4 space-y-3">${head}${desc}${chips}
  ${foldRow('Workflow', 'How it works', '7 sources', true, flow)}
  ${foldRow('ChartColumn', 'What it shows', '30 posts', false)}
  ${foldRow('Info', 'Details', 'SkyFeed', false)}${actions}<div class="h-2"></div></div>`);

// G3 · One sentence: what the feed does in one line, always visible; "Show details" opens everything.
const g3 = (open) => phone(`<div class="p-5 pt-4 space-y-3">${head}${desc}${sentence}
  ${open ? `${fold('How it works', 'public rules', true, steps())}${fold('What it shows', 'latest 30 posts', true, measured())}${fold('Details', '', true, facts())}` : `${chips}<button class="w-full h-9 rounded-xl ${cardC} text-[12px] font-bold text-gray-300 flex items-center justify-center gap-1.5">Show details${I('ChevronDown', 14)}</button>`}
  ${actions}<div class="h-2"></div></div>`);

// G4 · Spec sheet: every fact in a small table up front; the algorithm folds under it.
const g4 = phone(`<div class="p-5 pt-4 space-y-3">${head}${desc}${facts()}
  ${foldRow('Workflow', 'How it works', '5 steps', false)}
  ${foldRow('ChartColumn', 'What it shows', '30 posts', false)}${link}${actions}<div class="h-2"></div></div>`);

const OPTIONS = [
  [g1(false), 'G1 · Ficha plegable (cerrada)', 'Como F1, con secciones que se pliegan como hoy: el título y un resumen a la derecha ("5 steps · public"). Arriba: creador con su foto, el ❤️ del feed (se le puede dar like, es de Bluesky) y los datos en chips.'],
  [g1(true), 'G1 · abierta', '"How it works" son los pasos en palabras; "What it shows", los números de sus últimos 30 posts y quién publica más.'],
  [g2, 'G2 · Ficha + diagrama', 'Las secciones son tarjetas que se abren. "How it works" se abre como el diagrama de F3: fuentes → qué deja pasar → orden.'],
  [g3(false), 'G3 · Una frase (cerrada)', 'Arriba, una frase que dice qué hace el feed, siempre visible. "Show details" abre todo lo demás.'],
  [g3(true), 'G3 · abierta', 'Pasos, números y una tabla con cada dato que da Bluesky: con qué está hecho, estado, fecha, tipo, si acepta "show more/less", etiquetas.'],
  [g4, 'G4 · Tabla de datos', 'Todos los datos primero, en una tabla chica; el algoritmo y los números plegados debajo. El link para copiar es bsky.app (el que sirve para compartir).'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-2.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Feed · detalles, ronda 2</h1>
<p class="text-gray-400 text-[15px] mb-7">Entre F1 y F3: toda la información que da Bluesky, sin vista previa de contenido, y el detalle del algoritmo plegable como hoy. Datos reales de "Nature Photography 📷".</p>
<div class="grid grid-cols-3 gap-x-8 gap-y-10 w-[1240px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1330, height: 900 }, deviceScaleFactor: 1.25 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1200);
  await p.screenshot({ path: path.join(OUT, 'options-2.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
