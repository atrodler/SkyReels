// Share drawer: layout options in SkyReels' glass look (only things that can really work).
// Run: node docs/history/design/share/mockup.cjs → options.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const I = (name, size = 20, cls = '') => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: 2 }));

const PEOPLE = [
  ['Lucía', 'linear-gradient(135deg,#f97316,#db2777)'], ['Mateo', 'linear-gradient(135deg,#22d3ee,#2563eb)'],
  ['Sofi', 'linear-gradient(135deg,#a78bfa,#7c3aed)'], ['Tomás', 'linear-gradient(135deg,#34d399,#059669)'],
  ['Diego', 'linear-gradient(135deg,#f472b6,#8b5cf6)'], ['Cine Club', 'linear-gradient(135deg,#facc15,#ea580c)'],
  ['Ana', 'linear-gradient(135deg,#fb7185,#e11d48)'], ['Pablo', 'linear-gradient(135deg,#60a5fa,#4f46e5)'],
];
// Brand circles (the real app would use each brand's logo).
const APPS = [
  ['WhatsApp', '#25D366', I('MessageCircle', 22)], ['Telegram', '#2AABEE', I('Send', 20)],
  ['X', '#000', '<span class="text-[19px] font-black">𝕏</span>'], ['Facebook', '#1877F2', '<span class="text-[22px] font-black">f</span>'],
  ['Reddit', '#FF4500', I('Bot', 21)], ['Email', '#4b5563', I('Mail', 20)], ['SMS', '#16a34a', I('MessageSquare', 20)],
  ['More', 'rgba(255,255,255,0.1)', I('Ellipsis', 22)],
];

const behind = `<div class="absolute inset-0" style="background:linear-gradient(170deg,#1e3a8a 0%,#7c3aed 35%,#f97316 70%,#111 100%)"></div>
  <div class="absolute left-4 bottom-[110px] text-white"><div class="font-black text-[15px]">Alice Mock</div><div class="text-[13px] opacity-80">Atardecer en la costa 🌅</div></div>`;
const phone = (inner) => `<div class="relative w-[390px] h-[800px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 bg-black">${behind}
  <div class="absolute inset-0 bg-black/60 backdrop-blur-sm"></div>${inner}</div>`;
const sheet = (inner, h) => `<div class="absolute left-0 right-0 bottom-0 rounded-t-[28px] bg-[#0a0a0a]/75 backdrop-blur-3xl border-t border-white/10 flex flex-col" style="height:${h}px">
  <div class="mx-auto mt-2 w-10 h-1.5 rounded-full bg-white/20 shrink-0"></div>${inner}</div>`;
const header = (text = 'Share post') => `<div class="h-[48px] px-4 flex items-center shrink-0"><h2 class="text-[18px] font-black text-white flex-1">${text}</h2><div class="w-[30px] h-[30px] rounded-full bg-white/10 flex items-center justify-center text-gray-300">${I('X', 16)}</div></div>`;
const preview = (compact = false) => `<div class="mx-4 ${compact ? 'mb-3' : 'mb-4'} p-2.5 rounded-[16px] bg-white/5 border border-white/10 flex items-center gap-3 shrink-0">
  <div class="w-[46px] h-[46px] rounded-[10px] shrink-0" style="background:linear-gradient(170deg,#7c3aed,#f97316)"></div>
  <div class="min-w-0 flex-1"><div class="text-[13px] font-bold text-white">Alice Mock <span class="text-gray-500 font-medium">@alice.mock.test</span></div><div class="text-[12px] text-gray-400 truncate">Atardecer en la costa 🌅</div></div></div>`;
const avatar = (name, bg, size = 56, selected = false, lock = false) => `<div class="flex flex-col items-center gap-1.5 shrink-0" style="width:${size + 8}px">
  <div class="relative rounded-full flex items-center justify-center text-white font-black ${selected ? 'ring-[2.5px] ring-blue-500 ring-offset-2 ring-offset-[#0d0d0d]' : ''}" style="width:${size}px;height:${size}px;background:${bg};font-size:${size * 0.36}px">${name[0]}
  ${selected ? `<div class="absolute -bottom-0.5 -right-0.5 w-[20px] h-[20px] rounded-full bg-blue-500 border-2 border-[#0d0d0d] flex items-center justify-center">${I('Check', 11)}</div>` : ''}
  ${lock ? `<div class="absolute inset-0 rounded-full bg-black/55 flex items-center justify-center">${I('Lock', 16)}</div>` : ''}</div>
  <div class="text-[11px] ${selected ? 'text-white font-bold' : 'text-gray-400'} truncate w-full text-center">${name}</div></div>`;
const appCircle = ([name, bg, icon], size = 50) => `<div class="flex flex-col items-center gap-1.5 shrink-0" style="width:${size + 12}px">
  <div class="rounded-full flex items-center justify-center text-white border border-white/10" style="width:${size}px;height:${size}px;background:${bg}">${icon}</div>
  <div class="text-[11px] text-gray-400 truncate w-full text-center">${name}</div></div>`;
const label = (t) => `<div class="px-4 pb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500">${t}</div>`;
const rail = (items) => `<div class="flex gap-2 px-4 overflow-hidden">${items}</div>`;
const search = `<div class="mx-4 mb-3 h-[40px] rounded-[14px] bg-white/5 border border-white/10 flex items-center gap-2 px-3 text-gray-500 text-[13px] shrink-0">${I('Search', 16)}Search people</div>`;
const sendBar = (n) => `<div class="mt-auto px-4 pt-3 pb-5 border-t border-white/10 flex items-center gap-2 shrink-0">
  <div class="flex-1 h-[42px] rounded-full bg-white/5 border border-white/10 flex items-center px-4 text-[13px] text-gray-500">Add a message…</div>
  <div class="h-[42px] px-5 rounded-full bg-blue-500 text-white font-bold text-[14px] flex items-center gap-2 shadow-[0_0_16px_rgba(59,130,246,0.5)]">${I('Send', 15)}Send${n > 1 ? ` (${n})` : ''}</div></div>`;
const tile = (icon, name, accent = false) => `<div class="flex-1 h-[70px] rounded-[16px] ${accent ? 'bg-blue-500/15 border-blue-500/30 text-blue-300' : 'bg-white/5 border-white/10 text-white'} border flex flex-col items-center justify-center gap-1.5">
  ${I(icon, 20)}<div class="text-[11px] font-bold">${name}</div></div>`;
const row = (icon, name, caption, right = I('ChevronRight', 16, 'text-gray-600')) => `<div class="flex items-center gap-3 px-3.5 py-3 border-b border-white/[0.06] last:border-b-0">
  <div class="w-[32px] h-[32px] rounded-full bg-white/[0.07] flex items-center justify-center text-gray-200 shrink-0">${I(icon, 16)}</div>
  <div class="flex-1 min-w-0"><div class="text-[14px] font-bold text-white">${name}</div>${caption ? `<div class="text-[12px] text-gray-500">${caption}</div>` : ''}</div>${right}</div>`;
const card = (rows, cls = '') => `<div class="mx-4 rounded-[18px] bg-white/5 border border-white/10 overflow-hidden ${cls}">${rows}</div>`;
const qr = (size) => {
  // A fake but QR-looking pattern (the real one would encode the post's link).
  let cells = ''; const n = 21; let seed = 7;
  const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const finder = (a, b) => x >= a && x < a + 7 && y >= b && y < b + 7;
    let on;
    if (finder(0, 0) || finder(14, 0) || finder(0, 14)) {
      const fx = x % 14 === x ? x : x - 14; const fy = y % 14 === y ? y : y - 14;
      const lx = x < 7 ? x : x - 14, ly = y < 7 ? y : y - 14;
      on = lx === 0 || lx === 6 || ly === 0 || ly === 6 || (lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4);
    } else on = rnd() > 0.52;
    if (on) cells += `<rect x="${x}" y="${y}" width="1" height="1"/>`;
  }
  return `<svg viewBox="0 0 ${n} ${n}" width="${size}" height="${size}" shape-rendering="crispEdges" fill="#000">${cells}</svg>`;
};
const link = `bsky.app/profile/alice.mock.test/post/3l…`;

// D1 · Clásico: personas (fila) → apps (fila) → acciones (fila). Con 2 elegidos aparece la barra de envío.
const d1 = sheet(`${header()}${preview()}${label('Send in a message')}
  ${rail(avatar('New', 'rgba(255,255,255,0.08)', 56).replace('>N<', `>${I('Search', 20)}<`) + PEOPLE.slice(0, 5).map(([n, b], i) => avatar(n, b, 56, i === 0 || i === 2)).join(''))}
  <div class="h-4"></div>${label('Share to')}${rail(APPS.slice(0, 6).map((a) => appCircle(a)).join(''))}
  <div class="h-4"></div>${label('More')}<div class="flex gap-2 px-4">${tile('Link', 'Copy link')}${tile('Repeat2', 'Repost')}${tile('Quote', 'Quote')}${tile('QrCode', 'QR')}${tile('Download', 'Save')}</div>
  ${sendBar(2)}`, 690);

// D2 · Lista: como Ajustes. Todo en filas agrupadas; "Send in a message" abre la lista de personas.
const d2 = sheet(`${header()}${preview()}
  ${card(row('Send', 'Send in a message', 'To one or more people on Bluesky'))}
  <div class="h-3"></div>
  ${card(row('Link', 'Copy link', link, `<div class="text-[12px] font-bold text-blue-400">Copy</div>`) + row('Share2', 'Share to other apps', 'WhatsApp, Telegram, Instagram…') + row('QrCode', 'Show QR code', 'For someone next to you'))}
  <div class="h-3"></div>
  ${card(row('Repeat2', 'Repost', 'To your followers') + row('Quote', 'Quote post', 'With your own words') + row('Download', 'Save photo', 'To your gallery'))}`, 640);

// D3 · Personas primero: grilla de personas con búsqueda; apps y acciones chiquitas abajo.
const d3 = sheet(`${header()}${search}
  <div class="grid grid-cols-4 gap-y-4 px-4">${PEOPLE.map(([n, b], i) => `<div class="flex justify-center">${avatar(n, b, 58, i === 1, i === 5)}</div>`).join('')}</div>
  <div class="h-5"></div>
  <div class="flex gap-1 px-3 overflow-hidden">${[['Link', 'Copy link'], ['Repeat2', 'Repost'], ['Quote', 'Quote'], ['QrCode', 'QR'], ['Download', 'Save'], ['Share2', 'More']].map(([i, n]) => `<div class="flex flex-col items-center gap-1.5 w-[60px] shrink-0"><div class="w-[44px] h-[44px] rounded-full bg-white/[0.07] border border-white/10 flex items-center justify-center text-white">${I(i, 18)}</div><div class="text-[10.5px] text-gray-400">${n}</div></div>`).join('')}</div>
  ${sendBar(1)}`, 600);

// D4 · Tarjeta con QR: el link y su QR adelante (para mostrar o copiar), debajo apps y personas.
const d4 = sheet(`${header()}
  <div class="mx-4 rounded-[22px] bg-white/5 border border-white/10 p-4 flex gap-4 items-center shrink-0">
    <div class="bg-white p-2 rounded-[14px] shrink-0">${qr(104)}</div>
    <div class="min-w-0 flex-1"><div class="text-[13px] font-bold text-white">Alice Mock</div><div class="text-[12px] text-gray-400 truncate mb-3">Atardecer en la costa 🌅</div>
    <div class="h-[36px] rounded-full bg-white text-black text-[13px] font-bold flex items-center justify-center gap-1.5">${I('Link', 15)}Copy link</div></div></div>
  <div class="h-4"></div>${label('Share to')}${rail(APPS.slice(0, 6).map((a) => appCircle(a)).join(''))}
  <div class="h-4"></div>${label('Send in a message')}${rail(PEOPLE.slice(0, 6).map(([n, b]) => avatar(n, b, 52)).join(''))}
  <div class="h-4"></div><div class="flex gap-2 px-4">${tile('Repeat2', 'Repost')}${tile('Quote', 'Quote')}${tile('Download', 'Save photo')}</div>`, 660);

// D5 · Pestañas: tres secciones con la píldora de la app (People / Apps / Link). Cada una ocupa todo el drawer.
const pill = `<div class="mx-auto mb-4 h-[40px] rounded-full bg-white/5 border border-white/10 p-1 flex gap-1 shrink-0">
  <div class="h-full px-4 rounded-full bg-white text-black text-[13px] font-black flex items-center gap-1.5">${I('Users', 15)}People</div>
  <div class="h-full w-[40px] rounded-full text-white/70 flex items-center justify-center">${I('LayoutGrid', 16)}</div>
  <div class="h-full w-[40px] rounded-full text-white/70 flex items-center justify-center">${I('Link', 16)}</div></div>`;
const d5 = sheet(`${header()}${pill}${search}
  ${card(PEOPLE.slice(0, 6).map(([n, b], i) => `<div class="flex items-center gap-3 px-3.5 py-2.5 border-b border-white/[0.06] last:border-b-0">
    <div class="w-[38px] h-[38px] rounded-full shrink-0 flex items-center justify-center text-white font-black" style="background:${b}">${n[0]}</div>
    <div class="flex-1"><div class="text-[14px] font-bold text-white">${n}</div><div class="text-[12px] text-gray-500">@${n.toLowerCase().replace(' ', '')}.bsky.social</div></div>
    ${i === 5 ? I('Lock', 16, 'text-gray-500') : `<div class="w-[22px] h-[22px] rounded-full ${i < 2 ? 'bg-blue-500 flex items-center justify-center text-white' : 'border-2 border-white/25'}">${i < 2 ? I('Check', 13) : ''}</div>`}</div>`).join(''))}
  ${sendBar(2)}`, 700);

// D6 · Como el menú del post: 4 tiles arriba (igual que Save/Translate/Copy/Hide), personas y apps en grilla.
const d6 = sheet(`${header()}${preview(true)}
  <div class="flex gap-2 px-4 mb-4">${tile('Link', 'Copy link', true)}${tile('Repeat2', 'Repost')}${tile('Quote', 'Quote')}${tile('QrCode', 'QR code')}</div>
  ${label('Send in a message')}${rail(PEOPLE.slice(0, 5).map(([n, b], i) => avatar(n, b, 54, i === 3)).join('') + avatar('More', 'rgba(255,255,255,0.08)', 54).replace('>M<', `>${I('Search', 20)}<`))}
  <div class="h-4"></div>${label('Share to')}
  <div class="grid grid-cols-4 gap-y-3 px-3">${APPS.map((a) => `<div class="flex justify-center">${appCircle(a, 48)}</div>`).join('')}</div>
  <div class="h-3"></div>${card(row('Download', 'Save photo', 'To your gallery'))}`, 720);

const OPTIONS = [
  [d1, 'D1 · Clásico', 'Una fila de personas, una de apps y una de acciones. Tocás personas (se marcan en azul) y abajo aparece "Send" con un mensaje opcional. Lo más parecido a TikTok/Instagram.'],
  [d2, 'D2 · Lista', 'Filas agrupadas como en Ajustes, sin iconos de colores. "Send in a message" y "Share to other apps" abren su propia lista. Lo más sobrio y ordenado.'],
  [d3, 'D3 · Personas primero', 'Grilla grande de tus chats y gente que seguís, con buscador. Las acciones van chicas abajo. Pensado para mandarle cosas a amigos. 🔒 = no acepta mensajes tuyos.'],
  [d4, 'D4 · Tarjeta con QR', 'El link con su código QR al frente, para copiarlo o que alguien lo escanee. Debajo, apps, personas y acciones.'],
  [d5, 'D5 · Pestañas', 'Tres secciones con la píldora de la app: People (lista con casillas), Apps y Link (copiar + QR). Cada sección tiene todo el espacio.'],
  [d6, 'D6 · Como el menú del post', 'Arriba los 4 cuadrados como en el menú de los tres puntos (Copy link, Repost, Quote, QR), luego personas y todas las apps en grilla.'],
];
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10">
<h1 class="text-[34px] font-black mb-1">Compartir post · diseños</h1>
<p class="text-gray-400 text-[15px] mb-7 max-w-[1500px]">Todas las opciones funcionan de verdad: mandar el post por mensaje de Bluesky (a una o varias personas, con texto opcional), copiar el link real del post, compartir a otras apps (WhatsApp, Telegram, X, Facebook, Reddit, email, SMS o "More" = el menú del teléfono), Repost, Quote, código QR y guardar la foto. Los logos de las apps serían los reales.</p>
<div class="grid grid-cols-3 gap-x-8 gap-y-10 w-[1290px]">${OPTIONS.map(([p, t, d]) => `<div>${phone(p)}<h2 class="text-[18px] font-bold mt-3 mb-1">${t}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${d}</p></div>`).join('')}</div>
</body></html>`;
(async () => {
  const file = path.join(OUT, 'mockup.html');
  fs.writeFileSync(file, html);
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1370, height: 900 }, deviceScaleFactor: 1.5 });
  await page.goto('file://' + file, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, 'options.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
