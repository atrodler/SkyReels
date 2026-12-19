// Feeds tab round 1 (owner 2026-12-07): keep today's look, make it more useful.
// Run: node docs/history/design/feeds/round1.cjs → options-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const I = (name, size = 16, cls = '', sw = 2) => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: sw }));
const PAL = [['#0f766e', '#5eead4'], ['#1e3a8a', '#60a5fa'], ['#7c2d12', '#fb923c'], ['#4c1d95', '#c084fc'], ['#14532d', '#86efac'],
  ['#831843', '#f9a8d4'], ['#0c4a6e', '#38bdf8'], ['#713f12', '#fde047'], ['#3f3f46', '#e4e4e7'], ['#7f1d1d', '#fca5a5'], ['#164e63', '#67e8f9'], ['#365314', '#bef264']];
const ph = (i, cls = '') => { const [a, b] = PAL[i % 12]; return `<div class="${cls} overflow-hidden relative" style="background:linear-gradient(${150 + i * 25}deg,${a},${b})"><div class="absolute rounded-full" style="left:${30 + (i * 31) % 40}%;top:${30 + (i * 17) % 40}%;width:60%;aspect-ratio:1;transform:translate(-50%,-50%);background:${b};opacity:.5"></div></div>`; };
const FEEDS = [
  ['Discover Art!', 'Art from all over Bluesky', 'artfeed.bsky.social', '12.4k', 3],
  ['Nature Photography', 'Landscapes, wildlife and more', 'nature.photos', '8.1k', 4],
  ['Science', 'Papers, labs and discoveries', 'scisky.social', '21k', 1],
  ['Birds!', 'All birds, all the time', 'birdwatch.bsky.social', '5.6k', 2],
  ['Film Photography', 'Analog, grain and light', 'filmshooters.net', '3.2k', 7],
  ['What\'s Cooking', 'Home cooking and recipes', 'cooks.bsky.social', '9.9k', 9],
  ['Gaming', 'Screenshots and clips', 'gamers.social', '14k', 5],
  ['Space 🔭', 'Telescopes and the night sky', 'astro.bsky.social', '4.4k', 6],
];
const SAVED = [0, 2, 3];

const header = `<div class="absolute top-0 inset-x-0 h-[52px] flex items-start justify-between px-3 pt-[6px] z-20 bg-[#0a0a0a]/90 border-b border-white/5">
  <div class="w-10 h-10 rounded-full bg-black/40 border border-white/10 flex items-center justify-center text-white">${I('Menu', 18)}</div>
  <div class="h-10 rounded-full bg-black/40 border border-white/10 flex items-center gap-2 px-1 text-white">
    <div class="w-9 flex justify-center text-gray-300">${I('Compass', 16)}</div><div class="h-8 px-3 rounded-full bg-white text-black text-[13px] font-bold flex items-center gap-1.5">${I('Grid3x3', 15)}Feeds</div>${I('TrendingUp', 16, 'text-gray-300')}<span class="w-px h-5 bg-white/15"></span>${I('Search', 16, 'text-gray-300 mr-2')}</div>
  <div class="w-10 h-10 rounded-full bg-black/40 border border-white/10 flex items-center justify-center text-white">${I('Bell', 17)}</div></div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[56px] bg-black flex items-center justify-around text-gray-400 z-20">${I('House', 20)}<div class="w-12 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white">${I('Compass', 22)}</div><div class="w-11 h-8 rounded-lg bg-white text-black flex items-center justify-center">${I('Plus', 20, '', 3)}</div>${I('MessageCircle', 20)}${I('User', 20)}</div>`;
const phone = (inner, over = '') => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 bg-black">${header}
  <div class="absolute inset-x-0 top-[52px] bottom-[56px] overflow-hidden px-3 py-2">${inner}</div>${over}${dock}</div>`;
const section = (title, count, color) => `<div class="flex items-center justify-between py-2.5 border-b border-white/5 mb-2"><div class="flex items-center gap-2.5"><span class="w-1 h-4 rounded-full ${color}"></span><span class="text-[12px] font-black tracking-[0.2em] text-white">${title}</span><span class="px-1.5 rounded bg-white/10 text-[10px] font-bold text-gray-300">${count}</span></div><div class="w-7 h-7 rounded-lg bg-white/5 flex items-center justify-center text-gray-400">${I('ChevronUp', 14)}</div></div>`;
const avatar = (i, s = 36) => `<div class="rounded-xl overflow-hidden shrink-0 border border-white/10" style="width:${s}px;height:${s}px">${ph(FEEDS[i][4], 'w-full h-full')}</div>`;
const card = (i, { saved = SAVED.includes(i), onHome = false, chevron = false, strip = false } = {}) => { const [n, d, h, subs] = FEEDS[i];
  return `<div class="relative rounded-xl border ${onHome ? 'bg-blue-500/10 border-blue-500/30' : saved ? 'bg-white/5 border-white/10' : 'bg-black/20 border-white/5'} p-2.5 mb-1.5">
  <div class="flex items-center gap-3">${avatar(i)}<div class="flex-1 min-w-0"><div class="flex items-center gap-1.5"><span class="text-[13px] font-bold text-white truncate">${n}</span>${onHome ? `<span class="px-1.5 h-[15px] rounded bg-blue-500 text-[8.5px] font-black text-white flex items-center gap-0.5">${I('Play', 7, '', 3)}ON HOME</span>` : ''}</div>
  <div class="text-[10px] text-gray-400 truncate">${d}</div><div class="text-[9px] uppercase tracking-wide mt-0.5"><span class="text-blue-400">@${h}</span><span class="text-gray-600"> · ${subs} likes</span></div></div>
  ${chevron ? `<div class="w-9 h-9 rounded-lg bg-white/5 flex items-center justify-center text-gray-300">${I('Play', 15, '', 2.5)}</div>` : `<div class="text-gray-600 px-1">${I('Info', 18)}</div>`}
  <div class="w-9 h-9 rounded-lg flex items-center justify-center border ${saved ? 'bg-blue-600 border-blue-500 text-white' : 'bg-white/5 border-white/5 text-gray-400'}">${I(saved ? 'BookmarkCheck' : 'Bookmark', 16)}</div></div>
  ${strip ? `<div class="grid grid-cols-4 gap-1 mt-2">${[0, 1, 2, 3].map(k => ph(FEEDS[i][4] + k * 3, 'h-[58px] rounded-lg')).join('')}</div>` : ''}</div>`; };

// F1 · Today's look + "Your feeds" strip on top (tap = on Home) + "On Home" marked.
const yourFeeds = (active = 2) => `<div class="mb-2"><div class="text-[10px] font-black tracking-[0.2em] text-gray-500 mb-1.5 px-0.5">YOUR FEEDS</div><div class="flex gap-2 overflow-hidden">
  ${[['Following', 'Users'], ...SAVED.map(i => [FEEDS[i][0], null, i])].map(([n, ic, i], k) => `<div class="shrink-0 w-[72px] flex flex-col items-center gap-1"><div class="w-[56px] h-[56px] rounded-2xl overflow-hidden border-2 ${k === active ? 'border-blue-500' : 'border-white/10'} flex items-center justify-center bg-white/5 text-white">${i !== undefined ? ph(FEEDS[i][4], 'w-full h-full') : I(ic, 22)}</div><div class="text-[10px] font-bold ${k === active ? 'text-blue-400' : 'text-gray-300'} truncate w-full text-center">${n}</div></div>`).join('')}
  <div class="shrink-0 w-[72px] flex flex-col items-center gap-1"><div class="w-[56px] h-[56px] rounded-2xl border border-dashed border-white/20 flex items-center justify-center text-gray-400">${I('Settings2', 20)}</div><div class="text-[10px] font-bold text-gray-500">Manage</div></div></div></div>`;
const f1 = phone(`${yourFeeds()}${section('FEATURED', 4, 'bg-cyan-400')}${card(0)}${card(2, { onHome: true })}${card(1)}${card(3)}${section('POPULAR', 46, 'bg-fuchsia-500')}${card(4)}${card(5)}`);

// F2 · F1 + search and topic chips (the same topics as Explore) to filter feeds.
const chips = `<div class="flex gap-1.5 mb-2 overflow-hidden">${[['All', 'Sparkles', 1], ['Art', 'Palette'], ['Nature', 'Leaf'], ['Science', 'FlaskConical'], ['Gaming', 'Gamepad2'], ['Food', 'UtensilsCrossed']].map(([n, ic, on]) => `<div class="h-[30px] shrink-0 px-3 rounded-full flex items-center gap-1.5 text-[11.5px] font-bold ${on ? 'bg-white text-black' : 'bg-white/5 border border-white/10 text-gray-300'}">${I(ic, 12)}${n}</div>`).join('')}</div>`;
const search = `<div class="h-[38px] rounded-xl bg-white/5 border border-white/5 flex items-center gap-2 px-3 text-[12px] text-gray-500 mb-2">${I('Search', 14)}Search feeds</div>`;
const f2 = phone(`${search}${chips}${section('FEATURED', 4, 'bg-cyan-400')}${card(0)}${card(1)}${card(2, { onHome: true })}${section('POPULAR', 46, 'bg-fuchsia-500')}${card(6)}${card(7)}${card(4)}`);

// F3 · Each card shows its latest photos: see what's inside before opening it.
const f3 = phone(`${section('FEATURED', 4, 'bg-cyan-400')}${card(1, { strip: true })}${card(0, { strip: true })}${card(7, { strip: true })}${card(5, { strip: true })}`);

// F4 · Tapping a card opens a glass preview: photos, who made it, Open on Home / Save / Pin.
const sheet = `<div class="absolute inset-0 z-30 bg-black/40 backdrop-blur-sm"></div><div class="absolute inset-x-0 bottom-0 z-40 rounded-t-[35px] bg-[#0a0a0a]/75 backdrop-blur-3xl border-t border-white/10 px-3 pb-5"><div class="w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-3"></div>
  <div class="flex items-center gap-3 mb-2.5">${avatar(1, 48)}<div class="flex-1 min-w-0"><div class="text-[15px] font-black text-white">Nature Photography</div><div class="text-[11px] text-gray-400">by <span class="text-blue-400">@nature.photos</span> · 8.1k likes</div></div></div>
  <div class="text-[12px] text-gray-300 mb-2.5 leading-snug">Landscapes, wildlife and more. Only photos and videos, no reposts.</div>
  <div class="grid grid-cols-3 gap-1 mb-3 rounded-xl overflow-hidden">${[4, 7, 10, 1, 13, 16].map(k => ph(k, 'h-[96px]')).join('')}</div>
  <div class="h-[46px] rounded-xl bg-white text-black flex items-center justify-center gap-2 text-[14px] font-black mb-2">${I('Play', 16, '', 2.5)}Open on Home</div>
  <div class="grid grid-cols-2 gap-2"><div class="h-[42px] rounded-xl bg-white/5 border border-white/5 flex items-center justify-center gap-2 text-[12.5px] font-bold text-white">${I('Bookmark', 15)}Save</div><div class="h-[42px] rounded-xl bg-white/5 border border-white/5 flex items-center justify-center gap-2 text-[12.5px] font-bold text-white">${I('Pin', 15)}Pin to Home</div></div></div>`;
const f4 = phone(`${section('FEATURED', 4, 'bg-cyan-400')}${card(0)}${card(1)}${card(2)}${card(3)}`, sheet);

// F5 · Visual: 2-column tiles with a cover made of the feed's photos (Explore's style).
const tileF = (i) => { const [n, , h, subs] = FEEDS[i]; return `<div class="relative rounded-xl overflow-hidden h-[176px] border border-white/5">
  <div class="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-[2px]">${[0, 1, 2, 3].map(k => ph(FEEDS[i][4] + k * 2, 'w-full h-full')).join('')}</div>
  <div class="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/90 to-transparent"></div>
  <div class="absolute right-1.5 top-1.5 w-8 h-8 rounded-lg flex items-center justify-center ${SAVED.includes(i) ? 'bg-blue-600 text-white' : 'bg-black/50 backdrop-blur text-white'}">${I(SAVED.includes(i) ? 'BookmarkCheck' : 'Bookmark', 14)}</div>
  <div class="absolute left-2 right-2 bottom-2"><div class="text-[13px] font-black text-white leading-tight">${n}</div><div class="text-[9.5px] text-gray-300 truncate">@${h} · ${subs}</div></div></div>`; };
const f5 = phone(`${section('FEATURED', 4, 'bg-cyan-400')}<div class="grid grid-cols-2 gap-1.5">${[0, 1, 2, 3].map(tileF).join('')}</div><div class="mt-1">${section('POPULAR', 46, 'bg-fuchsia-500')}</div><div class="grid grid-cols-2 gap-1.5">${[6, 7].map(tileF).join('')}</div>`);

// F6 · F1 + a play button on each card (tap = Open on Home; ⓘ moves into the card's long press).
const f6 = phone(`${yourFeeds(0)}${section('FEATURED', 4, 'bg-cyan-400')}${[0, 1, 2, 3].map(i => card(i, { chevron: true })).join('')}${section('POPULAR', 46, 'bg-fuchsia-500')}${card(6, { chevron: true })}`);

const shot = `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0"><img src="data:image/png;base64,${fs.readFileSync(path.join(OUT, 'today.png')).toString('base64')}" class="w-full h-full"></div>`;
const OPTIONS = [
  [shot, 'Hoy (ya arreglado)', 'Tocar un feed ahora lo abre en Home (antes no hacía nada). Mismo diseño.'],
  [f1, 'F1 · "Your feeds" arriba', 'Igual que hoy, más una fila con tus feeds guardados (tocar = verlo en Home) y "Manage". El que se está viendo en Home se marca en azul ("ON HOME").'],
  [f2, 'F2 · Buscar + temas', 'Un buscador de feeds y los mismos temas de Explore como filtros (Art, Nature, Science...), para encontrar feeds por tema.'],
  [f3, 'F3 · Vista previa en la tarjeta', 'Cada tarjeta muestra sus últimas 4 fotos: ves qué tiene el feed antes de abrirlo.'],
  [f4, 'F4 · Vista previa al tocar', 'Tocar un feed abre una hoja de vidrio con sus fotos, quién lo hizo y botones: "Open on Home", "Save" y "Pin to Home".'],
  [f5, 'F5 · Mosaico (estilo Explore)', 'Tarjetas grandes en 2 columnas con una portada hecha de fotos del feed. Más visual, menos texto.'],
  [f6, 'F6 · F1 + botón ▶', 'Como F1, pero cada tarjeta tiene un botón ▶ "ver en Home" bien visible, para que quede claro qué pasa al tocar.'],
];
(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(OUT, 'options-1.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Feeds · ideas</h1>
<p class="text-gray-400 text-[15px] mb-7">Partiendo del diseño de hoy. En todas, tocar un feed lo pone en Home (y "atrás" vuelve a la lista).</p>
<div class="grid grid-cols-4 gap-x-8 gap-y-10 w-[1660px]">${OPTIONS.map(([p, t, d]) => `<div>${p}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1740, height: 900 }, deviceScaleFactor: 1.25 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(OUT, 'options-1.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
