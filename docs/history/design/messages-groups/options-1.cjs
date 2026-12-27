// Group chats: mockups for the owner (2026-12-27). Run: node docs/history/design/messages-groups/options-1.cjs
// Everything drawn exists in Bluesky's group chats (chat.bsky.group.*); there is no group picture, so it is made of its people.
const K = require('../../../design/kit.cjs');
const { I, P, av, glassBtn, bell, dock, page, phone, col, sheet, card, row, toggle, label, pillBtn, render } = K;

const GROUP = [P.mateo, P.lucia, P.sofi];
const NAME = 'Salida del sábado';
const RING = 'box-shadow:0 0 0 2px #111';

// ── The group's picture ──
const pair = (ps, s) => `<span class="relative inline-block flex-shrink-0" style="width:${s}px;height:${s}px"><span class="absolute top-0 right-0">${av(ps[1], Math.round(s * 0.67))}</span><span class="absolute bottom-0 left-0 rounded-full" style="${RING}">${av(ps[0], Math.round(s * 0.67))}</span></span>`;
const pie = (ps, s) => `<span class="relative inline-block rounded-full overflow-hidden flex-shrink-0 bg-black" style="width:${s}px;height:${s}px">
  ${[[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]].map(([x, y, w, h], i) => `<span class="absolute flex items-center justify-center font-bold text-white" style="left:${x * s + (x ? 1 : 0)}px;top:${y * s + (y ? 1 : 0)}px;width:${w * s - 1}px;height:${h * s - (h < 1 ? 1 : 0)}px;font-size:${s * 0.19}px;background:radial-gradient(circle at 30% 25%,${ps[i].g[0]},${ps[i].g[1]})">${ps[i].ini}</span>`).join('')}</span>`;
const badge = (ps, s, n) => `<span class="relative inline-block flex-shrink-0" style="width:${s}px;height:${s}px">${av(ps[0], s)}<span class="absolute -bottom-1 -right-1.5 h-[18px] px-1.5 rounded-full bg-white text-black text-[9.5px] font-black flex items-center gap-0.5" style="${RING}">${I('Users', 9, 3)}${n}</span></span>`;

// ── List ──
const seg = (active) => `<div class="h-[42px] rounded-full bg-black/70 border border-white/10 flex items-center px-1.5 gap-2">${[['Inbox'], ['MailOpen'], ['UserPlus', 1]].map(([ic, n], i) => i === active
  ? `<span class="h-[34px] px-3 rounded-full bg-white text-black flex items-center gap-1.5">${I(ic, 17)}${i === 2 ? '<span class="h-[18px] min-w-[18px] px-1 rounded-full bg-blue-500 text-white text-[10px] font-black flex items-center justify-center">1</span>' : ''}</span>`
  : `<span class="w-[40px] h-[34px] flex items-center justify-center ${n || i === 1 ? 'text-blue-400' : 'text-zinc-300'}">${I(ic, 17)}</span>`).join('')}</div>`;
const head = (a) => `<div class="absolute top-2 inset-x-3 h-[44px] flex items-center gap-2 z-30">${glassBtn(I('Menu', 20))}${glassBtn(I('SquarePen', 18))}<div class="flex-1 flex justify-center">${seg(a)}</div>${glassBtn(I('Search', 18))}${bell()}</div>`;
const glowTop = '<div class="absolute inset-x-0 top-0 h-[260px]" style="background:radial-gradient(ellipse 70% 80% at 50% -20%,rgba(59,130,246,.22),transparent 70%)"></div>';
const day = (t) => `<div class="text-[11px] font-black tracking-[.18em] text-zinc-500 uppercase px-1 mt-4 mb-2">${t}</div>`;
const conv = (pict, name, last, time, unread = 0, extra = '') => `<div class="flex items-center gap-3 px-3.5 h-[70px]"><span class="relative inline-flex">${pict}</span>
  <div class="flex-1 min-w-0"><div class="flex justify-between items-center gap-2"><span class="text-[13.5px] font-bold flex items-center gap-1.5 min-w-0"><span class="truncate">${name}</span>${extra}</span><span class="text-[10.5px] flex-shrink-0 ${unread ? 'text-blue-400 font-bold' : 'text-zinc-500'}">${time}</span></div>
  <div class="flex justify-between items-center gap-2 mt-0.5"><span class="text-[12px] truncate ${unread ? 'text-white' : 'text-zinc-500'}">${last}</span>${unread ? `<span class="h-[19px] min-w-[19px] px-1.5 rounded-full bg-blue-500 text-[10.5px] font-black flex items-center justify-center flex-shrink-0">${unread}</span>` : ''}</div></div></div>`;
const cardOf = (rows) => `<div class="rounded-[20px] bg-white/5 border border-white/10 divide-y divide-white/[.06] overflow-hidden">${rows.join('')}</div>`;
const who = (n, t) => `<b class="font-semibold">${n}:</b> ${t}`;
const count = (n) => `<span class="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-zinc-500 flex-shrink-0">${I('Users', 11)}${n}</span>`;
const list = (gp, withCount = true) => phone(page(`${glowTop}<div class="absolute inset-x-3 top-[62px]">${day('Today')}${cardOf([
  conv(gp(GROUP, 48, 6), NAME, who('Mateo', 'Yo llevo la carpa, ¿quién lleva luz?'), '3m', 4, withCount ? count(6) : ''),
  conv(av(P.lucia, 48), P.lucia.name, '¿Cuál te gusta más? Yo voto por el segundo', '12m', 1),
  conv(gp([P.cine, P.tomas, P.ana], 48, 23), 'Cine Club · ciclo de enero', 'Tomás joined the group', '1h', 0, `${withCount ? count(23) : ''}${I('BellOff', 12, 2, 'text-zinc-500')}`),
  conv(av(P.sofi, 48), P.sofi.name, 'You: jajaja ya no puede ser', '5h')])}
  ${day('This week')}${cardOf([conv(gp([P.nora, P.kai, P.diego], 48, 5), 'Fotos del viaje', 'You: Subí las del último día', '2d', 0, withCount ? count(5) : ''), conv(av(P.tomas, 48), P.tomas.name, 'Te escribo cuando llegue', '2d')])}</div>${head(0)}`) + dock(3));

// ── Chat ──
const mineBg = `linear-gradient(135deg,${P.me.g[0]},${P.me.g[1]})`;
const chatHead = (gp) => `<div class="absolute top-0 inset-x-0 h-[64px] bg-gradient-to-b from-black/75 to-transparent z-20"></div><div class="absolute top-2 inset-x-3 h-[44px] flex items-center gap-2 z-30">${glassBtn(I('Menu', 20))}
  <span class="h-[40px] w-[40px] rounded-full bg-black/60 border border-white/20 flex items-center justify-center flex-shrink-0">${I('ChevronLeft', 20)}</span>
  <span class="h-[40px] flex items-center gap-2 pl-1 pr-3 rounded-full bg-black/40 backdrop-blur-2xl border border-white/10 min-w-0">${gp(GROUP, 32, 6)}<span class="leading-tight min-w-0"><span class="block text-[13px] font-bold truncate">${NAME}</span><span class="block text-[10px] text-gray-400">6 people</span></span></span><span class="flex-1"></span>${bell()}</div>`;
const glows = (a, b) => [[a, '-left-24 -top-24', .5], [b, '-left-32 top-[300px]', .22], [P.me, '-right-24 -bottom-10', .42]].map(([p, at, o]) => `<div class="absolute ${at} w-[320px] h-[320px] rounded-full" style="opacity:${o};filter:blur(50px);background:radial-gradient(circle,${p.g[0]},${p.g[1]} 60%,transparent 75%)"></div>`).join('');
const composer = `<div class="absolute inset-x-0 bottom-0 px-3 pb-2 pt-2 z-20"><div class="flex items-end gap-1 min-h-[48px] rounded-[24px] bg-white/[0.07] backdrop-blur-2xl border border-white/10 px-1.5 py-1.5"><span class="w-9 h-9 flex items-center justify-center text-zinc-400">${I('Smile', 19)}</span><span class="flex-1 text-[14px] text-gray-500 py-2 pl-1">Message the group...</span><span class="w-9 h-9 rounded-full bg-white/10 flex items-center justify-center text-zinc-500">${I('ArrowUp', 17)}</span></div></div>`;
const dayPill = (t) => `<div class="flex justify-center py-1"><span class="px-3 h-[24px] rounded-full bg-white/5 border border-white/10 text-[11px] font-semibold text-gray-400 flex items-center">${t}</span></div>`;
const sys = (ic, t) => `<div class="flex justify-center py-1.5"><span class="text-[11px] text-white/50 flex items-center gap-1.5">${I(ic, 12)}${t}</span></div>`;
const quote = (p, t, mine) => `<span class="block mb-1.5 pl-2 border-l-2 text-[11.5px] leading-[15px] ${mine ? 'text-white/80' : 'text-white/60'}" style="border-color:${mine ? '#fff' : p.g[0]}"><b class="block" style="color:${mine ? '#fff' : p.g[0]}">${p.name.split(' ')[0]}</b>${t}</span>`;
const bub = (p, t, { last = false, top = '', w = 250 } = {}) => `<div class="px-3.5 py-2 text-[13.5px] leading-[19px] bg-[#262628] rounded-[20px] ${last ? 'rounded-bl-[6px]' : ''}" style="max-width:${w}px;box-shadow:inset 0 0 0 1.5px ${p.g[0]}">${top}${t}</div>`;
const me = (t, last, top = '') => `<div class="flex justify-end"><div class="max-w-[270px] px-3.5 py-2 text-[13.5px] leading-[19px] rounded-[20px] ${last ? 'rounded-br-[6px]' : ''}" style="background:${mineBg}">${top}${t}</div></div>`;
const time = (t, right, pad = '') => `<div class="text-[10.5px] text-white/40 px-1 mt-0.5 ${right ? 'text-right' : pad}">${t}</div>`;
const react = '<span class="h-[22px] px-1.5 rounded-full bg-[#1c1c1f] border border-white/10 text-[11.5px] font-bold inline-flex items-center gap-1">❤️ 3</span>';
const first = (p) => p.name.split(' ')[0];
const styles = {
  // A: photo beside the last bubble of a run, name above the first.
  A: (p, msgs, t, extra = '') => `<div class="flex items-end gap-2 mt-1"><span class="${extra ? 'mb-[38px]' : 'mb-[18px]'}">${av(p, 28)}</span><div class="flex flex-col items-start gap-1"><span class="text-[11px] font-bold px-1" style="color:${p.g[0]}">${first(p)}</span>${msgs.map((m, i) => bub(p, m.t ?? m, { last: i === msgs.length - 1, top: m.q ?? '' })).join('')}${extra ? `<span class="-mt-2 ml-2">${extra}</span>` : ''}${time(t)}</div></div>`,
  // B: name inside the first bubble, no photos: more room for words.
  B: (p, msgs, t, extra = '') => `<div class="flex flex-col items-start gap-1 mt-1">${msgs.map((m, i) => bub(p, m.t ?? m, { last: i === msgs.length - 1, w: 285, top: `${i ? '' : `<b class="block text-[11.5px] leading-[16px]" style="color:${p.g[0]}">${first(p)}</b>`}${m.q ?? ''}` })).join('')}${extra ? `<span class="-mt-2 ml-2">${extra}</span>` : ''}${time(t)}</div>`,
  // C: a small line with photo, name and time on top, bubbles below.
  C: (p, msgs, t, extra = '') => `<div class="flex flex-col items-start gap-1 mt-2"><span class="flex items-center gap-1.5 mb-0.5">${av(p, 20)}<span class="text-[12px] font-bold">${first(p)}</span><span class="text-[10.5px] text-white/40">${t}</span></span>${msgs.map((m, i) => bub(p, m.t ?? m, { last: i === msgs.length - 1, w: 285, top: m.q ?? '' })).join('')}${extra ? `<span class="-mt-2 ml-2">${extra}</span>` : ''}</div>`,
};
const chat = (s, gp) => phone(page(`<div class="absolute inset-0 bg-[#050507]"></div>${glows(P.mateo, P.lucia)}
  <div class="absolute inset-x-3 top-[60px] bottom-[68px] flex flex-col justify-end gap-0.5">
  ${dayPill('Today')}${sys('UserPlus', 'Mateo added Sofi')}
  ${styles[s](P.mateo, ['Che, ¿salimos el sábado temprano?', 'Yo llevo la carpa, ¿quién lleva luz?'], '11:20 AM', react)}
  ${styles[s](P.lucia, ['Yo tengo dos linternas 🔦'], '11:24 AM')}
  ${me('Llevo mate y algo para comer', true)}${time('11:26 AM', true)}
  ${styles[s](P.sofi, [{ t: 'Esa sirve, la mía no anda', q: quote(P.lucia, 'Yo tengo dos linternas 🔦') }], '11:31 AM')}
  ${sys('Pencil', `The group is now called “${NAME}”`)}</div>${composer}${chatHead(gp)}`) + dock(3));

// ── Request: added to a group by someone ──
const btn = (t, cls) => `<span class="flex-1 h-[40px] rounded-[12px] ${cls} text-[14px] font-bold flex items-center justify-center">${t}</span>`;
const red = (ic) => `<span class="w-[48px] h-[40px] rounded-[12px] bg-red-500/10 border border-red-500/30 text-red-400 flex items-center justify-center">${I(ic, 17)}</span>`;
const requests = (gp) => phone(page(`${glowTop}<div class="absolute inset-x-3 top-[70px] space-y-3">
  <div class="rounded-[20px] bg-white/5 border border-white/10 p-3.5"><div class="flex items-center gap-3">${gp([P.galeria, P.ana, P.kai], 44, 18)}<div class="flex-1 min-w-0"><div class="text-[14.5px] font-bold truncate">Muestra de febrero</div><div class="text-[12px] text-zinc-500 mt-0.5">Group · 18 people</div></div><span class="text-[11px] text-zinc-500 self-start">2h</span></div>
  <div class="mt-3 flex items-center gap-2 text-[12.5px] text-zinc-300">${av(P.galeria, 22)}<span><b>Galería Norte</b> added you to this group</span></div>
  <div class="mt-2.5 rounded-[14px] bg-white/[.05] border border-white/5 px-3.5 py-2.5 text-[13px] leading-[19px]">${who('Kai', '¿Ya están los horarios de montaje?')}</div>
  <div class="flex gap-2 mt-3">${btn('Join', 'bg-white text-black')}${btn('Decline', 'bg-white/10')}${red('Flag')}</div></div>
  <div class="rounded-[20px] bg-white/5 border border-white/10 p-3.5"><div class="flex items-center gap-3">${av(P.diego, 42)}<div class="flex-1"><div class="text-[14.5px] font-bold">${P.diego.name}</div><div class="text-[12px] text-zinc-500">@${P.diego.handle}</div></div><span class="text-[11px] text-zinc-500 self-start">3h</span></div>
  <div class="mt-3 rounded-[14px] bg-white/[.05] border border-white/5 px-3.5 py-2.5 text-[13px] leading-[19px]">Hola! Vi tu video del recital, ¿lo filmaste vos?</div>
  <div class="flex gap-2 mt-3">${btn('Accept', 'bg-white text-black')}${btn('Delete', 'bg-white/10')}${red('Ban')}</div></div></div>${head(2)}`) + dock(3));

// ── The group's drawer ──
const person = (p, right = '', sub = `@${p.handle}`) => `<div class="flex items-center gap-3 px-3 h-[52px]">${av(p, 34)}<div class="flex-1 min-w-0"><div class="text-[13.5px] font-bold truncate">${p.name}</div><div class="text-[11px] text-zinc-500 truncate">${sub}</div></div>${right}</div>`;
const tag = (t) => `<span class="h-[20px] px-2 rounded-full bg-white/10 text-[10px] font-bold text-zinc-300 flex items-center">${t}</span>`;
const dots = I('Ellipsis', 17, 2, 'text-zinc-500');
const quick = (ic, t, cls = '') => `<div class="flex-1 h-[58px] rounded-[16px] bg-white/[.05] border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${cls}">${I(ic, 18)}${t}</div>`;
const drawerHead = (gp, edit) => `<div class="flex flex-col items-center mt-4">${gp(GROUP, 76, 6)}<div class="mt-3 text-[18px] font-black flex items-center gap-2">${NAME}${edit ? `<span class="w-[26px] h-[26px] rounded-full bg-white/10 flex items-center justify-center text-zinc-300">${I('Pencil', 12)}</span>` : ''}</div><div class="text-[12px] text-zinc-500 mt-0.5">6 people · since Dec 20</div></div>`;
const under = (gp) => page(`<div class="absolute inset-0 bg-[#050507]"></div>${glows(P.mateo, P.lucia)}${chatHead(gp)}`) + dock(3);
const member = (gp) => phone(under(gp) + sheet(`<div class="px-4">${drawerHead(gp)}
  <div class="flex gap-2 mt-4">${quick('Bell', 'Mute')}${quick('Flag', 'Report', 'text-red-400')}${quick('LogOut', 'Leave', 'text-red-400')}</div>
  ${label('People · 6', 'mt-5 mb-2 px-1')}<div class="rounded-[18px] bg-white/[.04] border border-white/10 divide-y divide-white/[.06]">
  ${person(P.mateo, tag('Owner'))}${person(P.me, tag('You'))}${person(P.lucia)}${person(P.sofi, '', `@${P.sofi.handle} · added by Mateo`)}${person(P.tomas)}${person(P.nora, '', `@${P.nora.handle} · added by Mateo`)}</div></div>`, { top: 96, cls: 'bg-[#0f0f10]' }));
const owner = (gp) => phone(under(gp) + sheet(`<div class="px-4">${drawerHead(gp, true)}
  <div class="flex gap-2 mt-4">${quick('UserPlus', 'Add')}${quick('Bell', 'Mute')}${quick('LogOut', 'Leave', 'text-red-400')}</div>
  <div class="mt-4">${card([row(I('UserCheck', 16), 'Requests to join', 'People who used the link', `<span class="h-[20px] min-w-[20px] px-1.5 rounded-full bg-blue-500 text-[11px] font-black flex items-center justify-center">2</span>${I('ChevronRight', 16, 2, 'text-zinc-600')}`),
    row(I('Link', 16), 'Invite link', 'Anyone · you approve each person', toggle(true)),
    row(I('Lock', 16), 'Close the group', 'Nobody can write; messages stay', toggle(false))])}</div>
  ${label('People · 6', 'mt-5 mb-2 px-1')}<div class="rounded-[18px] bg-white/[.04] border border-white/10 divide-y divide-white/[.06]">
  ${person(P.me, tag('Owner · you'))}${person(P.lucia, dots)}${person(P.sofi, dots)}${person(P.tomas, dots)}${person(P.mateo, dots)}</div></div>`, { top: 96, cls: 'bg-[#0f0f10]' }));

// ── New group ──
const chosen = (p) => `<span class="h-[30px] pl-1 pr-2 rounded-full bg-blue-500/20 border border-blue-500/40 flex items-center gap-1.5 text-[12px] font-bold">${av(p, 22)}${first(p)}${I('X', 12, 2.5, 'text-white/60')}</span>`;
const check = (on) => on ? `<span class="w-[22px] h-[22px] rounded-full bg-blue-500 flex items-center justify-center">${I('Check', 13, 3)}</span>` : '<span class="w-[22px] h-[22px] rounded-full border-2 border-white/25"></span>';
const field = (ic, t, on) => `<div class="h-[42px] rounded-[12px] bg-white/5 border ${on ? 'border-blue-500/60' : 'border-white/10'} flex items-center gap-2.5 px-3.5 text-[14px] ${on ? 'text-white' : 'text-gray-500'}">${I(ic, 15, 2, 'text-zinc-500')}${t}</div>`;
const newMsg = phone(page(`${glowTop}${head(0)}`) + dock(3) + sheet(`<div class="px-4"><div class="flex justify-between items-center mt-3"><div class="text-[20px] font-black">New message</div>${pillBtn('DONE')}</div>
  <div class="mt-4">${field('Search', 'Search people')}</div>
  <div class="mt-3 rounded-[16px] bg-blue-500/10 border border-blue-500/30 flex items-center gap-3 px-3 h-[58px]"><span class="w-[38px] h-[38px] rounded-full bg-blue-500 flex items-center justify-center">${I('Users', 18, 2.25)}</span><div class="flex-1"><div class="text-[14px] font-bold">New group</div><div class="text-[11px] text-zinc-400">Talk with several people at once</div></div>${I('ChevronRight', 17, 2, 'text-zinc-500')}</div>
  ${label('Frequent', 'mt-5 mb-3 px-1')}<div class="grid grid-cols-4 gap-y-4">${[P.lucia, P.mateo, P.cine, P.sofi].map((p) => `<div class="flex flex-col items-center gap-1.5">${av(p, 52)}<span class="text-[12px]">${first(p)}</span></div>`).join('')}</div>
  ${label('Following', 'mt-6 mb-2 px-1')}<div class="rounded-[16px] bg-white/[.04] border border-white/10 divide-y divide-white/[.06]">${[P.kai, P.tomas, P.ana, P.nora].map((p) => person(p)).join('')}</div></div>`, { top: 110, cls: 'bg-[#0f0f10]' }));
const newGroup = phone(page(`${glowTop}${head(0)}`) + dock(3) + sheet(`<div class="px-4"><div class="flex justify-between items-center mt-3"><div class="text-[20px] font-black flex items-center gap-1.5">${I('ChevronLeft', 22)}New group</div>${pillBtn('CREATE')}</div>
  <div class="mt-4">${field('Pencil', NAME, true)}</div><div class="mt-2.5">${field('Search', 'Search people')}</div>
  <div class="flex gap-1.5 mt-3">${chosen(P.mateo)}${chosen(P.lucia)}${chosen(P.sofi)}</div>
  ${label('Following', 'mt-5 mb-2 px-1')}<div class="rounded-[16px] bg-white/[.04] border border-white/10 divide-y divide-white/[.06]">
  ${person(P.lucia, check(true))}${person(P.mateo, check(true))}${person(P.sofi, check(true))}${person(P.kai, check(false))}
  <div class="opacity-50">${person(P.nora, `<span class="text-[11px] text-zinc-400 flex items-center gap-1">${I('Lock', 11)}No group invites</span>`)}</div>${person(P.tomas, check(false))}</div>
  <div class="mt-3 px-1 text-[11.5px] leading-[16px] text-zinc-500">Each person gets an invitation in their Requests and joins only if they accept it.</div></div>`, { top: 110, cls: 'bg-[#0f0f10]' }));

render(__dirname, {
  '1-list': ['1 · Groups in the list', 'Bluesky has no picture for a group: the app makes it with its people\'s photos. The last message says who wrote it.', [
    col('A · Two photos', 'Two people, one in front of the other. A group is recognised at a glance.', list(pair)),
    col('B · One circle in three', 'Same outline as a person; three people inside.', list(pie)),
    col('C · One photo with a counter', 'The last person to write, and how many people there are.', list(badge, false)),
  ]],
  '2-chat': ['2 · Inside a group', 'Each person\'s bubbles have a ring in their profile\'s colour, as today; the glows are the people who wrote last. Names, notices of the group and replies to a message are new.', [
    col('A · Photo beside, name above', 'Photo next to the last bubble of each person. The time below, as today.', chat('A', pair)),
    col('B · Name inside the bubble', 'No photos: wider bubbles, more messages on screen.', chat('B', pair)),
    col('C · Line on top', 'Photo, name and time in one line; bubbles from the edge.', chat('C', pair)),
  ]],
  '3-group': ['3 · The group itself', 'Tapping the name in the chat\'s header opens this drawer. Tapping a person opens their profile card, as everywhere.', [
    col('Someone adds you', 'It waits in Requests: you are in only after "Join".', requests(pair)),
    col('A group you are in', 'Who is there, mute, report or leave.', member(pair)),
    col('A group of yours', 'Rename, add or remove people, invite link, requests, close it.', owner(pair)),
  ]],
  '4-new': ['4 · Creating a group', 'From the same pen button as today.', [
    col('New message', 'One new row; the rest stays as it is.', newMsg),
    col('New group', 'Name and people. A lock marks who does not take group invites.', newGroup),
  ]],
}, { tag: 'Mockups · group chats · 2026-12-27' });
