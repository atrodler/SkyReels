// Final design: Messages (docs/specs/messages.md). Run: node docs/design/messages/final.cjs
const K = require('../kit.cjs');
const { I, P, av, scene, glassBtn, bell, dock, page, phone, col, render } = K;

const seg = (active, n = 2) => {
  const it = [['Inbox'], ['MailOpen', 'text-blue-400'], ['UserPlus', 'text-blue-400']];
  return `<div class="h-[42px] rounded-full bg-black/70 border border-white/10 flex items-center p-1 gap-0.5">${it.map(([ic, c], i) => i === active
    ? `<span class="h-[34px] px-3 rounded-full bg-white text-black flex items-center gap-1.5 text-[13px] font-bold">${I(ic, 17)}${i === 2 ? `<span class="h-[18px] min-w-[18px] px-1 rounded-full bg-blue-500 text-white text-[10px] font-black flex items-center justify-center">${n}</span>` : ''}</span>`
    : `<span class="w-[38px] h-[34px] flex items-center justify-center ${c || 'text-zinc-300'}">${I(ic, 17)}</span>`).join('')}</div>`;
};
const head = (active) => `<div class="absolute top-2 inset-x-3 h-[44px] flex items-center gap-2 z-30">${glassBtn(I('Menu', 20))}${glassBtn(I('SquarePen', 18))}<div class="flex-1 flex justify-center">${seg(active)}</div>${glassBtn(I('Search', 18))}${bell()}</div>`;
const glowTop = '<div class="absolute inset-x-0 top-0 h-[260px]" style="background:radial-gradient(ellipse 70% 80% at 50% -20%,rgba(59,130,246,.22),transparent 70%)"></div>';
const day = (t) => `<div class="text-[11px] font-black tracking-[.18em] text-zinc-500 uppercase px-1 mt-4 mb-2">${t}</div>`;
const conv = (p, last, time, unread = 0, extra = '') => `<div class="flex items-center gap-3 px-3.5 h-[73px]"><span class="relative">${av(p, 48)}${unread ? '<span class="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full bg-blue-500 ring-2 ring-[#111] shadow-[0_0_8px_#3b82f6]"></span>' : ''}</span>
  <div class="flex-1 min-w-0"><div class="flex justify-between items-center"><span class="text-[15px] font-bold flex items-center gap-1.5 truncate">${p.name}${extra}</span><span class="text-[11px] ${unread ? 'text-blue-400 font-bold' : 'text-zinc-500'}">${time}</span></div>
  <div class="flex justify-between items-center mt-0.5"><span class="text-[13px] truncate ${unread ? 'text-white' : 'text-zinc-500'}">${last}</span>${unread ? `<span class="h-[20px] min-w-[20px] px-1.5 rounded-full bg-blue-500 text-[11px] font-black flex items-center justify-center">${unread}</span>` : ''}</div></div></div>`;
const cardOf = (rows) => `<div class="rounded-[20px] bg-white/5 border border-white/10 divide-y divide-white/[.06] overflow-hidden">${rows.join('')}</div>`;
const list = phone(page(`${glowTop}<div class="absolute inset-x-3 top-[62px]">${day('Today')}${cardOf([conv(P.lucia, '¿Cuál te gusta más? Yo voto por el segundo', '3m', 2), conv(P.mateo, 'Sí! Te paso la foto de ayer', '30m', 1), conv(P.cine, `<span class="inline-flex items-center gap-1">${I('Clapperboard', 12)}Shared a post</span>`, '1h', 0, I('BellOff', 13, 2, 'text-zinc-500')), conv(P.sofi, 'You: jajaja ya no puede ser', '5h')])}
  ${day('This week')}${cardOf([conv(P.tomas, 'Te escribo cuando llegue', '2d')])}${day('Earlier')}${cardOf([conv(P.ana, 'You: Me encantó tu último post', '19d')])}</div>${head(0)}`) + dock(3));

// Requests: cards with Accept / Delete / Block.
const req = (p, msg, t) => `<div class="rounded-[20px] bg-white/5 border border-white/10 p-3.5"><div class="flex items-center gap-3">${av(p, 42)}<div class="flex-1"><div class="text-[15px] font-bold">${p.name}</div><div class="text-[12px] text-zinc-500">@${p.handle}</div></div><span class="text-[11px] text-zinc-500 self-start">${t}</span></div>
  <div class="mt-3 rounded-[14px] bg-white/[.05] border border-white/5 px-3.5 py-3 text-[14px] leading-[20px]">${msg}</div>
  <div class="flex gap-2 mt-3"><span class="flex-1 h-[40px] rounded-[12px] bg-white text-black text-[14px] font-bold flex items-center justify-center">Accept</span><span class="flex-1 h-[40px] rounded-[12px] bg-white/10 text-[14px] font-bold flex items-center justify-center">Delete</span><span class="w-[48px] h-[40px] rounded-[12px] bg-red-500/10 border border-red-500/30 text-red-400 flex items-center justify-center">${I('Ban', 17)}</span></div></div>`;
const requests = phone(page(`${glowTop}<div class="absolute inset-x-3 top-[62px] space-y-3"><div class="text-[12.5px] text-zinc-400 px-1 pt-2 leading-[17px]">People you don't follow. They don't know if you read their message until you accept it.</div>
  ${req(P.diego, 'Hola! Vi tu video del recital, ¿lo filmaste vos? Me gustaría compartirlo en mi página.', '2h')}${req(P.galeria, `<span class="inline-flex items-center gap-1.5">${I('Clapperboard', 13)}Shared a post</span>`, '2h')}</div>${head(2)}`) + dock(3));

// A chat, design M3: their glow top left, mine bottom right; my bubbles in my colour, theirs dark grey with a ring.
const mine = `linear-gradient(135deg,${P.me.g[0]},${P.me.g[1]})`;
const theirs = (t, last = false) => `<div class="flex justify-start"><div class="max-w-[75%] px-3.5 py-2 text-[13.5px] leading-[19px] bg-[#262628] rounded-[20px] ${last ? 'rounded-bl-[6px]' : ''}" style="box-shadow:inset 0 0 0 1.5px ${P.mateo.g[0]}">${t}</div></div>`;
const me = (t, last = false) => `<div class="flex justify-end"><div class="max-w-[75%] px-3.5 py-2 text-[13.5px] leading-[19px] rounded-[20px] ${last ? 'rounded-br-[6px]' : ''}" style="background:${mine}">${t}</div></div>`;
const time = (t, right) => `<div class="text-[10.5px] text-white/40 px-1 mt-1 ${right ? 'text-right' : ''}">${t}</div>`;
const reel = `<div class="w-[150px] h-[230px] rounded-[18px] overflow-hidden relative border border-white/10">${scene('sunset', 150, 230)}
  <span class="absolute top-2 left-2 px-2 h-[22px] rounded-full bg-black/40 backdrop-blur text-[10px] font-bold flex items-center gap-1">${I('Image', 11)}Photo</span>
  <div class="absolute bottom-0 inset-x-0 p-2.5 bg-gradient-to-t from-black/85 to-transparent"><div class="flex items-center gap-1.5 mb-1">${av(P.mateo, 18)}<span class="text-[11px] font-bold">Mateo Ruiz</span></div><span class="block text-[11px] text-white/80 leading-tight">Atardecer desde la terraza 🌇</span></div></div>`;
const chatHead = (p) => `<div class="absolute top-0 inset-x-0 h-[64px] bg-gradient-to-b from-black/75 to-transparent z-20"></div><div class="absolute top-2 inset-x-3 h-[44px] flex items-center gap-2 z-30">${glassBtn(I('Menu', 20))}
  <span class="h-[40px] w-[40px] rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 flex items-center justify-center">${I('ChevronLeft', 20)}</span>
  <span class="h-[40px] flex items-center gap-2 pl-1 pr-3 rounded-full bg-black/40 backdrop-blur-2xl border border-white/10">${av(p, 32)}<span class="leading-tight"><span class="block text-[13px] font-bold">${p.name}</span><span class="block text-[10px] text-gray-400">@${p.handle}</span></span></span><span class="flex-1"></span>${bell()}</div>`;
const glows = (peer) => `<div class="absolute -left-24 -top-24 w-[340px] h-[340px] rounded-full opacity-60" style="filter:blur(50px);background:radial-gradient(circle,${peer.g[0]},${peer.g[1]} 60%,transparent 75%)"></div>
  <div class="absolute -right-24 -bottom-10 w-[320px] h-[320px] rounded-full opacity-45" style="filter:blur(50px);background:radial-gradient(circle,${P.me.g[0]},${P.me.g[1]} 60%,transparent 75%)"></div>`;
const composer = `<div class="absolute inset-x-0 bottom-0 px-3 pb-2 pt-2 z-20"><div class="flex items-end gap-1 min-h-[48px] rounded-[24px] bg-white/[0.07] backdrop-blur-2xl border border-white/10 px-1.5 py-1.5"><span class="w-9 h-9 flex items-center justify-center text-zinc-400">${I('Smile', 19)}</span><span class="flex-1 text-[14px] text-gray-500 py-2 pl-1">Message...</span><span class="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-zinc-500">${I('ArrowUp', 17)}</span></div></div>`;
const chat = phone(page(`<div class="absolute inset-0 bg-[#050507]"></div>${glows(P.mateo)}
  <div class="absolute inset-x-3 top-[60px] bottom-[76px] flex flex-col justify-end gap-1">
  <div class="flex justify-center pb-2"><span class="px-3 h-[24px] rounded-full bg-white/5 border border-white/10 text-[11px] font-semibold text-gray-400 flex items-center">Yesterday</span></div>
  ${theirs('¿Al final vas el sábado?', true)}${time('8:40 PM')}
  ${me('¡Sí! ¿Cuál foto te gustó más?', true)}${time('8:52 PM', true)}
  <div class="flex justify-center py-2"><span class="px-3 h-[24px] rounded-full bg-white/5 border border-white/10 text-[11px] font-semibold text-gray-400 flex items-center">Today</span></div>
  <div class="flex justify-start">${reel}</div>${theirs('Esta, la de la terraza', true)}
  <div class="flex justify-start -mt-1 pl-2"><span class="h-[22px] px-1.5 rounded-full bg-[#1c1c1f] border border-white/10 text-[12px] flex items-center">❤️</span></div>${time('11:30 AM')}
  <div class="flex justify-end"><span class="px-1 text-[56px] leading-[1.15]">😍</span></div></div>${composer}${chatHead(P.mateo)}`) + dock(3));

// Long press: reactions bar, the message at its own size, the glass menu.
const press = phone(page(`<div class="absolute inset-0 bg-[#050507]"></div>${glows(P.mateo)}<div class="absolute inset-0 backdrop-blur-xl bg-black/50 z-30"></div>
  <div class="absolute left-3 top-[280px] z-40 flex flex-col items-start gap-2">
    <div class="h-[52px] rounded-full bg-[#141414]/80 backdrop-blur-2xl border border-white/10 flex items-center gap-0.5 px-1.5 shadow-[0_12px_40px_rgba(0,0,0,0.6)]">${['❤️', '😂', '😮', '😢', '👍', '🔥'].map((e) => `<span class="w-9 h-9 flex items-center justify-center text-[24px]">${e}</span>`).join('')}<span class="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center">${I('Plus', 18)}</span></div>
    <div class="max-w-[280px] px-3.5 py-2 text-[13.5px] leading-[19px] bg-[#262628] rounded-[20px] rounded-bl-[6px]" style="box-shadow:inset 0 0 0 1.5px ${P.mateo.g[0]}">Esta, la de la terraza. Se ve todo el río al fondo y el cielo naranja.</div>
    <div class="w-[230px] rounded-[18px] bg-[#141414]/80 backdrop-blur-2xl border border-white/10 divide-y divide-white/[.06] overflow-hidden shadow-[0_12px_40px_rgba(0,0,0,0.6)]">
      ${[['Copy', 'Copy text'], ['Languages', 'Translate'], ['Trash2', 'Delete for me'], ['Flag', 'Report message']].map(([ic, t], i) => `<div class="flex items-center justify-between px-4 h-[44px] text-[14px] font-medium ${i === 3 ? 'text-red-400' : ''}">${t}${I(ic, 17)}</div>`).join('')}</div></div>${chatHead(P.mateo)}`) + dock(3));

// New message: frequent people first, then people you follow (and who can't be written to).
const freq = (p, n) => `<div class="flex flex-col items-center gap-1.5">${av(p, 52)}<span class="text-[12px]">${n}</span></div>`;
const newMsg = phone(page(`${glowTop}${head(0)}`) + dock(3) + `<div class="absolute inset-0 bg-black/60 z-40"></div>
  <div class="absolute inset-x-0 bottom-0 top-[130px] rounded-t-[28px] bg-[#0d0d0f] border-t border-white/10 z-50 px-4">
  <div class="w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5"></div><div class="flex justify-between items-center mt-4"><div class="text-[20px] font-black">New message</div><span class="h-[30px] px-3.5 rounded-full bg-white text-black text-[12px] font-black tracking-wide flex items-center">DONE</span></div>
  <div class="mt-4 h-[40px] rounded-[12px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-3.5 text-[14px] text-gray-500">${I('Search', 15)}Search people</div>
  <div class="text-[11px] font-black tracking-[.18em] text-zinc-500 mt-5 mb-3">FREQUENT</div>
  <div class="grid grid-cols-4 gap-y-4">${freq(P.lucia, 'Lucía')}${freq(P.mateo, 'Mateo')}${freq(P.cine, 'Cine')}${freq(P.sofi, 'Sofi')}${freq(P.tomas, 'Tomás')}${freq(P.ana, 'Ana')}</div>
  <div class="text-[11px] font-black tracking-[.18em] text-zinc-500 mt-6 mb-3">FOLLOWING</div>
  <div class="rounded-[16px] bg-white/[.04] border border-white/10 divide-y divide-white/[.06]">
    <div class="flex items-center gap-3 px-3 h-[58px]">${av(P.kai, 38)}<div class="flex-1"><div class="text-[14px] font-bold">${P.kai.name}</div><div class="text-[11px] text-zinc-500">@${P.kai.handle}</div></div></div>
    <div class="flex items-center gap-3 px-3 h-[58px] opacity-50">${av(P.nora, 38)}<div class="flex-1"><div class="text-[14px] font-bold">${P.nora.name}</div><div class="text-[11px] text-zinc-500">@${P.nora.handle}</div></div><span class="text-[11px] text-zinc-400 flex items-center gap-1">${I('Lock', 11)}Only people they follow</span></div></div></div>`);

render(__dirname, {
  messages: ['Messages', 'The list has All / Unread / Requests in the header (the chosen one white), conversations by day in cards, the unread dot and count in blue. Requests are cards with Accept, Delete and Block.', [
    col('All', 'Today / This week / Earlier; muted chats show the bell; "You:" for my last message.', list),
    col('Requests', 'People you don\'t follow; Block asks first.', requests),
    col('New message', 'The pen: frequent people, then people you follow; who can\'t receive messages is dimmed.', newMsg),
  ]],
  chat: ['Messages: a chat', 'Design M3: their glow from the top left, mine from the bottom right; my bubbles in my colour, theirs dark grey with a ring in their colour. A shared post is a mini reel; a single emoji has no bubble.', [
    col('A chat', 'Day pills, grouped bubbles, a reaction, the text field (text and emoji only).', chat),
    col('Long press', 'Reactions (+ any emoji), the message at its own size, Copy text · Translate · Delete for me · Report message (not on my own messages).', press),
  ]],
});
