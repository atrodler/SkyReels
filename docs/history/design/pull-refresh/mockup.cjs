// Pull-to-refresh look: mockups (2026-12-05). Run: node docs/history/design/pull-refresh/mockup.cjs → options.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const I = (name, size = 20, cls = '', extra = {}) => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: 2, ...extra }));

const PULL = 96;
const dots = `background-color:#18181b;background-image:radial-gradient(circle at center, rgba(0,0,0,0.8) 1.5px, transparent 2px);background-size:12px 12px`;
const topBtn = (icon) => `<div class="w-[40px] h-[40px] rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 flex items-center justify-center text-white shrink-0">${I(icon, 20)}</div>`;
const chrome = `<div class="absolute top-[7px] left-[12px] z-50">${topBtn('Menu')}</div><div class="absolute top-[7px] right-[12px] z-50">${topBtn('Bell')}</div>`;
const dock = `<div class="absolute bottom-0 left-0 right-0 h-[56px] z-40 flex items-center justify-around px-4 bg-black">
  <span class="text-gray-400">${I('House', 22)}</span><span class="text-gray-400">${I('Compass', 22)}</span>
  <span class="w-[48px] h-[34px] rounded-[10px] bg-white text-black flex items-center justify-center">${I('Plus', 22, '', { strokeWidth: 3 })}</span>
  <span class="text-gray-400">${I('MessageCircle', 22)}</span><span class="w-[52px] h-[52px] rounded-[16px] bg-white/10 text-white flex items-center justify-center">${I('User', 24)}</span></div>`;
const phone = (inner) => `<div class="relative w-[390px] h-[640px] bg-black overflow-hidden rounded-[28px] border border-white/10 shrink-0">${inner}${chrome}${dock}</div>`;

const pill = (style = '') => `<div class="bg-black/60 backdrop-blur-md px-4 py-2 rounded-full border border-white/10 shadow-xl flex items-center gap-2" style="${style}">${I('RefreshCw', 14, 'text-white/80')}<span class="text-[11px] font-bold tracking-wide text-white/90">Release to refresh</span></div>`;

// Screen contents
const profileHeader = (extra = '') => `<div class="absolute top-0 left-0 right-0 h-[52px] bg-[#0a0a0a] z-30 flex items-center pl-[72px] ${extra}"><span class="text-[16px] font-black text-white">Lucía Fernández</span></div>`;
const profileBody = `
  <div class="h-[120px]" style="background:linear-gradient(135deg,#8b5cf6,#ec4899)"></div>
  <div class="px-4 -mt-9"><div class="w-[76px] h-[76px] rounded-full border-4 border-black" style="background:linear-gradient(135deg,#f472b6,#8b5cf6)"></div>
  <div class="mt-2 text-[20px] font-black text-white">Lucía Fernández</div><div class="text-[13px] text-gray-400">@lucia.bsky.social</div>
  <div class="mt-3 flex gap-4 text-[13px] text-gray-300"><b class="text-white">1.2k</b> followers <b class="text-white">340</b> following</div>
  <div class="mt-4 grid grid-cols-3 gap-[2px]">${Array.from({ length: 6 }, (_, i) => `<div class="aspect-[3/4]" style="background:linear-gradient(${30 * i}deg,#1e3a8a,#be185d)"></div>`).join('')}</div></div>`;
const messagesBody = `
  <div class="pl-[72px] h-[52px] flex items-center"><span class="text-[22px] font-black text-white tracking-tighter">Messages</span></div>
  <div class="px-3"><div class="h-[40px] rounded-[12px] bg-black/70 border border-white/[0.06]"></div>
  <div class="mt-2.5 h-[40px] rounded-[12px] bg-white/5 border border-white/10"></div>
  <div class="mt-4 rounded-[20px] bg-white/5 border border-white/10 overflow-hidden">${['Lucía Fernández', 'Mateo Ruiz', 'Cine Club', 'Sofi R.'].map((n, i) => `<div class="flex items-center gap-3 px-3.5 py-3 border-b border-white/[0.06]"><div class="w-12 h-12 rounded-full" style="background:linear-gradient(135deg,hsl(${i * 80},80%,65%),hsl(${i * 80 + 40},70%,45%))"></div><div><div class="text-[15px] font-bold text-white">${n}</div><div class="text-[13px] text-gray-500">Último mensaje…</div></div></div>`).join('')}</div></div>`;

// --- options; each returns the inside of a phone for a context ---
// ctx: { header: html|null, headerH, body }
const OPTIONS = {
  now: {
    title: 'Ahora',
    note: 'Franja punteada recta, del ancho de la pantalla.',
    render: ({ header, headerH, body }) => `${header ?? ''}
      <div class="absolute inset-x-0 z-20" style="top:${headerH}px;height:${PULL}px;${dots}"></div>
      <div class="absolute inset-x-0 z-20 flex justify-center" style="top:${headerH + PULL / 2 - 18}px">${pill()}</div>
      <div class="absolute inset-x-0 bottom-0 bg-black" style="top:${headerH + PULL}px">${body}</div>`,
  },
  P1: {
    title: 'P1 · Hueco redondeado',
    note: 'El encabezado y el contenido se redondean donde se separan; el punteado queda como un hueco entre los dos.',
    render: ({ header, headerH, body }) => `${header ? header.replace('z-30', 'z-30 rounded-b-[24px] shadow-[0_8px_20px_rgba(0,0,0,0.6)]') : ''}
      <div class="absolute inset-x-0 z-10" style="top:0;height:${headerH + PULL + 30}px;${dots}"></div>
      <div class="absolute inset-x-0 z-20 flex justify-center" style="top:${headerH + PULL / 2 - 18}px">${pill()}</div>
      <div class="absolute inset-x-0 bottom-0 bg-black rounded-t-[24px] z-20 overflow-hidden shadow-[0_-8px_20px_rgba(0,0,0,0.6)]" style="top:${headerH + PULL}px">${body}</div>`,
  },
  P2: {
    title: 'P2 · Tarjeta que baja',
    note: 'El contenido se vuelve una tarjeta con bordes redondeados que se achica un poco; el punteado aparece arriba y a los costados.',
    render: ({ header, headerH, body }) => `${header ?? ''}
      <div class="absolute inset-x-0 bottom-0 z-10" style="top:${headerH}px;${dots}"></div>
      <div class="absolute inset-x-0 z-20 flex justify-center" style="top:${headerH + PULL / 2 - 18}px">${pill()}</div>
      <div class="absolute bottom-0 bg-black rounded-[28px] z-20 overflow-hidden border border-white/10 shadow-[0_0_30px_rgba(0,0,0,0.8)]" style="top:${headerH + PULL}px;left:10px;right:10px">${body}</div>`,
  },
  P3: {
    title: 'P3 · Cápsula de vidrio',
    note: 'Sin franja: el contenido baja con bordes redondeados y en el hueco flota una cápsula de vidrio con un aro que se llena al tirar.',
    render: ({ header, headerH, body }) => `${header ? header.replace('z-30', 'z-30 rounded-b-[24px]') : ''}
      <div class="absolute inset-x-0 z-10" style="top:0;height:${headerH + PULL + 30}px;background:radial-gradient(60% 70% at 50% ${headerH + PULL / 2}px, rgba(59,130,246,0.22), transparent 70%), #050505"></div>
      <div class="absolute inset-x-0 z-20 flex justify-center" style="top:${headerH + PULL / 2 - 22}px">
        <div class="relative w-[44px] h-[44px] rounded-full bg-white/[0.08] backdrop-blur-xl border border-white/15 flex items-center justify-center shadow-[0_0_24px_rgba(59,130,246,0.45)]">
          <svg class="absolute inset-0" width="44" height="44" viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="3"/><circle cx="22" cy="22" r="19" fill="none" stroke="#60a5fa" stroke-width="3" stroke-linecap="round" stroke-dasharray="119.4" stroke-dashoffset="20" transform="rotate(-90 22 22)"/></svg>
          ${I('ArrowDown', 18, 'text-white')}
        </div></div>
      <div class="absolute inset-x-0 bottom-0 bg-black rounded-t-[28px] z-20 overflow-hidden border-t border-white/10" style="top:${headerH + PULL}px">${body}</div>`,
  },
};

const contexts = [
  { label: 'Con encabezado sólido (Perfil)', header: profileHeader(), headerH: 52, body: profileBody },
  { label: 'Sin encabezado (Mensajes)', header: null, headerH: 0, body: messagesBody },
];

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10">
<h1 class="text-[34px] font-black mb-1">Tirar para actualizar · opciones</h1>
<p class="text-gray-400 mb-8 text-[15px]">Cada opción vista en dos pantallas: con un encabezado sólido arriba (Perfil) y sin encabezado (Mensajes). Las imágenes muestran el momento en que ya se tiró lo suficiente.</p>
<div class="flex gap-8">
${Object.values(OPTIONS).map((o) => `<div class="w-[390px]">
  <h2 class="text-[20px] font-black">${o.title}</h2><p class="text-[13px] text-gray-400 h-[56px] mt-1">${o.note}</p>
  ${contexts.map((c) => `<div class="text-[12px] uppercase tracking-wider text-gray-500 font-bold mt-4 mb-2">${c.label}</div>${phone(o.render(c))}`).join('')}
</div>`).join('')}
</div></body></html>`;

(async () => {
  fs.writeFileSync(path.join(OUT, 'options.html'), html);
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1780, height: 1600 }, deviceScaleFactor: 1 });
  await page.goto('file://' + path.join(OUT, 'options.html'));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, 'options.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(path.join(OUT, 'options.html'));
})();
