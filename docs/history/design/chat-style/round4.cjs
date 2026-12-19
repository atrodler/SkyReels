// Chat look, round 4 (styles with F1's colours). Round 1: (owner 2026-12-07: "todavía no me convence el estilo de adentro de las
// conversaciones, tanto fondo como burbujas"). Six complete looks (background + bubbles + type),
// the same conversation in each; their colour = a sunset orange (in the app: from their photo).
// Run: node docs/history/design/chat-style/round4.cjs → options-4.png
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

// ---- round 4: F1's colours (SkyReels blue → violet) chosen by the owner 2026-12-07; six styles
// of bubbles and background with them. ---------------------------------------------------------------
const dayPill = (cls) => (t) => `<span class="h-6 px-3 rounded-full text-[10.5px] font-bold flex items-center ${cls}">${t}</span>`;
const glass = 'bg-white/10 backdrop-blur-xl border border-white/10';
const GRAD = 'linear-gradient(135deg,#3b82f6,#7c3aed)';
const glowBg = (a = .38, b = .38) => `<div class="absolute inset-0" style="background:radial-gradient(90% 55% at 15% 0%,rgba(59,130,246,${a}),transparent 70%),radial-gradient(90% 55% at 90% 100%,rgba(124,58,237,${b}),transparent 70%),#050507"></div>`;
const sendG = { send: 'text-white', sendStyle: `background:${GRAD}` };
const LOOKS = [
  {
    id: 'G1', name: 'G1 · F1 (como la elegiste)', note: 'Referencia: brillo azul arriba y violeta abajo, sus globos de vidrio, los tuyos con el degradé.',
    bg: glowBg(),
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3.5 py-2 text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-br-[6px]' : ''}" style="background:${GRAD}">${m.text}</div>`
      : `<div class="max-w-[75%] px-3.5 py-2 ${glass} text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-bl-[6px]' : ''}">${m.text}</div>`,
    day: dayPill(`${glass} text-gray-200`), ...sendG,
  },
  {
    id: 'G2', name: 'G2 · Tarjetas', note: 'Los globos se vuelven tarjetas de esquinas suaves (como en el drawer de un feed), letra un poco más chica. Más ordenado y "app".',
    bg: glowBg(.3, .3),
    bubble: (m) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3 py-2 text-white text-[13px] leading-snug rounded-xl" style="background:${GRAD}">${m.text}</div>`
      : `<div class="max-w-[75%] px-3 py-2 bg-white/[0.06] backdrop-blur-xl border border-white/[0.08] text-gray-100 text-[13px] leading-snug rounded-xl">${m.text}</div>`,
    day: dayPill('bg-white/[0.06] border border-white/[0.08] text-gray-400'), postRound: 'rounded-xl', ...sendG,
  },
  {
    id: 'G3', name: 'G3 · Contorno', note: 'Sus mensajes solo con un borde fino (sin relleno); los tuyos rellenos con el degradé. Muy liviano: el fondo respira entre los mensajes.',
    bg: glowBg(.42, .42),
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3.5 py-2 text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-br-[6px]' : ''}" style="background:${GRAD}">${m.text}</div>`
      : `<div class="max-w-[75%] px-3.5 py-2 border border-white/25 text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-bl-[6px]' : ''}">${m.text}</div>`,
    day: dayPill('border border-white/20 text-gray-300'), ...sendG,
  },
  {
    id: 'G4', name: 'G4 · Brillo', note: 'Tus mensajes con el degradé y un brillo suave alrededor, como luz de neón; los suyos gris oscuro sólido. Fondo con los puntitos de la app que se apagan hacia abajo.',
    bg: glowBg(.28, .3) + `<div class="absolute inset-0" style="background-image:radial-gradient(rgba(255,255,255,.12) 1px,transparent 1.2px);background-size:16px 16px;-webkit-mask-image:linear-gradient(#000,transparent 70%);mask-image:linear-gradient(#000,transparent 70%)"></div>`,
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3.5 py-2 text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-br-[6px]' : ''}" style="background:${GRAD};box-shadow:0 0 18px rgba(99,102,241,.55)">${m.text}</div>`
      : `<div class="max-w-[75%] px-3.5 py-2 bg-[#17171c] text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-bl-[6px]' : ''}">${m.text}</div>`,
    day: dayPill('bg-[#17171c] text-gray-400'), ...sendG,
  },
  {
    id: 'G5', name: 'G5 · Limpia', note: 'Sus mensajes sin globo (solo texto, con su foto chiquita); los tuyos en píldoras con el degradé. La conversación se lee como una charla, con mucho aire.',
    bg: glowBg(.3, .35), avatar: true,
    bubble: (m) => m.who === 'me'
      ? `<div class="max-w-[72%] px-3.5 py-1.5 text-white text-[13.5px] leading-snug rounded-[16px]" style="background:${GRAD}">${m.text}</div>`
      : `<div class="max-w-[75%] py-0.5 text-gray-100 text-[13.5px] leading-snug">${m.text}</div>`,
    day: (t) => `<div class="flex items-center gap-2 w-full text-[10px] text-gray-500 font-bold uppercase tracking-widest"><span class="flex-1 h-px bg-white/10"></span>${t}<span class="flex-1 h-px bg-white/10"></span></div>`,
    ...sendG,
  },
  {
    id: 'G6', name: 'G6 · Borde de color', note: 'Todos los globos oscuros iguales; los tuyos se distinguen por un borde fino con el degradé azul → violeta. El más elegante y discreto.',
    bg: glowBg(.3, .3),
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3.5 py-2 text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-br-[6px]' : ''}" style="border:1.5px solid transparent;background:linear-gradient(#12121a,#12121a) padding-box,${GRAD} border-box">${m.text}</div>`
      : `<div class="max-w-[75%] px-3.5 py-2 bg-[#12121a]/80 backdrop-blur-xl border border-white/10 text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-bl-[6px]' : ''}">${m.text}</div>`,
    day: dayPill('bg-[#12121a]/80 border border-white/10 text-gray-400'), ...sendG,
  },
];

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(__dirname, 'options-4.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Chat · estilos, ronda 4</h1>
<p class="text-gray-400 text-[15px] mb-7 max-w-[1250px]">Los colores de F1 (azul → violeta de SkyReels) en seis estilos distintos de mensajes y fondo. El mismo color en todos los chats.</p>
<div class="grid grid-cols-3 gap-x-8 gap-y-10 w-[1250px]">${LOOKS.map((st) => `<div>${phone(st)}<h2 class="text-[18px] font-bold mt-3 mb-1">${st.name}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${st.note}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: 1.2 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(__dirname, 'options-4.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
