// Messages: inbox pill in the header (like Home / Explore). Run: node docs/history/design/messages/mockup-header.cjs → header-options.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const I = (name, size = 20, cls = '', extra = {}) => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: 2, ...extra }));

const people = [
  { n: 'Lucía Fernández', i: 'LF', g: ['#f472b6', '#8b5cf6'], t: 'Yo voto por el segundo ✏️', at: '3m', unread: 2 },
  { n: 'Mateo Ruiz', i: 'MR', g: ['#38bdf8', '#2563eb'], t: 'Compartió un post', at: '30m', unread: 1, post: true },
  { n: 'Cine Club', i: 'CC', g: ['#fb923c', '#dc2626'], t: 'Compartió un post', at: '1h', post: true, muted: true },
  { n: 'Sofi R.', i: 'S', g: ['#34d399', '#0d9488'], t: 'jajaja ya no puede ser', at: '5h', me: true },
  { n: 'Tomás Ibarra', i: 'TI', g: ['#a78bfa', '#6366f1'], t: 'Te escribo cuando llegue', at: '2d' },
];
const avatar = (p, size) => `<div class="rounded-full shrink-0 flex items-center justify-center font-black text-white/90" style="width:${size}px;height:${size}px;background:linear-gradient(135deg,${p.g[0]},${p.g[1]});font-size:${Math.round(size * 0.36)}px">${p.i}</div>`;
const glassBtn = (icon) => `<div class="w-[40px] h-[40px] rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 flex items-center justify-center text-white shrink-0">${I(icon, 20)}</div>`;
const menu = `<div class="absolute top-[7px] left-[12px] z-50">${glassBtn('Menu')}</div>`;
const bell = `<div class="absolute top-[7px] right-[12px] z-50">${glassBtn('Bell')}<div class="absolute top-[9px] right-[10px] w-[7px] h-[7px] rounded-full bg-red-500"></div></div>`;
const compose = (right = 60) => `<div class="absolute top-[7px] z-50" style="right:${right}px">${glassBtn('SquarePen')}</div>`;
const dock = `<div class="absolute bottom-0 left-0 right-0 h-[56px] z-40 flex items-center justify-around px-4 bg-black">
  <span class="text-gray-400">${I('House', 22)}</span><span class="text-gray-400">${I('Compass', 22)}</span>
  <span class="w-[48px] h-[34px] rounded-[10px] bg-white text-black flex items-center justify-center">${I('Plus', 22, '', { strokeWidth: 3 })}</span>
  <span class="w-[52px] h-[52px] rounded-[16px] bg-white/10 text-white flex items-center justify-center">${I('MessageCircle', 26)}</span><span class="text-gray-400">${I('User', 22)}</span></div>`;
const glow = `<div class="absolute inset-0 pointer-events-none" style="background:radial-gradient(120% 50% at 50% -10%, rgba(59,130,246,0.16), transparent 60%)"></div>`;
// H3's search: the pill turns into the search field (like Explore).
const searchPill = `<div class="absolute top-[7px] left-[60px] right-[60px] z-40 h-[40px] px-2 flex items-center gap-2 bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full text-[13px] font-bold text-white">${I('Search', 16, 'text-gray-500 ml-1')}<span>luc</span><span class="w-[1.5px] h-4 bg-blue-400"></span><span class="flex-1"></span>${I('X', 16, 'text-gray-400 mr-1')}</div>`;
const phone = (inner) => `<div class="relative w-[390px] h-[760px] bg-black overflow-hidden rounded-[28px] border border-white/10 shrink-0">${glow}${inner}${menu}${bell}${dock}</div>`;

const TABS = [['all', 'Inbox', 'All', 0], ['unread', 'MailOpen', 'Unread', 2], ['requests', 'UserPlus', 'Requests', 2]];
const badge = (n, on) => n ? `<span class="min-w-[16px] h-[16px] px-1 rounded-full text-[10px] font-black flex items-center justify-center ${on ? 'bg-blue-500 text-white' : 'bg-blue-500 text-white shadow-[0_0_8px_rgba(59,130,246,0.8)]'}">${n}</span>` : '';
const dotBadge = (n) => n ? `<span class="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-[3px] rounded-full bg-blue-500 text-[9px] font-black text-white flex items-center justify-center border-2 border-black">${n}</span>` : '';
// Explore's pill: the active tab white with its name, the others icon only.
const tab = (t, active, countStyle) => {
  const [, icon, label, n] = t;
  return active
    ? `<div class="h-full rounded-full bg-white text-black shadow-lg px-3 flex items-center gap-1.5 whitespace-nowrap">${I(icon, 17)}<span class="text-[13px] font-black">${label}</span></div>`
    : `<div class="relative w-[32px] h-full flex items-center justify-center text-white/70">${I(icon, 18)}${countStyle === 'dot' ? dotBadge(n) : ''}</div>`;
};
const pill = (active, extra = '', countStyle = 'dot') => `<div class="h-[40px] p-1 gap-1 flex items-center bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full shadow-2xl">${TABS.map((t) => tab(t, t[0] === active, countStyle)).join('')}${extra}</div>`;
const divider = `<div class="w-[1px] h-4 bg-white/10 mx-0.5"></div>`;
const pillBtn = (icon) => `<div class="w-8 h-8 rounded-full flex items-center justify-center text-white/70">${I(icon, 18)}</div>`;

const search = `<div class="h-[40px] rounded-[12px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-3.5 text-gray-500 text-[14px]">${I('Search', 16)} Search messages...</div>`;
const list = (items) => `
  <h2 class="px-1 pt-4 pb-2 text-[11px] font-black uppercase tracking-[0.14em] text-gray-500">Today</h2>
  <div class="rounded-[20px] bg-white/5 border border-white/10 overflow-hidden">${items.map((p, i) => `
    <div class="flex items-center gap-3 px-3.5 py-3 bg-[#0f0f10] ${i < items.length - 1 ? 'border-b border-white/[0.06]' : ''}">
      <div class="relative">${avatar(p, 48)}${p.unread ? '<span class="absolute -right-0.5 -bottom-0.5 w-[14px] h-[14px] rounded-full bg-blue-500 border-[2.5px] border-[#0f0f10] shadow-[0_0_10px_rgba(59,130,246,0.9)]"></span>' : ''}</div>
      <div class="flex-1 min-w-0"><div class="flex justify-between"><span class="text-[15px] font-bold ${p.unread ? 'text-white' : 'text-gray-200'} flex items-center gap-1.5">${p.n}${p.muted ? I('BellOff', 13, 'text-gray-500') : ''}</span><span class="text-[11px] ${p.unread ? 'text-blue-400 font-bold' : 'text-gray-500'}">${p.at}</span></div>
      <div class="flex justify-between mt-0.5"><span class="text-[13px] truncate ${p.unread ? 'text-white font-medium' : 'text-gray-500'}">${p.me ? '<span class="text-gray-500 font-normal">You: </span>' : ''}${p.post ? I('Clapperboard', 13, 'inline align-[-2px] mr-1 text-gray-400') : ''}${p.t}</span>${p.unread ? `<span class="min-w-[20px] h-[20px] px-1.5 rounded-full bg-blue-500 text-[11px] font-black text-white flex items-center justify-center">${p.unread}</span>` : ''}</div></div>
    </div>`).join('')}</div>`;
const requestsBody = `
  <p class="px-1 pb-3 pt-3 text-[12px] text-gray-500 leading-snug">People you don't follow. They don't know if you read their message until you accept it.</p>
  ${[{ n: 'Diego', i: 'D', g: ['#94a3b8', '#475569'], t: 'Hola! Vi tu video del recital, ¿lo filmaste vos?' }, { n: 'Galería Norte', i: 'GN', g: ['#e879f9', '#c026d3'], t: 'Te invitamos a la inauguración del viernes 🎨' }].map((p) => `
  <div class="rounded-[20px] bg-white/5 border border-white/10 p-3.5 mb-3"><div class="flex items-center gap-3">${avatar(p, 44)}<div class="flex-1"><div class="text-[15px] font-bold">${p.n}</div><div class="text-[12px] text-gray-500">@${p.n.toLowerCase().replace(/\W/g, '')}.bsky.social</div></div><span class="text-[11px] text-gray-500 self-start">2h</span></div>
  <div class="mt-3 px-3.5 py-2.5 rounded-[14px] bg-white/[0.06] text-[14px] text-gray-100">${p.t}</div>
  <div class="mt-3 flex gap-2"><div class="flex-1 h-[40px] rounded-[12px] bg-white text-black text-[14px] font-bold flex items-center justify-center">Accept</div><div class="flex-1 h-[40px] rounded-[12px] bg-white/[0.08] border border-white/10 text-[14px] font-bold flex items-center justify-center">Delete</div><div class="w-[48px] h-[40px] rounded-[12px] bg-red-500/10 border border-red-500/25 text-red-400 flex items-center justify-center">${I('Ban', 18)}</div></div></div>`).join('')}`;

// Header layouts. Top grid: menu x=12, bell at the right edge, second button 48 px left of it.
const OPTIONS = [
  {
    key: 'now', title: 'Ahora',
    note: 'Título "Messages" a la izquierda y los tres buzones como una barra debajo.',
    screen: (active) => `
      <div class="absolute top-[7px] left-[72px] h-[40px] flex items-center z-40"><span class="text-[22px] font-black tracking-tighter">Messages</span></div>${compose()}
      <div class="absolute top-[52px] inset-x-3 bottom-[56px] overflow-hidden">
        <div class="pt-2 flex gap-[3px] p-[3px] rounded-[12px] bg-black/70 border border-white/[0.06]">${TABS.map((t) => t[0] === active
          ? `<div class="flex-[1.8] h-[34px] rounded-[9px] bg-white/[0.13] flex items-center justify-center gap-1.5 text-[12px] font-bold">${I(t[1], 15)}${t[2]}${t[3] ? `<span class="px-1.5 rounded-full bg-blue-500 text-[10px]">${t[3]}</span>` : ''}</div>`
          : `<div class="flex-1 h-[34px] flex items-center justify-center gap-1 text-gray-400">${I(t[1], 15)}${t[3] ? `<span class="px-1.5 rounded-full bg-white/10 text-[10px] text-gray-300">${t[3]}</span>` : ''}</div>`).join('')}</div>
        <div class="mt-2.5">${search}</div>${active === 'requests' ? requestsBody : list(people)}</div>`,
  },
  {
    key: 'H1', title: 'H1 · Pill centrada',
    note: 'Los buzones pasan al encabezado, igual que Explorar. "Nuevo mensaje" sigue a la izquierda de la campana. La lista sube una fila.',
    screen: (active) => `
      <div class="absolute top-[7px] left-[60px] right-[108px] flex justify-center z-40">${pill(active)}</div>${compose()}
      <div class="absolute top-[52px] inset-x-3 bottom-[56px] overflow-hidden"><div class="pt-2">${search}</div>${active === 'requests' ? requestsBody : list(people)}</div>`,
  },
  {
    key: 'H2', title: 'H2 · Pill con "Nuevo mensaje"',
    note: 'Los buzones y el lápiz de "Nuevo mensaje" en una sola pill; a la derecha solo la campana. El buscador queda debajo.',
    screen: (active) => `
      <div class="absolute top-[7px] left-[60px] right-[60px] flex justify-center z-40">${pill(active, divider + pillBtn('SquarePen'))}</div>
      <div class="absolute top-[52px] inset-x-3 bottom-[56px] overflow-hidden"><div class="pt-2">${search}</div>${active === 'requests' ? requestsBody : list(people)}</div>`,
  },
  {
    key: 'H3', title: 'H3 · Todo en la pill',
    note: 'Como Explorar: buzones, lupa y "Nuevo mensaje" en una sola pill (la lupa convierte la pill en el campo de búsqueda). La lista arranca justo debajo.',
    screen: (active) => `
      <div class="absolute top-[7px] left-[60px] right-[60px] flex justify-center z-40">${pill(active, divider + pillBtn('Search') + pillBtn('SquarePen'))}</div>
      <div class="absolute top-[52px] inset-x-3 bottom-[56px] overflow-hidden">${active === 'requests' ? requestsBody : list(people)}</div>`,
  },
];

// H4 (owner's idea, 2026-12-05): pill centred on the screen, "New message" next to
// the menu and search next to the bell, each a separate round button.
const H4 = {
  key: 'H4', title: 'H4 · Pill al centro, botones a los lados',
  note: 'La pill queda exactamente en el centro de la pantalla. "Nuevo mensaje" al lado del menú y la lupa al lado de la campana, como botones redondos sueltos.',
  screen: (active) => `
    <div class="absolute top-[7px] left-[60px] z-50">${glassBtn('SquarePen')}</div>
    <div class="absolute top-[7px] right-[60px] z-50">${glassBtn('Search')}</div>
    <div class="absolute top-[7px] left-0 right-0 flex justify-center z-40 pointer-events-none">${pill(active)}</div>
    <div class="absolute top-[52px] inset-x-3 bottom-[56px] overflow-hidden">${active === 'requests' ? requestsBody : list(people)}</div>`,
};
// H4's search: the field opens between the two side buttons (the lupa turns into an X).
const h4Search = `
    <div class="absolute top-[7px] left-[60px] z-50">${glassBtn('SquarePen')}</div>
    <div class="absolute top-[7px] left-[108px] right-[108px] z-40 h-[40px] px-3 flex items-center gap-2 bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full text-[13px] font-bold text-white">${I('Search', 16, 'text-gray-500')}<span>luc</span><span class="w-[1.5px] h-4 bg-blue-400"></span></div>
    <div class="absolute top-[7px] right-[60px] z-50">${glassBtn('X')}</div>
    <div class="absolute top-[52px] inset-x-3 bottom-[56px] overflow-hidden">${list(people.slice(0, 1))}</div>`;
const ONLY_H4 = process.argv[2] === 'h4';
// H4 with more room between the icons (owner 2026-12-05: "muy pegados").
// A: wider icon slots; B: same + the active tab only an icon (its name in a small label under the pill).
const roomyPill = (active) => pill(active).replace('p-1 gap-1', 'p-[3px] gap-1').replaceAll('w-[32px] h-full', 'w-[34px] h-full').replace('px-3 flex items-center gap-1.5', 'px-2.5 flex items-center gap-1');
const iconPill = (active) => `<div class="h-[40px] p-1 gap-2 flex items-center bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full shadow-2xl">${TABS.map((t) => t[0] === active
  ? `<div class="w-[44px] h-full rounded-full bg-white text-black shadow-lg flex items-center justify-center">${I(t[1], 18)}</div>`
  : `<div class="relative w-[38px] h-full flex items-center justify-center text-white/70">${I(t[1], 18)}${dotBadge(t[3])}</div>`).join('')}</div>`;
const H4_ROOMY = process.argv[2] === 'h4b';

// The centred pill has 174 px (between the two side buttons): a slightly tighter pill.
const tightPill = (active) => pill(active).replace('p-1 gap-1', 'p-[3px] gap-0').replaceAll('w-[32px] h-full', 'w-[28px] h-full').replace('px-3 flex items-center gap-1.5', 'px-2.5 flex items-center gap-1');

const roomyHtml = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10">
<h1 class="text-[34px] font-black mb-1">Mensajes · H4 con más aire entre íconos</h1>
<p class="text-gray-400 mb-8 text-[15px] max-w-[1300px]">Arriba la versión anterior (apretada). A: más espacio entre íconos, la pestaña activa sigue mostrando su nombre. B: más espacio todavía, la activa es solo un ícono en blanco (sin nombre), así nunca se acerca a los botones de los lados.</p>
<div class="flex gap-8">
  ${[['Antes', tightPill], ['A · Más aire + nombre', roomyPill], ['B · Solo íconos', iconPill]].map(([label, fn]) => `<div class="flex flex-col gap-6"><div class="text-[16px] font-black">${label}</div>
    ${['all', 'requests'].map((a) => `<div><div class="text-[12px] uppercase tracking-wider text-gray-500 font-bold mb-2">"${a === 'all' ? 'All' : 'Requests'}" activo</div>${phone(H4.screen(a).replace(pill(a), fn(a)))}</div>`).join('')}</div>`).join('')}
</div></body></html>`;
const html = H4_ROOMY ? roomyHtml : ONLY_H4 ? `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10">
<h1 class="text-[34px] font-black mb-1">Mensajes · H4: pill al centro</h1>
<p class="text-gray-400 mb-8 text-[15px] max-w-[1200px]">${H4.note} Al lado, H3 para comparar.</p>
<div class="flex gap-8">
  ${[['"All" activo', H4.screen('all').replace(pill('all'), tightPill('all'))], ['"Requests" activo', H4.screen('requests').replace(pill('requests'), tightPill('requests'))], ['Al tocar la lupa', h4Search]]
    .map(([label, inner]) => `<div><div class="text-[12px] uppercase tracking-wider text-gray-500 font-bold mb-2">H4 · ${label}</div>${phone(inner)}</div>`).join('')}
  <div><div class="text-[12px] uppercase tracking-wider text-gray-500 font-bold mb-2">H3 · para comparar</div>${phone(OPTIONS[3].screen('all'))}</div>
</div></body></html>` : `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10">
<h1 class="text-[34px] font-black mb-1">Mensajes · buzones en el encabezado</h1>
<p class="text-gray-400 mb-8 text-[15px]">Como en Inicio y Explorar: la pestaña activa en blanco con su nombre, las otras solo con su ícono (el número azul indica cuántos hay sin leer). Arriba, "Todos" activo; abajo, "Solicitudes" activo.</p>
<div class="flex gap-8">
${OPTIONS.map((o) => `<div class="w-[390px]"><h2 class="text-[20px] font-black">${o.title}</h2><p class="text-[13px] text-gray-400 h-[56px] mt-1">${o.note}</p>
  <div class="flex flex-col gap-6">${phone(o.screen('all'))}${phone(o.screen('requests'))}${o.key === 'H3' ? `<div class="text-[12px] uppercase tracking-wider text-gray-500 font-bold -mb-3">Al tocar la lupa</div>${phone(searchPill + `<div class="absolute top-[52px] inset-x-3 bottom-[56px] overflow-hidden">${list(people.slice(0, 1))}</div>`)}` : ''}</div></div>`).join('')}
</div></body></html>`;

(async () => {
  fs.writeFileSync(path.join(OUT, 'header-options.html'), html);
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1780, height: 1800 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(OUT, 'header-options.html'));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, H4_ROOMY ? 'header-h4-spacing.png' : ONLY_H4 ? 'header-h4.png' : 'header-options.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(path.join(OUT, 'header-options.html'));
})();
