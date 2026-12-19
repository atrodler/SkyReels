// Messages header: more room in the inbox pill + other ways to show the unread / requests counts.
// Run: node docs/history/design/messages/mockup-badges.cjs → header-badges.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const I = (name, size = 20, cls = '', extra = {}) => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: 2, ...extra }));

const glassBtn = (icon) => `<div class="w-[40px] h-[40px] rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 flex items-center justify-center text-white shrink-0">${I(icon, 20)}</div>`;
const glow = `<div class="absolute inset-0 pointer-events-none" style="background:radial-gradient(120% 120% at 50% -40%, rgba(59,130,246,0.18), transparent 60%)"></div>`;
const TABS = [['all', 'Inbox', 'All', 0], ['unread', 'MailOpen', 'Unread', 2], ['requests', 'UserPlus', 'Requests', 12]];

// Each option: how an inactive tab with a count looks, the active tab, and the pill's spacing.
const OPTIONS = [
  {
    key: 'Antes', title: 'Antes (ahora en la app)', note: 'El número se sale del ícono y del borde del pill.',
    pill: 'p-1 gap-1', inactive: (icon, n) => `<div class="relative w-[32px] h-full flex items-center justify-center text-white/70">${I(icon, 18)}${n ? `<span class="absolute -top-0.5 -right-1 min-w-[15px] h-[15px] px-[3px] rounded-full bg-blue-500 text-[9px] font-black text-white flex items-center justify-center border-2 border-black">${n}</span>` : ''}</div>`,
    active: (icon, label, n) => [`px-4 gap-2`, `${I(icon, 18)}<span class="text-[13px] font-black">${label}</span>`],
  },
  {
    key: 'B1', title: 'B1 · Más aire, el número dentro', note: 'Cada ícono tiene más lugar y el número queda adentro del pill, sin salirse.',
    pill: 'px-1.5 py-1 gap-2', inactive: (icon, n) => `<div class="relative w-[44px] h-full flex items-center justify-center text-white/70">${I(icon, 18)}${n ? `<span class="absolute top-0 right-0.5 min-w-[16px] h-[16px] px-1 rounded-full bg-blue-500 text-[9.5px] font-black text-white flex items-center justify-center">${n}</span>` : ''}</div>`,
    active: (icon, label, n) => [`px-4 gap-2`, `${I(icon, 18)}<span class="text-[13px] font-black">${label}</span>`],
  },
  {
    key: 'B2', title: 'B2 · El número al lado del ícono', note: 'Sin burbuja encima: el número azul va a la derecha del ícono, como texto.',
    pill: 'px-1.5 py-1 gap-1.5', inactive: (icon, n) => `<div class="h-full ${n ? 'px-2.5' : 'w-[38px]'} flex items-center justify-center gap-1 text-white/70">${I(icon, 18)}${n ? `<span class="text-[12px] font-black text-blue-400">${n}</span>` : ''}</div>`,
    active: (icon, label, n) => [`px-4 gap-2`, `${I(icon, 18)}<span class="text-[13px] font-black">${label}</span>${n ? `<span class="text-[12px] font-black text-blue-600">${n}</span>` : ''}`],
  },
  {
    key: 'B3', title: 'B3 · Solo un punto azul', note: 'Un punto azul que brilla avisa que hay algo nuevo; el número aparece al abrir ese buzón (en la pestaña blanca).',
    pill: 'px-1.5 py-1 gap-2', inactive: (icon, n) => `<div class="relative w-[40px] h-full flex items-center justify-center text-white/70">${I(icon, 18)}${n ? `<span class="absolute top-[7px] right-[7px] w-[8px] h-[8px] rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.95)] ring-2 ring-black"></span>` : ''}</div>`,
    active: (icon, label, n) => [`px-4 gap-2`, `${I(icon, 18)}<span class="text-[13px] font-black">${label}</span>${n ? `<span class="min-w-[18px] h-[18px] px-1 rounded-full bg-blue-500 text-[10px] font-black text-white flex items-center justify-center">${n}</span>` : ''}`],
  },
  {
    key: 'B4', title: 'B4 · Ícono azul + rayita', note: 'El ícono se pinta de azul y lleva una rayita brillante debajo cuando hay algo nuevo; el número, en la pestaña blanca.',
    pill: 'px-1.5 py-1 gap-2', inactive: (icon, n) => `<div class="relative w-[40px] h-full flex items-center justify-center ${n ? 'text-blue-400' : 'text-white/70'}">${I(icon, 18)}${n ? `<span class="absolute bottom-[3px] left-1/2 -translate-x-1/2 w-[12px] h-[3px] rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.95)]"></span>` : ''}</div>`,
    active: (icon, label, n) => [`px-4 gap-2`, `${I(icon, 18)}<span class="text-[13px] font-black">${label}</span>${n ? `<span class="min-w-[18px] h-[18px] px-1 rounded-full bg-blue-500 text-[10px] font-black text-white flex items-center justify-center">${n}</span>` : ''}`],
  },
];

const pill = (o, active) => `<div class="pill h-[40px] ${o.pill} flex items-center bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full shadow-2xl">${TABS.map(([id, icon, label, n]) => {
  if (id !== active) return o.inactive(icon, n);
  const [cls, inner] = o.active(icon, label, n);
  // data-icon-only: what the app shows when the name doesn't fit (measured below).
  return `<div class="tab-on h-full rounded-full bg-white text-black shadow-lg flex items-center justify-center whitespace-nowrap ${cls}" data-icon-only="${I(icon, 18).replace(/"/g, '&quot;')}${n && o.key !== 'Antes' && o.key !== 'B1' ? `<span class=&quot;text-[12px] font-black text-blue-600&quot;>${n}</span>` : ''}">${inner}</div>`;
}).join('')}</div>`;

const header = (o, active) => `<div class="relative w-[390px] h-[54px] bg-black overflow-hidden rounded-[14px] border border-white/10 shrink-0">${glow}
  <div class="absolute top-[7px] left-[12px]">${glassBtn('Menu')}</div>
  <div class="absolute top-[7px] left-[60px]">${glassBtn('SquarePen')}</div>
  <div class="absolute top-[7px] left-0 right-0 flex justify-center">${pill(o, active)}</div>
  <div class="absolute top-[7px] right-[60px]">${glassBtn('Search')}</div>
  <div class="absolute top-[7px] right-[12px]">${glassBtn('Bell')}<div class="absolute top-[9px] right-[10px] w-[7px] h-[7px] rounded-full bg-red-500"></div></div>
</div>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10">
<h1 class="text-[34px] font-black mb-1">Mensajes · los números del pill</h1>
<p class="text-gray-400 mb-8 text-[15px] max-w-[1250px]">Teléfono de 390 px. En cada opción: "All", "Unread" y "Requests" activos (con 2 sin leer y 12 solicitudes, para ver un número de dos cifras). Cuando el nombre no entra sin tocar el lápiz o la lupa, la pestaña blanca queda solo con su ícono (y su número, en B2–B4).</p>
<div class="flex flex-col gap-7">
${OPTIONS.map((o) => `<div class="flex gap-6 items-start"><div class="w-[250px] shrink-0"><h2 class="text-[18px] font-black">${o.title}</h2><p class="text-[13px] text-gray-400 mt-1">${o.note}</p></div>
  ${['all', 'unread', 'requests'].map((a) => header(o, a)).join('')}</div>`).join('')}
</div>
<script>
  // Same rule as the app: the pill must leave 106 px free on each side.
  addEventListener('load', () => setTimeout(() => {
    for (const p of document.querySelectorAll('.pill')) {
      if (p.offsetWidth <= 390 - 2 * 106) continue;
      const on = p.querySelector('.tab-on');
      on.innerHTML = on.dataset.iconOnly;
      on.classList.remove('px-4'); on.classList.add('px-3', 'min-w-[48px]', 'gap-1');
    }
    document.body.dataset.ready = '1';
  }, 800));
</script>
</body></html>`;

(async () => {
  const file = path.join(OUT, 'header-badges.html');
  fs.writeFileSync(file, html);
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  await page.goto('file://' + file);
  await page.waitForSelector('body[data-ready]');
  await page.screenshot({ path: path.join(OUT, 'header-badges.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
