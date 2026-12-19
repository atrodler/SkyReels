// Feed details drawer, round 1 (owner 2026-12-07): redesign + a real "Algorithm & Logic".
// Real data: "Nature Photography 📷" (SkyFeed), its record's skyfeedBuilder rules and its latest 30 posts.
// Run: node docs/history/design/feed-info/round1.cjs → options-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const I = (name, size = 16, cls = '', sw = 2) => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: sw }));
const THUMBS = ["https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:pg6ynn2ky3jv7wvwrlpg344d/bafkreihte7w42rphr4ctizaqobxqxwqidn7nup3lxtioayrxafug76alzu", "https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:6u3digmmabzsbofr5kvfx7ex/bafkreiczeuppf7pp44am23tpnlgyk3spkzzvouixotj3jrm36l3rwsacmu", "https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:lcc46zgyhccizspgvac6g5yv/bafkreia6krtg7dbhqndyihoj2t4mntyjjmdebv6mo5o2o2d6r5ndgnrahm", "https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:jpbx4com6erpkgszm4th7uoa/bafkreiezznprlz6m53zt5j4olx6lhlmsbfhcwyevslu5ixsqoowowmypbm", "https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:ikog4kcdm3ywcgln7slf4adf/bafkreihh7v54adhssfpzgszsxmns7fdzcbhhcuwhggxnldkg4eulrzddwu", "https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:uqaxb7ahk2a6xnpcbcm5cpat/bafkreie5ceymunfdvrkukt7wp4ws4qchozs3zh5kncr5hheleqyyqt5nd4", "https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:qjg7t7f6ijhdrgar6wt43u7t/bafkreig3eewjay6doy6ha3jog2gbmy3yf556rsjph2spzuxyuzbzm3w55e", "https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:xgk4wme6fbusm2uxsby3daza/bafkreia24kwcicgi3dxpu6bflsyd2om2yzzgfrzb7ge6o2onhlguity7mq", "https://cdn.bsky.app/img/feed_thumbnail/plain/did:plc:lcc46zgyhccizspgvac6g5yv/bafkreiawv37fivwkpgfxa4xm2dtmpe6znkp2n4j7kcmcmw6ekskejvcr3u"];
const AV = 'https://cdn.bsky.app/img/avatar/plain/did:plc:cngpbn4gngkf7oenuzysanng/bafkreic5jgfemahnopxuxzh5ewod4isll4htyqbgcppe2c7r6n7lie7qy4';
const NAME = 'Nature Photography 📷';
const DESC = 'Nature photography collected from the Birds, Mammals, Reptiles &amp; Amphibians, Fungi Friends, Marine Life, and Naturalists feeds.';
const glass = 'bg-[#0a0a0a]/70 backdrop-blur-3xl';
const cardC = 'rounded-xl bg-white/5 border border-white/5';

// Blurred Feeds tab behind the sheet.
const behind = `<div class="absolute inset-0 p-3 pt-[60px] space-y-2 blur-[3px] opacity-50">${[0,1,2,3,4,5,6,7].map(i => `<div class="h-[64px] rounded-xl bg-white/5 border border-white/10 flex items-center gap-3 px-3"><div class="w-9 h-9 rounded-xl bg-white/10"></div><div class="flex-1"><div class="h-3 w-32 rounded bg-white/20 mb-1.5"></div><div class="h-2 w-44 rounded bg-white/10"></div></div></div>`).join('')}</div><div class="absolute inset-0 bg-black/50"></div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[56px] bg-black flex items-center justify-around text-gray-500 z-0">${I('House', 20)}${I('Compass', 22)}${I('Plus', 20)}${I('MessageCircle', 20)}${I('User', 20)}</div>`;
const phone = (sheet) => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 bg-black">${behind}${dock}
  <div class="absolute inset-x-0 bottom-0 ${glass} rounded-t-[35px] border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] z-10"><div class="w-10 h-1 rounded-full bg-white/20 mx-auto mt-3"></div>${sheet}</div></div>`;
const head = (big = false) => `<div class="flex items-center gap-3"><img src="${AV}" class="${big ? 'w-14 h-14' : 'w-12 h-12'} rounded-2xl object-cover border border-white/10"><div class="min-w-0 flex-1"><div class="text-[19px] font-black text-white leading-tight truncate">${NAME}</div><div class="text-[11px] text-gray-400 mt-0.5">by <span class="text-blue-400 font-bold">@avianwi13.bsky.social</span></div></div></div>`;
const desc = `<p class="text-[13px] text-gray-300 leading-relaxed">${DESC}</p>`;
const chip = (icon, txt, cls = 'text-gray-300') => `<span class="h-[26px] px-2.5 rounded-full bg-white/5 border border-white/5 flex items-center gap-1.5 text-[11px] font-bold ${cls}">${I(icon, 12)}${txt}</span>`;
const stats = `<div class="flex flex-wrap gap-1.5">${chip('Heart', '573 likes')}${chip('CalendarDays', 'Since Jan 2024')}${chip('Wrench', 'Made with SkyFeed')}${chip('CircleCheck', 'Online', 'text-green-400')}</div>`;
const title = (t, right = '') => `<div class="flex items-center justify-between px-1 mb-1.5"><span class="text-[10px] font-bold text-gray-500 uppercase tracking-widest">${t}</span>${right}</div>`;
const actions = `<div class="flex gap-2"><button class="flex-1 h-11 rounded-xl bg-white text-black font-bold text-[13px] flex items-center justify-center gap-2">${I('Bookmark', 16)}Save</button><button class="flex-1 h-11 rounded-xl bg-white/10 text-white font-bold text-[13px] flex items-center justify-center gap-2">${I('Pin', 16)}Pin to Home</button><button class="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-white flex items-center justify-center">${I('Share2', 17)}</button><button class="w-11 h-11 rounded-xl bg-white/5 border border-white/5 text-gray-300 flex items-center justify-center">${I('Ellipsis', 17)}</button></div>`;

// Steps from the feed's public SkyFeed rules (record field skyfeedBuilder), in plain words.
const STEPS = [
  ['Download', 'Takes <b>Birds! 🦉</b>', 'only posts with 15+ likes'],
  ['Plus', 'Adds 5 feeds', 'Mammals, Reptiles/Amphibians, Fungi Friends, Marine Life, Naturalists'],
  ['Hash', 'Adds posts tagged <b>#📷🪺</b>', ''],
  ['Image', 'Keeps only posts with photos', ''],
  ['ArrowDownWideNarrow', 'Newest first', ''],
];
const steps = (compact = false) => `<div class="${cardC} px-3 py-1">${STEPS.map(([ic, t, s], k) => `<div class="flex gap-3 py-2 ${k < STEPS.length - 1 ? 'border-b border-white/5' : ''}"><div class="w-6 h-6 rounded-lg bg-white/10 text-gray-200 flex items-center justify-center shrink-0 mt-0.5">${I(ic, 13)}</div><div class="min-w-0"><div class="text-[12.5px] text-white font-medium [&_b]:font-bold">${t}</div>${s && !compact ? `<div class="text-[10.5px] text-gray-500 leading-snug">${s}</div>` : ''}</div></div>`).join('')}</div>`;
// Measured on the latest 30 posts (real numbers, 2026-12-07).
const MEAS = [['Image', 'Photos', '100%'], ['Video', 'Videos', '0%'], ['MessageCircle', 'Replies', '3%'], ['Languages', 'English', '90%'], ['Users', 'People', '19'], ['Zap', 'New posts', '~1/min']];
const measured = (cols = 3) => `<div class="grid grid-cols-${cols} gap-1.5">${MEAS.map(([ic, l, v]) => `<div class="${cardC} py-2 flex flex-col items-center"><span class="text-[15px] font-black text-white">${v}</span><span class="text-[9.5px] font-bold text-gray-500 flex items-center gap-1">${I(ic, 10)}${l}</span></div>`).join('')}</div>`;
const note = (t) => `<div class="text-[10px] text-gray-600 px-1 mt-1">${t}</div>`;

// F1 · Ficha: same order as today, cleaner; "How it works" = the real steps + what it shows.
const f1 = phone(`<div class="p-5 pt-4 space-y-3.5">${head()}${desc}${stats}
  <div>${title('How it works', `<span class="text-[10px] text-gray-500">from its public rules</span>`)}${steps()}</div>
  <div>${title('What it shows', `<span class="text-[10px] text-gray-500">latest 30 posts</span>`)}${measured()}</div>${actions}<div class="h-2"></div></div>`);

// F2 · Vitrina: the latest photos first (a peek of the feed), then the rest folded.
const mosaic = `<div class="grid grid-cols-3 gap-1 rounded-2xl overflow-hidden">${THUMBS.slice(0, 6).map(u => `<img src="${u}" class="w-full h-[92px] object-cover">`).join('')}</div>`;
const row = (ic, t, sub) => `<div class="flex items-center gap-3 px-3 h-[48px] border-b border-white/5 last:border-0"><span class="text-gray-400">${I(ic, 16)}</span><span class="flex-1 text-[13px] font-bold text-white">${t}</span><span class="text-[11px] text-gray-500">${sub}</span>${I('ChevronRight', 15, 'text-gray-600')}</div>`;
const f2 = phone(`<div class="p-4 pt-3 space-y-3">${mosaic}${head()}${desc}
  <div class="flex flex-wrap gap-1.5">${chip('Image', '100% photos')}${chip('Zap', '~1 new post/min')}${chip('Languages', 'English')}${chip('Heart', '573')}</div>
  <div class="${cardC} overflow-hidden">${row('Workflow', 'How it works', '5 steps')}${row('ChartColumn', 'What it shows', '30 posts')}${row('Info', 'Details', 'SkyFeed · 2024')}</div>${actions}<div class="h-2"></div></div>`);

// F3 · Pestañas: one compact header, then About · How it works · Preview. Shown on "How it works".
const seg = `<div class="h-9 rounded-full bg-black/40 border border-white/10 p-1 flex text-[12px] font-bold"><span class="flex-1 flex items-center justify-center text-gray-400">About</span><span class="flex-1 rounded-full bg-white text-black flex items-center justify-center">How it works</span><span class="flex-1 flex items-center justify-center text-gray-400">Preview</span></div>`;
const flow = `<div class="space-y-1.5">
  <div class="${cardC} p-2.5"><div class="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1.5">Sources · 7</div><div class="flex flex-wrap gap-1">${['Birds! 🦉', 'Mammals! 🦊', 'Reptiles 🐍', 'Fungi Friends', 'Marine Life 🦑', 'Naturalists 🌿', '#📷🪺'].map(n => `<span class="h-[24px] px-2 rounded-lg bg-white/10 text-[11px] font-bold text-white flex items-center">${n}</span>`).join('')}</div></div>
  <div class="flex justify-center text-gray-600">${I('ArrowDown', 14)}</div>
  <div class="${cardC} p-2.5"><div class="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-1.5">Filters · 2</div><div class="flex flex-wrap gap-1">${chip('Heart', 'Birds: 15+ likes')}${chip('Image', 'Photos only')}</div></div>
  <div class="flex justify-center text-gray-600">${I('ArrowDown', 14)}</div>
  <div class="${cardC} p-2.5 flex items-center justify-between"><div class="text-[10px] font-bold text-gray-500 uppercase tracking-widest">Order</div>${chip('ArrowDownWideNarrow', 'Newest first')}</div></div>`;
const f3 = phone(`<div class="p-4 pt-3 space-y-3">${head()}${seg}${flow}<div>${title('What it shows', `<span class="text-[10px] text-gray-500">latest 30 posts</span>`)}${measured()}</div>${actions}<div class="h-2"></div></div>`);

// F4 · A feed whose rules are NOT public (Graze, Bluesky's own, custom code): F1's look, the measured part only.
const bars = [['Photos', 42, '#60a5fa'], ['Videos', 11, '#c084fc'], ['Text only', 47, '#6b7280']];
const f4 = phone(`<div class="p-5 pt-4 space-y-3.5"><div class="flex items-center gap-3"><div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-orange-500 to-pink-600 flex items-center justify-center text-white">${I('Newspaper', 22)}</div><div><div class="text-[19px] font-black text-white">📰 News</div><div class="text-[11px] text-gray-400">by <span class="text-blue-400 font-bold">@news.example</span></div></div></div>
  <p class="text-[13px] text-gray-300 leading-relaxed">Headlines from news outlets and journalists on Bluesky.</p>
  <div class="flex flex-wrap gap-1.5">${chip('Heart', '41k likes')}${chip('CalendarDays', 'Since 2023')}${chip('Wrench', 'Made with Graze')}${chip('CircleCheck', 'Online', 'text-green-400')}</div>
  <div>${title('How it works')}<div class="${cardC} p-3 flex gap-3"><span class="text-gray-400 mt-0.5">${I('Lock', 15)}</span><div class="text-[12px] text-gray-300 leading-snug">Its rules aren't public. <span class="text-gray-500">Below is what it actually shows.</span><div class="flex flex-wrap gap-1.5 mt-2">${chip('ThumbsUp', 'Takes “show more / less”')}${chip('ArrowDownWideNarrow', 'Mostly newest first')}</div></div></div></div>
  <div>${title('What it shows', `<span class="text-[10px] text-gray-500">latest 30 posts</span>`)}<div class="${cardC} p-3 space-y-2">
    <div class="h-2.5 rounded-full overflow-hidden flex">${bars.map(([, v, c]) => `<span style="width:${v}%;background:${c}"></span>`).join('')}</div>
    <div class="flex justify-between text-[10.5px] font-bold">${bars.map(([l, v, c]) => `<span class="flex items-center gap-1 text-gray-300"><span class="w-2 h-2 rounded-full" style="background:${c}"></span>${l} ${v}%</span>`).join('')}</div>
    <div class="grid grid-cols-3 gap-1.5 pt-1">${[['MessageCircle', 'Replies', '0%'], ['Languages', 'English', '96%'], ['Zap', 'New posts', '~4/min']].map(([ic, l, v]) => `<div class="rounded-lg bg-black/20 py-1.5 flex flex-col items-center"><span class="text-[14px] font-black text-white">${v}</span><span class="text-[9.5px] font-bold text-gray-500 flex items-center gap-1">${I(ic, 10)}${l}</span></div>`).join('')}</div></div></div>${actions}<div class="h-2"></div></div>`);

const OPTIONS = [
  [null, 'Hoy', 'Seis filas en rojo "Not Available": Bluesky no da esos datos así. La URI técnica ocupa un renglón entero.'],
  [f1, 'F1 · Ficha', 'El mismo orden de hoy, más limpio. "How it works" son los pasos reales del feed, en palabras simples; "What it shows" son números medidos en sus últimos 30 posts.'],
  [f2, 'F2 · Vitrina', 'Arriba, las últimas fotos del feed: ves qué trae antes de leer nada. Los detalles quedan en filas que se abren.'],
  [f3, 'F3 · Pestañas', 'About · How it works · Preview. "How it works" como un diagrama: fuentes → filtros → orden.'],
  [f4, 'F1 con reglas privadas', 'Un feed de Graze o de Bluesky no publica sus reglas: se dice, y se muestra lo que realmente trae (medido).'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const today = 'data:image/png;base64,' + fs.readFileSync(path.join(OUT, 'today.png')).toString('base64');
  const file = path.join(OUT, 'options-1.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Feed · detalles, rediseño</h1>
<p class="text-gray-400 text-[15px] mb-7">Datos reales de "Nature Photography 📷" (hecho con SkyFeed): sus reglas públicas y sus últimos 30 posts.</p>
<div class="grid grid-cols-5 gap-x-8 gap-y-10 w-[2110px]">${OPTIONS.map(([p, t, d]) => `<div>${p ?? `<img src="${today}" class="w-[390px] h-[844px] rounded-[28px] border border-white/10">`}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 2200, height: 900 }, deviceScaleFactor: 1 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1000);
  await p.screenshot({ path: path.join(OUT, 'options-1.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
