// Report drawer (Bluesky's 4 steps, AT Protocol reasons) in SkyReels' glass look.
// Run: node docs/history/design/report/mockup.cjs → options.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;
const I = (name, size = 20, cls = '') => S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: 2 }));

const CATEGORIES = [
  ['TriangleAlert', 'Misleading', 'Spam or other inauthentic behavior or deception'],
  ['EyeOff', 'Adult content', 'Unlabeled, abusive, or non-consensual adult content'],
  ['MessageCircleWarning', 'Harassment or hate', 'Abusive or discriminatory behavior'],
  ['Swords', 'Violence', 'Violent or threatening content'],
  ['Baby', 'Child safety', 'Harming or endangering minors'],
  ['HeartCrack', 'Self-harm or dangerous behaviors', 'Harmful or high-risk activities'],
  ['ShieldAlert', 'Breaking site rules', 'Banned activities or security violations'],
  ['Ellipsis', 'Other', 'An issue not included in these options'],
];
const HARASSMENT = [
  ['Trolling', 'Disruptive or provocative behavior'],
  ['Targeted harassment', 'Harassing a specific person or group'],
  ['Hate speech', 'Attacks on identity, like race, religion or gender'],
  ['Doxxing', 'Sharing someone’s private information'],
  ['Other', 'Other harassing or hateful content'],
];

// The app behind, blurred (an open chat).
const behind = `<div class="absolute inset-0 bg-black">
  <div class="absolute inset-0" style="background:radial-gradient(120% 60% at 50% 0%, rgba(168,85,247,0.25), transparent 60%)"></div>
  <div class="absolute top-[70px] left-4 w-[210px] h-[44px] rounded-[20px] bg-white/10"></div>
  <div class="absolute top-[122px] left-4 w-[170px] h-[44px] rounded-[20px] bg-white/10"></div>
  <div class="absolute top-[190px] right-4 w-[200px] h-[44px] rounded-[20px] bg-blue-500/70"></div>
  <div class="absolute top-[250px] left-4 w-[230px] h-[64px] rounded-[20px] bg-white/10"></div></div>`;
const phone = (inner) => `<div class="relative w-[390px] h-[800px] overflow-hidden rounded-[28px] border border-white/10 shrink-0">${behind}
  <div class="absolute inset-0 bg-black/55 backdrop-blur-[6px]"></div>${inner}</div>`;
// Settings' glass (design T2): see-through dark sheet, cards bg-white/5.
const sheet = (inner, h = 760) => `<div class="absolute left-0 right-0 bottom-0 rounded-t-[28px] bg-[#0a0a0a]/75 backdrop-blur-3xl border-t border-white/10 flex flex-col" style="height:${h}px">
  <div class="mx-auto mt-2 w-10 h-1.5 rounded-full bg-white/20 shrink-0"></div>${inner}</div>`;
const title = (back = false) => `<div class="h-[52px] px-4 flex items-center gap-2 shrink-0">${back ? `<div class="w-[34px] h-[34px] -ml-1 rounded-full bg-white/10 flex items-center justify-center text-white">${I('ChevronLeft', 20)}</div>` : ''}<h2 class="text-[18px] font-black text-white flex-1">Report message</h2><div class="w-[30px] h-[30px] rounded-full bg-white/10 flex items-center justify-center text-gray-300">${I('X', 16)}</div></div>`;
const quote = `<div class="mx-4 mb-3 px-3.5 py-2.5 rounded-[14px] bg-white/5 border border-white/10 flex items-center gap-2.5 shrink-0"><div class="w-[26px] h-[26px] rounded-full shrink-0" style="background:linear-gradient(135deg,#f472b6,#8b5cf6)"></div><div class="min-w-0"><div class="text-[11px] text-gray-500 font-bold">Diego</div><div class="text-[13px] text-gray-200 truncate">Mandame tu contraseña y te paso los seguidores 🔥</div></div></div>`;

const stepHead = (n, text, state) => `<div class="flex items-center gap-3 ${state === 'todo' ? 'opacity-45' : ''}">
  <div class="w-[26px] h-[26px] rounded-full flex items-center justify-center text-[12px] font-black shrink-0 ${state === 'now' ? 'bg-blue-500 text-white shadow-[0_0_12px_rgba(59,130,246,0.7)]' : state === 'done' ? 'bg-white/10 text-blue-400' : 'bg-white/10 text-gray-300'}">${state === 'done' ? I('Check', 14) : n}</div>
  <div class="text-[15px] font-bold text-white flex-1">${text}</div></div>`;
const doneRow = (n, label, value) => `<div class="flex items-center gap-3 py-2">
  <div class="w-[26px] h-[26px] rounded-full bg-white/10 text-blue-400 flex items-center justify-center shrink-0">${I('Check', 14)}</div>
  <div class="flex-1 min-w-0"><div class="text-[11px] font-bold uppercase tracking-wider text-gray-500">${label}</div><div class="text-[14px] font-bold text-white truncate">${value}</div></div>
  <div class="text-[12px] font-bold text-blue-400">Change</div></div>`;
const optionCard = (icon, name, caption, selected) => `<div class="flex items-center gap-3 px-3.5 py-3 border-b border-white/[0.06] last:border-b-0 ${selected ? 'bg-white/10' : ''}">
  ${icon ? `<div class="w-[32px] h-[32px] rounded-full bg-white/[0.07] flex items-center justify-center text-gray-200 shrink-0">${I(icon, 16)}</div>` : ''}
  <div class="flex-1 min-w-0"><div class="text-[14px] font-bold text-white">${name}</div><div class="text-[12px] text-gray-400 leading-snug">${caption}</div></div>
  ${I('ChevronRight', 16, 'text-gray-600 shrink-0')}</div>`;
const card = (rows) => `<div class="rounded-[18px] bg-white/5 border border-white/10 overflow-hidden">${rows}</div>`;
const service = (name, handle, on, avatar) => `<div class="flex items-center gap-3 px-3.5 py-3 border-b border-white/[0.06] last:border-b-0">
  <div class="w-[36px] h-[36px] rounded-full shrink-0 flex items-center justify-center text-white" style="background:${avatar}">${I('Shield', 17)}</div>
  <div class="flex-1 min-w-0"><div class="text-[14px] font-bold text-white">${name}</div><div class="text-[12px] text-gray-500">@${handle}</div></div>
  <div class="w-[22px] h-[22px] rounded-full ${on ? 'bg-blue-500 text-white flex items-center justify-center' : 'border-2 border-white/25'}">${on ? I('Check', 13) : ''}</div></div>`;

// R1: Bluesky's 4 numbered steps on one sheet; finished steps fold into a summary line.
const r1a = sheet(`${title()}${quote}<div class="flex-1 overflow-hidden px-4 flex flex-col gap-3">
  ${stepHead(1, 'Why should this message be reviewed?', 'now')}
  ${card(CATEGORIES.map(([i, n, c]) => optionCard(i, n, c)).join(''))}
  <div class="flex flex-col gap-3.5 pt-1 pb-2">${stepHead(2, 'Select a reason', 'todo')}${stepHead(3, 'Select moderation service', 'todo')}${stepHead(4, 'Submit report', 'todo')}</div></div>`);
const r1b = sheet(`${title()}${quote}<div class="flex-1 overflow-hidden px-4 flex flex-col gap-2">
  ${doneRow(1, 'Category', 'Harassment or hate')}
  ${stepHead(2, 'Select a reason', 'now')}
  ${card(HARASSMENT.map(([n, c]) => optionCard('', n, c)).join(''))}
  <div class="flex flex-col gap-3.5 pt-2">${stepHead(3, 'Select moderation service', 'todo')}${stepHead(4, 'Submit report', 'todo')}</div></div>`);
const r1c = sheet(`${title()}${quote}<div class="flex-1 overflow-hidden px-4 flex flex-col gap-1">
  ${doneRow(1, 'Category', 'Harassment or hate')}${doneRow(2, 'Reason', 'Targeted harassment')}
  <div class="pt-2 pb-3">${stepHead(3, 'Select moderation service', 'now')}</div>
  ${card(service('Bluesky Moderation Service', 'moderation.bsky.app', true, 'linear-gradient(135deg,#3b82f6,#1d4ed8)') + service('Safe Skies', 'safeskies.example', false, 'linear-gradient(135deg,#34d399,#0d9488)'))}
  <p class="px-1 pt-2 text-[12px] text-gray-500 leading-snug">Only services that accept this kind of report are shown. Messages always go to Bluesky.</p>
  <div class="pt-4">${stepHead(4, 'Submit report', 'todo')}</div></div>`);
const r1d = sheet(`${title()}${quote}<div class="flex-1 overflow-hidden px-4 flex flex-col gap-1">
  ${doneRow(1, 'Category', 'Harassment or hate')}${doneRow(2, 'Reason', 'Targeted harassment')}${doneRow(3, 'Moderation service', 'Bluesky Moderation Service')}
  <div class="pt-2 pb-3">${stepHead(4, 'Submit report', 'now')}</div>
  <div class="h-[120px] rounded-[14px] bg-white/5 border border-white/10 px-3.5 py-3 text-[14px] text-gray-500">Add details (optional)</div>
  <div class="text-right text-[11px] text-gray-600 pr-1">0 / 300</div>
  <div class="mt-3 h-[48px] rounded-full bg-red-500 text-white text-[15px] font-black flex items-center justify-center gap-2 shadow-[0_8px_30px_rgba(239,68,68,0.35)]">${I('Flag', 17)} Send report</div>
  <p class="px-1 pt-2 text-[12px] text-gray-500 leading-snug text-center">Diego won't know who reported them.</p></div>`);

// R2: one step per page (like Settings' subpages): a back arrow, a 4-dot progress bar.
const progress = (n) => `<div class="px-4 pb-3 flex gap-1.5 shrink-0">${[1, 2, 3, 4].map((i) => `<div class="h-[4px] flex-1 rounded-full ${i <= n ? 'bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.7)]' : 'bg-white/10'}"></div>`).join('')}</div>`;
const pageTitle = (n, t, sub) => `<div class="px-4 pb-3 shrink-0"><div class="text-[11px] font-bold uppercase tracking-wider text-blue-400">Step ${n} of 4</div><div class="text-[20px] font-black text-white leading-tight mt-0.5">${t}</div>${sub ? `<div class="text-[13px] text-gray-400 mt-1">${sub}</div>` : ''}</div>`;
const r2a = sheet(`${title()}${progress(1)}${quote}${pageTitle(1, 'Why should this message be reviewed?')}<div class="flex-1 overflow-hidden px-4">${card(CATEGORIES.map(([i, n, c]) => optionCard(i, n, c)).join(''))}</div>`);
const r2b = sheet(`${title(true)}${progress(2)}${quote}${pageTitle(2, 'Select a reason', 'Harassment or hate')}<div class="flex-1 overflow-hidden px-4">${card(HARASSMENT.map(([n, c]) => optionCard('', n, c)).join(''))}</div>`);

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10">
<h1 class="text-[34px] font-black mb-1">Report · el nuevo drawer</h1>
<p class="text-gray-400 mb-8 text-[15px] max-w-[1600px]">Los mismos 4 pasos y motivos que Bluesky (los de AT Protocol: 8 categorías, ~40 motivos), con el vidrio de Ajustes. Sirve para mensajes, posts, cuentas, comentarios, listas y feeds. Arriba se ve qué se está denunciando.</p>
<h2 class="text-[22px] font-black">R1 · Pasos numerados en una sola hoja (como Bluesky)</h2>
<p class="text-[14px] text-gray-400 mb-4">Al elegir, el paso se pliega en una línea con "Change" y se abre el siguiente.</p>
<div class="flex gap-6 mb-12">${[['1 · Categoría', r1a], ['2 · Motivo', r1b], ['3 · Servicio', r1c], ['4 · Enviar', r1d]].map(([l, s]) => `<div><div class="text-[12px] uppercase tracking-wider text-gray-500 font-bold mb-2">${l}</div>${phone(s)}</div>`).join('')}</div>
<h2 class="text-[22px] font-black">R2 · Un paso por página</h2>
<p class="text-[14px] text-gray-400 mb-4">Cada paso ocupa la hoja entera, con una barra de progreso y una flecha para volver (pasos 3 y 4 iguales a R1, pero solos en su página).</p>
<div class="flex gap-6">${[['1 · Categoría', r2a], ['2 · Motivo', r2b]].map(([l, s]) => `<div><div class="text-[12px] uppercase tracking-wider text-gray-500 font-bold mb-2">${l}</div>${phone(s)}</div>`).join('')}</div>
</body></html>`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, 'options.html');
  fs.writeFileSync(file, html);
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1800, height: 1000 }, deviceScaleFactor: 1 });
  await page.goto('file://' + file);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, 'options.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
