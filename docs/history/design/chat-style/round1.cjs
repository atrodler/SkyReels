// Chat look, round 1 (owner 2026-12-07: "todavía no me convence el estilo de adentro de las
// conversaciones, tanto fondo como burbujas"). Six complete looks (background + bubbles + type),
// the same conversation in each; their colour = a sunset orange (in the app: from their photo).
// Run: node docs/history/design/chat-style/round1.cjs → options-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 18, cls = '', sw = 2) => S.renderToStaticMarkup(R.createElement(icons[n], { size, className: cls, strokeWidth: sw }));

const THEIR = '#f97316', THEIR_RGB = '249,115,22';
const AV = `background:radial-gradient(circle at 30% 30%,#fdba74,#ea580c 60%,#7c2d12)`;
const MSGS = [
  { day: 'Today' },
  { who: 'them', text: 'Holaa! cómo va?', time: '11:20' },
  { who: 'me', text: 'Bien! recién llego de viaje' },
  { who: 'me', text: 'vos?', time: '11:22' },
  { who: 'them', text: 'Todo tranqui. ¿Viste el video que te mandé? 😂' },
  { who: 'them', post: true, time: '11:55' },
  { who: 'me', text: 'jajaja sí, lo vi tres veces', react: '😂', time: '11:56' },
  { who: 'them', text: 'Es buenísimo', time: '11:57' },
];

// ---- shared frame: header, composer, dock --------------------------------------------------------
const round = 'w-10 h-10 rounded-full bg-black/40 backdrop-blur-xl border border-white/15 flex items-center justify-center text-white';
const header = (st) => `<div class="absolute top-0 inset-x-0 h-[54px] z-20 ${st.headerBg || ''}">
  <div class="absolute left-3 top-[7px] ${round}">${I('Menu', 18)}</div>
  <div class="absolute left-[60px] top-[7px] ${round}">${I('ChevronLeft', 18)}</div>
  <div class="absolute left-[108px] top-[7px] h-10 pr-4 pl-1 rounded-full bg-black/40 backdrop-blur-xl border border-white/15 flex items-center gap-2"><div class="w-8 h-8 rounded-full" style="${AV}"></div><div class="leading-tight"><div class="text-[13px] font-bold text-white">Lucía Fernández</div><div class="text-[10px] text-gray-400">@lucia.bsky.social</div></div></div>
  <div class="absolute right-3 top-[7px] ${round}">${I('Bell', 18)}</div></div>`;
const composer = (st) => `<div class="absolute inset-x-3 bottom-[66px] z-20 h-[50px] rounded-full ${st.composer || 'bg-white/[0.06] backdrop-blur-2xl border border-white/10'} flex items-center gap-2 px-1.5">
  <div class="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-gray-300">${I('Plus', 18)}</div>
  <div class="text-gray-400">${I('Smile', 18)}</div><div class="flex-1 text-[13px] text-gray-500 ${st.font || ''}">Message…</div>
  <div class="w-9 h-9 rounded-full ${st.send || 'bg-white/10 text-gray-400'} flex items-center justify-center" style="${st.sendStyle || ''}">${I('ArrowUp', 17)}</div></div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[56px] bg-black z-20 flex items-center justify-around text-gray-500">${I('House', 22)}${I('Compass', 22)}<div class="w-11 h-9 rounded-xl bg-white text-black flex items-center justify-center">${I('Plus', 20, '', 3)}</div><div class="w-11 h-11 rounded-2xl bg-white/10 text-white flex items-center justify-center">${I('MessageCircle', 22)}</div>${I('User', 22)}</div>`;

const post = (st) => `<div class="w-[200px] h-[250px] ${st.postRound || 'rounded-2xl'} overflow-hidden relative border border-white/10" style="background:linear-gradient(160deg,#4c1d95,#1e1b4b)">
  <div class="absolute inset-0 flex items-center justify-center text-white/70">${I('Play', 34, '', 1.5)}</div>
  <div class="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 to-transparent"><div class="flex items-center gap-1.5 text-[11.5px] font-bold text-white"><span class="w-4 h-4 rounded-full bg-indigo-400"></span>Cine Club</div><div class="text-[11.5px] text-gray-200 mt-0.5 leading-snug">The longest single take of the year</div></div></div>`;

// Draws the conversation with a style's bubble function; consecutive messages of one person stack.
const thread = (st) => {
  let out = '';
  MSGS.forEach((m, i) => {
    if (m.day) { out += `<div class="flex justify-center my-2">${st.day(m.day)}</div>`; return; }
    const prev = MSGS[i - 1], next = MSGS[i + 1];
    const first = !prev || prev.who !== m.who, last = !next || next.who !== m.who;
    const body = m.post ? post(st) : st.bubble(m, first, last);
    const react = m.react ? `<div class="flex ${m.who === 'me' ? 'justify-end pr-2' : 'pl-2'} -mt-2 relative z-10">${st.react ? st.react(m.react) : `<span class="h-6 px-1.5 rounded-full bg-[#1c1c1e] border border-black text-[12px] flex items-center">${m.react}</span>`}</div>` : '';
    const avatar = m.who === 'them' && st.avatar ? (last ? `<div class="w-7 h-7 rounded-full shrink-0 self-end" style="${AV}"></div>` : '<div class="w-7 shrink-0"></div>') : '';
    out += `<div class="flex ${m.who === 'me' ? 'justify-end' : 'justify-start'} items-end gap-2 ${first ? 'mt-3' : 'mt-[3px]'}">${avatar}${body}</div>${react}`;
    if (m.time) out += `<div class="${m.who === 'me' ? 'text-right' : 'text-left'} ${st.avatar && m.who === 'them' ? 'pl-9' : 'px-1'} mt-1 ${st.timeCls || 'text-[10px] text-gray-500'}">${m.time}</div>`;
  });
  return out;
};
const phone = (st) => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 shrink-0 ${st.font || ''}" style="background:#000">
  <div class="absolute inset-0">${st.bg}</div>${header(st)}
  <div class="absolute inset-x-0 top-[54px] bottom-[126px] px-3 overflow-hidden flex flex-col justify-end pb-2">${thread(st)}</div>
  ${st.fade || ''}${composer(st)}${dock}</div>`;

// ---- the six looks ------------------------------------------------------------------------------
const dayPill = (cls) => (t) => `<span class="h-6 px-3 rounded-full text-[10.5px] font-bold flex items-center ${cls}">${t}</span>`;
const LOOKS = [
  {
    id: 'C1', name: 'C1 · Vidrio sobre su foto',
    note: 'Su foto de perfil enorme y muy desenfocada detrás, oscurecida. Sus mensajes son de vidrio esmerilado (como los drawers de la app); los tuyos, blancos con letra negra.',
    bg: `<div class="absolute -inset-20 blur-[70px] opacity-80" style="${AV}"></div><div class="absolute inset-0 bg-black/60"></div>`,
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3.5 py-2 bg-white text-black text-[14px] leading-snug rounded-[20px] ${l ? 'rounded-br-[6px]' : ''}">${m.text}</div>`
      : `<div class="max-w-[75%] px-3.5 py-2 bg-white/10 backdrop-blur-xl border border-white/10 text-white text-[14px] leading-snug rounded-[20px] ${l ? 'rounded-bl-[6px]' : ''}">${m.text}</div>`,
    day: dayPill('bg-white/10 backdrop-blur-xl text-gray-200'),
    send: 'bg-white text-black',
  },
  {
    id: 'C2', name: 'C2 · Tarjetas de la app',
    note: 'Fondo negro con un brillo suave de su color arriba. Los mensajes usan las mismas tarjetas que el drawer de un feed (gris translúcido, borde finito); los tuyos en el azul de la app. Letra más chica.',
    bg: `<div class="absolute inset-x-0 top-0 h-[360px]" style="background:radial-gradient(120% 100% at 50% 0%,rgba(${THEIR_RGB},.28),transparent 70%)"></div>`,
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3 py-2 bg-blue-600 text-white text-[13px] leading-snug rounded-xl">${m.text}</div>`
      : `<div class="max-w-[75%] px-3 py-2 bg-white/5 border border-white/5 text-gray-100 text-[13px] leading-snug rounded-xl">${m.text}</div>`,
    day: dayPill('bg-white/5 border border-white/5 text-gray-400'),
    postRound: 'rounded-xl', send: 'bg-blue-600 text-white',
  },
  {
    id: 'C3', name: 'C3 · Rayita de color',
    note: 'Lo que te gustó en el algoritmo, llevado al chat: cajas oscuras con una rayita de su color a la izquierda en los suyos y blanca a la derecha en los tuyos. Letra normal (no máquina de escribir), fondo negro liso.',
    bg: '',
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3 py-2 bg-white/[0.07] text-white text-[13.5px] leading-snug rounded-lg" style="box-shadow:inset -2px 0 0 #fff">${m.text}</div>`
      : `<div class="max-w-[75%] px-3 py-2 bg-white/[0.07] text-gray-100 text-[13.5px] leading-snug rounded-lg" style="box-shadow:inset 2px 0 0 ${THEIR}">${m.text}</div>`,
    day: dayPill('text-gray-500'),
    postRound: 'rounded-lg', react: (e) => `<span class="h-6 px-1.5 rounded-md bg-[#151515] border border-white/10 text-[12px] flex items-center">${e}</span>`,
  },
  {
    id: 'C4', name: 'C4 · Degradé del logo',
    note: 'Tus mensajes con el degradé azul → violeta del ícono de SkyReels; los suyos gris oscuro. Fondo negro con la grilla de puntitos del "tirar para actualizar", que se apaga hacia abajo.',
    bg: `<div class="absolute inset-0" style="background-image:radial-gradient(rgba(255,255,255,.13) 1px,transparent 1.2px);background-size:16px 16px;-webkit-mask-image:linear-gradient(#000,transparent 75%);mask-image:linear-gradient(#000,transparent 75%)"></div>`,
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3.5 py-2 text-white text-[14px] leading-snug rounded-[20px] ${l ? 'rounded-br-[6px]' : ''}" style="background:linear-gradient(135deg,#3b82f6,#7c3aed)">${m.text}</div>`
      : `<div class="max-w-[75%] px-3.5 py-2 bg-[#1c1c1e] text-white text-[14px] leading-snug rounded-[20px] ${l ? 'rounded-bl-[6px]' : ''}">${m.text}</div>`,
    day: dayPill('bg-[#1c1c1e] text-gray-400'),
    send: 'text-white', composer: 'bg-[#111] border border-white/10',
  },
  {
    id: 'C5', name: 'C5 · Todo en su color',
    note: 'El chat entero teñido de un tono muy oscuro de su color, liso. Sus mensajes un poco más claros; los tuyos en su color pleno. Cada conversación tiene su propio clima.',
    bg: `<div class="absolute inset-0" style="background:#1a0d05"></div>`,
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3.5 py-2 text-[#1a0d05] font-medium text-[14px] leading-snug rounded-[18px]" style="background:${THEIR}">${m.text}</div>`
      : `<div class="max-w-[75%] px-3.5 py-2 text-[#ffedd5] text-[14px] leading-snug rounded-[18px]" style="background:#2e1709">${m.text}</div>`,
    day: dayPill('text-[#fdba74]/70'),
    timeCls: 'text-[10px] text-[#fdba74]/50', composer: 'bg-[#2e1709] border border-[#fdba74]/10', send: 'text-[#1a0d05]', sendStyle: `background:${THEIR}`,
    react: (e) => `<span class="h-6 px-1.5 rounded-full bg-[#2e1709] border border-[#1a0d05] text-[12px] flex items-center">${e}</span>`,
  },
  {
    id: 'C6', name: 'C6 · Conversación limpia',
    note: 'Sus mensajes sin caja: solo texto claro con su foto chiquita al lado. Los tuyos en una píldora blanca. Las horas como separadores finos. Fondo negro con un velo de su color abajo, donde escribís.',
    bg: `<div class="absolute inset-x-0 bottom-0 h-[320px]" style="background:linear-gradient(to top,rgba(${THEIR_RGB},.22),transparent)"></div>`,
    avatar: true,
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[72%] px-3.5 py-1.5 bg-white text-black text-[13.5px] leading-snug rounded-[16px]">${m.text}</div>`
      : `<div class="max-w-[75%] py-0.5 text-gray-100 text-[13.5px] leading-snug">${m.text}</div>`,
    day: (t) => `<div class="flex items-center gap-2 w-full text-[10px] text-gray-500 font-bold uppercase tracking-widest"><span class="flex-1 h-px bg-white/10"></span>${t}<span class="flex-1 h-px bg-white/10"></span></div>`,
    send: 'bg-white text-black',
  },
];

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(__dirname, 'options-1.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Chat · estilos, ronda 1</h1>
<p class="text-gray-400 text-[15px] mb-7 max-w-[1250px]">Seis estilos completos (fondo + mensajes + letra) con la misma conversación. Su color de ejemplo es un naranja atardecer; en la app sale de la foto de cada persona.</p>
<div class="grid grid-cols-3 gap-x-8 gap-y-10 w-[1250px]">${LOOKS.map((st) => `<div>${phone(st)}<h2 class="text-[18px] font-bold mt-3 mb-1">${st.name}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${st.note}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: 1.2 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(__dirname, 'options-1.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
