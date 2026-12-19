// Chat look, round 2 (from round 1's feedback). Round 1: (owner 2026-12-07: "todavía no me convence el estilo de adentro de las
// conversaciones, tanto fondo como burbujas"). Six complete looks (background + bubbles + type),
// the same conversation in each; their colour = a sunset orange (in the app: from their photo).
// Run: node docs/history/design/chat-style/round2.cjs → options-2.png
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

// ---- round 2: the owner liked C1's idea, C3's line (but hard to read), C5 sometimes (too loud),
// C2 and C4 (but not on flat black) ------------------------------------------------------------------
const dayPill = (cls) => (t) => `<span class="h-6 px-3 rounded-full text-[10.5px] font-bold flex items-center ${cls}">${t}</span>`;
const photoBg = (dim = 60) => `<div class="absolute -inset-20 blur-[70px] opacity-80" style="${AV}"></div><div class="absolute inset-0" style="background:rgba(0,0,0,.${dim})"></div>`;
const glass = 'bg-white/10 backdrop-blur-xl border border-white/10';
const LOOKS = [
  {
    id: 'D1', name: 'D1 · C1 más sereno',
    note: 'La idea de C1 (su foto desenfocada detrás), más oscura y con el color más abajo, para que no compita con los mensajes. Suyos de vidrio, tuyos blancos.',
    bg: `<div class="absolute -inset-20 blur-[80px] opacity-70" style="${AV}"></div><div class="absolute inset-0" style="background:linear-gradient(rgba(0,0,0,.78),rgba(0,0,0,.55))"></div>`,
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3.5 py-2 bg-white text-black text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-br-[6px]' : ''}">${m.text}</div>`
      : `<div class="max-w-[75%] px-3.5 py-2 ${glass} text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-bl-[6px]' : ''}">${m.text}</div>`,
    day: dayPill(`${glass} text-gray-200`), send: 'bg-white text-black',
  },
  {
    id: 'D2', name: 'D2 · Vidrio con su rayita',
    note: 'C1 + lo que te gustó de C3: los globos de vidrio redondeados, y los suyos llevan una rayita de su color a la izquierda. Se lee fácil y se sabe enseguida de quién es cada mensaje.',
    bg: photoBg(65),
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3.5 py-2 bg-white text-black text-[13.5px] leading-snug rounded-[18px]">${m.text}</div>`
      : `<div class="max-w-[75%] px-3.5 py-2 ${glass} text-white text-[13.5px] leading-snug rounded-[18px]" style="box-shadow:inset 3px 0 0 ${THEIR}">${m.text}</div>`,
    day: dayPill(`${glass} text-gray-200`), send: 'bg-white text-black',
  },
  {
    id: 'D3', name: 'D3 · Tarjetas sobre su foto',
    note: 'Los mensajes de C2 (tarjetas de la app, tuyos en el azul de la app, letra chica) pero sobre su foto desenfocada en vez de negro.',
    bg: photoBg(62),
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3 py-2 bg-blue-600 text-white text-[13px] leading-snug rounded-xl">${m.text}</div>`
      : `<div class="max-w-[75%] px-3 py-2 bg-black/30 backdrop-blur-xl border border-white/10 text-gray-100 text-[13px] leading-snug rounded-xl">${m.text}</div>`,
    day: dayPill('bg-black/30 backdrop-blur-xl border border-white/10 text-gray-300'),
    postRound: 'rounded-xl', send: 'bg-blue-600 text-white',
  },
  {
    id: 'D4', name: 'D4 · Degradé del logo sobre su color',
    note: 'Los mensajes de C4 (los tuyos con el degradé azul → violeta de SkyReels) sobre un fondo de su color que baja desde arriba y se oscurece, con los puntitos encima.',
    bg: `<div class="absolute inset-0" style="background:linear-gradient(180deg,rgba(${THEIR_RGB},.45) 0%,rgba(${THEIR_RGB},.12) 45%,#050505 85%)"></div><div class="absolute inset-0" style="background-image:radial-gradient(rgba(255,255,255,.12) 1px,transparent 1.2px);background-size:16px 16px;-webkit-mask-image:linear-gradient(#000,transparent 70%);mask-image:linear-gradient(#000,transparent 70%)"></div>`,
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3.5 py-2 text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-br-[6px]' : ''}" style="background:linear-gradient(135deg,#3b82f6,#7c3aed)">${m.text}</div>`
      : `<div class="max-w-[75%] px-3.5 py-2 bg-black/40 backdrop-blur-xl text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-bl-[6px]' : ''}">${m.text}</div>`,
    day: dayPill('bg-black/40 backdrop-blur-xl text-gray-300'), send: 'text-white', sendStyle: 'background:linear-gradient(135deg,#3b82f6,#7c3aed)',
  },
  {
    id: 'D5', name: 'D5 · C5 en voz baja',
    note: 'La personalidad de C5, pero más tranquila: el fondo apenas teñido de su color (casi negro), sus mensajes de vidrio neutro, y los tuyos en su color, un poco apagado.',
    bg: `<div class="absolute inset-0" style="background:linear-gradient(180deg,#140a04,#0b0603 60%,#050302)"></div>`,
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3.5 py-2 text-white text-[13.5px] leading-snug rounded-[18px]" style="background:rgba(${THEIR_RGB},.75)">${m.text}</div>`
      : `<div class="max-w-[75%] px-3.5 py-2 bg-white/[0.08] border border-white/[0.06] text-[#fff7ed] text-[13.5px] leading-snug rounded-[18px]">${m.text}</div>`,
    day: dayPill('bg-white/[0.06] text-[#fdba74]/70'), timeCls: 'text-[10px] text-[#fdba74]/45',
    send: 'text-white', sendStyle: `background:rgba(${THEIR_RGB},.75)`, composer: 'bg-white/[0.06] border border-white/[0.06]',
  },
  {
    id: 'D6', name: 'D6 · Su foto + tu color en su color',
    note: 'Fondo de C1 (su foto desenfocada). Sus mensajes de vidrio; los tuyos en vidrio teñido de su color, así el chat entero combina con esa persona sin gritar.',
    bg: photoBg(62),
    bubble: (m, f, l) => m.who === 'me'
      ? `<div class="max-w-[75%] px-3.5 py-2 backdrop-blur-xl text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-br-[6px]' : ''}" style="background:rgba(${THEIR_RGB},.55);border:1px solid rgba(${THEIR_RGB},.6)">${m.text}</div>`
      : `<div class="max-w-[75%] px-3.5 py-2 ${glass} text-white text-[13.5px] leading-snug rounded-[20px] ${l ? 'rounded-bl-[6px]' : ''}">${m.text}</div>`,
    day: dayPill(`${glass} text-gray-200`), send: 'text-white', sendStyle: `background:rgba(${THEIR_RGB},.7)`,
  },
];

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const file = path.join(__dirname, 'options-2.html');
  fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,system-ui,sans-serif}</style></head>
<body class="bg-[#111] text-white p-10"><h1 class="text-[34px] font-black mb-1">Chat · estilos, ronda 2</h1>
<p class="text-gray-400 text-[15px] mb-7 max-w-[1250px]">A partir de tu opinión: la idea de C1, la rayita de C3, C5 más tranquilo, y C2/C4 sin fondo negro plano. Su color de ejemplo es un naranja atardecer; en la app sale de la foto de cada persona.</p>
<div class="grid grid-cols-3 gap-x-8 gap-y-10 w-[1250px]">${LOOKS.map((st) => `<div>${phone(st)}<h2 class="text-[18px] font-bold mt-3 mb-1">${st.name}</h2><p class="text-[13px] text-gray-400 leading-snug w-[390px]">${st.note}</p></div>`).join('')}</div></body></html>`);
  const p = await browser.newPage({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: 1.2 });
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: path.join(__dirname, 'options-2.png'), fullPage: true });
  await browser.close();
  fs.unlinkSync(file);
})();
