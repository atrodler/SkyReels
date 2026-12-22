// Final design: the profile, the profile card and the user's tabs (docs/specs/profile.md). Run: node docs/design/profile/final.cjs
const K = require('../kit.cjs');
const { I, P, av, scene, topBar, glassBtn, bell, dock, page, sheet, phone, col, render, verified } = K;

// Glow "G2": the photo and the first three pictures of the grid, blurred into four soft patches, 420 px tall.
const glow = (p, scenes = ['snow', 'sunset', 'ocean']) => `<div class="absolute inset-x-0 top-0 h-[420px] overflow-hidden" style="filter:blur(30px) saturate(1.5)">
  <div class="absolute -left-10 -top-10 w-[260px] h-[230px] rounded-full opacity-80" style="background:radial-gradient(circle at 30% 25%,${p.g[0]},${p.g[1]})"></div>
  <div class="absolute right-[-40px] top-[-30px] w-[250px] h-[190px] rounded-full overflow-hidden opacity-70">${scene(scenes[0], 250, 190)}</div>
  <div class="absolute left-[90px] top-[120px] w-[230px] h-[170px] rounded-full overflow-hidden opacity-60">${scene(scenes[1], 230, 170)}</div>
  <div class="absolute left-[-30px] top-[220px] w-[200px] h-[150px] rounded-full overflow-hidden opacity-50">${scene(scenes[2], 200, 150)}</div></div>
  <div class="absolute inset-x-0 top-[200px] h-[220px] bg-gradient-to-b from-transparent via-black/60 to-black"></div>`;
const handlePill = (p) => `<span class="h-[26px] px-2.5 rounded-full bg-black/50 backdrop-blur border border-white/10 text-[12px] font-bold flex items-center gap-1.5">${p.handle}<span class="w-[18px] h-[15px] rounded-[5px] bg-blue-600 flex items-center justify-center">${I('Check', 10, 3)}</span></span>`;
const stat = (n, l) => `<div class="flex-1 flex flex-col items-center justify-center border-r border-white/10 last:border-0"><span class="text-[14px] font-black leading-tight">${n}</span><span class="text-[8px] uppercase font-bold text-gray-500">${l}</span></div>`;
const summary = (p, n, buttons, bio) => `<div class="absolute inset-x-[25px] top-[64px] z-10"><div class="flex items-stretch gap-4"><div class="flex-1 min-w-0 flex flex-col gap-2">
  <div class="text-[22px] font-black leading-6 tracking-tight truncate">${p.name}</div>
  <div class="flex items-stretch bg-zinc-900/70 backdrop-blur-md rounded-xl border border-white/15 h-12 overflow-hidden">${stat(n[0], 'Posts')}${stat(n[1], 'Followers')}${stat(n[2], 'Following')}</div></div>
  <div class="w-[80px] h-[80px] rounded-full p-[2px] bg-gradient-to-tr from-white/20 to-white/5 border border-white/10 self-end">${av(p, 74)}</div></div>
  <div class="flex items-center gap-2 mt-2.5">${buttons}</div><div class="text-[12.5px] text-zinc-300 mt-2.5 leading-[17px]">${bio}</div></div>`;
const round = (ic, cls = 'bg-white/10 border border-white/15') => `<span class="w-[34px] h-[34px] rounded-full ${cls} flex items-center justify-center flex-shrink-0">${I(ic, 15)}</span>`;
const tile = (sc, likes, extra = '') => `<div class="relative h-[164px] rounded-[12px] overflow-hidden">${scene(sc, 124, 164)}<div class="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent"></div><span class="absolute bottom-1.5 left-1.5 text-[10px] font-bold flex items-center gap-1">${I('Heart', 10)}${likes}</span>${extra}</div>`;
const paper = (t, likes, accent = '#0e7490') => `<div class="relative h-[164px] rounded-[12px] overflow-hidden text-[#141414] p-2.5" style="background:linear-gradient(160deg,#fbf8f1,#ece6d9)"><div class="text-[26px] leading-[18px] font-black" style="color:${accent}">“</div><div class="text-[13px] font-extrabold leading-[16px] mt-0.5">${t}</div><span class="absolute bottom-1.5 left-2 text-[10px] font-bold flex items-center gap-1 text-black/60">${I('Heart', 10)}${likes}</span></div>`;
const badge = (ic, n, pos = 'top-1.5 right-1.5') => `<span class="absolute ${pos} h-[18px] px-1.5 rounded-full bg-black/55 text-[9px] font-bold flex items-center gap-1">${I(ic, 9)}${n}</span>`;
const pin = `<span class="absolute top-1.5 left-1.5 w-[18px] h-[18px] rounded-full bg-black/55 flex items-center justify-center">${I('Pin', 10)}</span>`;
const grid = (top) => `<div class="absolute inset-x-[6px] top-[${top}px] grid grid-cols-3 gap-[4px]">${tile('snow', '2.1K', pin)}${tile('sunset', '1.2K', badge('Copy', 3))}${tile('ocean', '640')}
  ${paper('La mejor cámara es la que llevás encima. Siempre.', '402')}${tile('forest', '211', badge('MessagesSquare', 4, 'bottom-1.5 right-1.5'))}${tile('city', '3.8K', `<span class="absolute top-1.5 right-1.5 w-[18px] h-[18px] rounded-full bg-black/55 flex items-center justify-center">${I('Play', 9, 2, '', { fill: '#fff' })}</span>`)}
  ${tile('desert', '96')}${tile('aurora', '980')}${tile('coffee', '57')}</div>`;
const tabs = (active = 0) => {
  const t = [['Grid3x3', 'Posts'], ['Repeat', 'Reposts'], ['MessageCircle', 'Replies'], ['Image', 'Media'], ['Clapperboard', 'Videos'], ['Hash', 'Feeds'], ['List', 'Lists'], ['Package', 'Starter packs']];
  return `<div class="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 h-[42px] rounded-full bg-black/60 backdrop-blur-xl border border-white/10 flex items-center p-1 gap-0.5 shadow-[0_8px_30px_rgba(0,0,0,.6)]">
  ${t.map(([ic, n], i) => i === active ? `<span class="h-[34px] px-3 rounded-full bg-white text-black text-[13px] font-bold flex items-center gap-1.5">${I(ic, 15, 2.25)}${n || ''}</span>` : `<span class="w-[30px] h-[34px] flex items-center justify-center text-zinc-300">${I(ic, 15)}</span>`).join('')}</div>`;
};
// Profile links (option A, owner 2026-12-20): chips under the bio, payment pages green.
const chip = (ic, t, pay) => `<span class="h-[28px] px-2.5 rounded-full ${pay ? 'bg-emerald-500/15 border border-emerald-400/30 text-emerald-200' : 'bg-white/10 border border-white/15 text-white'} text-[12px] font-bold flex items-center gap-1.5 flex-shrink-0">${I(ic, 13)}${t}</span>`;
const linkChips = (list) => `<div class="flex gap-1.5 mt-2.5 overflow-hidden">${list.map(([ic, t, pay]) => chip(ic, t, pay)).join('')}</div>`;
const top = (p, right) => topBar(handlePill(p), { right: `<div class="flex gap-2">${right}${bell()}</div>` });

const mine = phone(page(`${glow(P.me)}${top(P.me, glassBtn(I('Ellipsis', 19)))}
  ${summary(P.me, ['128', '2,904', '311'], `<span class="flex-1 h-[34px] rounded-full bg-white/10 border border-white/15 text-[13px] font-bold flex items-center justify-center">Edit profile</span>${round('Share2')}`, 'Fotos de caminatas y ciudades de noche 🌄 Buenos Aires · <span class="text-blue-400">lenaortiz.com</span>')}
  ${grid(286)}${tabs(0)}`) + dock(4));

const theirs = phone(page(`${glow(P.kai, ['aurora', 'city', 'snow'])}${topBar(handlePill(P.kai), { left: `<div class="flex gap-2">${glassBtn(I('Menu', 20))}${glassBtn(I('ChevronLeft', 20))}</div>`, right: `<div class="flex gap-2">${glassBtn(I('Ellipsis', 19))}${bell()}</div>` })}
  ${summary(P.kai, ['412', '18.2K', '380'], `${round('MessageCircle')}<span class="flex-1 h-[34px] rounded-full bg-white text-black text-[13px] font-bold flex items-center justify-center">Follow back</span>${round('Share2')}`, 'Night skies, long exposures. Prints in my links. <span class="text-blue-400">#astrophotography</span>' + linkChips([['Link', 'Prints shop'], ['Heart', 'ko-fi.com', true], ['Link', 'kaimorel.com']]))}
  ${grid(306)}${tabs(0)}`) + dock(0));

// The profile card: a tap on someone's photo or @handle anywhere.
const cardStat = (n, l) => `<div class="flex-1 flex flex-col items-center justify-center border-r border-white/10 last:border-0"><span class="text-[14px] font-black">${n}</span><span class="text-[8px] uppercase font-bold text-gray-500">${l}</span></div>`;
const userCard = phone(page(`${scene('aurora')}${topBar('<span></span>')}${sheet(`<div class="px-4 pt-4 pb-5">
  <div class="flex items-stretch gap-4"><div class="flex-1 min-w-0 flex flex-col gap-2"><div class="text-[22px] font-black tracking-tight">${P.kai.name}</div>
  <div class="flex items-stretch bg-zinc-900/70 rounded-xl border border-white/15 h-12">${cardStat('412', 'Posts')}${cardStat('18.2K', 'Followers')}${cardStat('380', 'Following')}</div></div>
  <div class="w-[80px] h-[80px] rounded-full p-[2px] bg-gradient-to-tr from-white/20 to-white/5 border border-white/10 self-end">${av(P.kai, 74)}</div></div>
  <div class="flex items-center gap-2 mt-2.5">${round('MessageCircle')}<span class="flex-1 h-[34px] rounded-full bg-white text-black text-[13px] font-bold flex items-center justify-center">Follow</span>${round('Share2')}${round('Ellipsis')}</div>
  <div class="text-[12.5px] text-zinc-300 mt-2.5">Night skies, long exposures. Prints in my links.</div>
  <div class="mt-3 rounded-2xl bg-white/[.03] border border-white/[.08] divide-y divide-white/[.06]">
    <div class="flex items-center gap-3 px-3 h-[56px]"><span class="flex flex-shrink-0">${[P.lucia, P.mateo, P.sofi].map((p, i) => `<span class="rounded-full ring-2 ring-[#0f0f10] flex" style="${i ? 'margin-left:-8px' : ''}">${av(p, 28)}</span>`).join('')}</span><div class="flex-1 min-w-0"><div class="text-[9px] font-bold text-gray-500 uppercase tracking-wide">Followed by</div><div class="text-[12px] text-zinc-400 truncate mt-0.5"><b class="text-white">Lucía</b>, <b class="text-white">Mateo</b> and 12 more you follow</div></div><span class="text-zinc-600">${I('ChevronRight', 15)}</span></div>
    <div class="flex divide-x divide-white/[.06]">${[['Apr 2023', 'Joined'], ['5', 'Posts / week'], ['3h ago', 'Last post']].map(([v, l]) => `<div class="flex-1 flex flex-col items-center justify-center h-[48px]"><span class="text-[12.5px] font-bold">${v}</span><span class="text-[8px] uppercase font-bold text-gray-500 mt-0.5">${l}</span></div>`).join('')}</div></div></div>`)}`) + dock(0));

// Replies tab and the Followers drawer.
const reply = (to, parent, t, sc, likes) => `<div class="px-4 py-3 border-b border-white/[.06]"><div class="flex gap-2.5 items-start">${av(to, 26)}<div class="min-w-0 text-[12px] leading-[16px]"><span class="font-bold text-zinc-300">${to.name}</span> <span class="text-zinc-400 line-clamp-2">${parent}</span></div></div>
  <div class="flex gap-2.5 items-start mt-2 pl-[36px]"><div class="flex-1 min-w-0 text-[13.5px] leading-snug">${t}</div>${sc ? `<div class="relative w-[46px] h-[46px] rounded-lg overflow-hidden flex-shrink-0">${scene(sc, 46, 46)}</div>` : ''}<span class="flex items-center gap-1 text-zinc-600 text-[9.5px] font-black">${I('Heart', 13)}${likes}</span></div></div>`;
const replies = phone(page(`${glow(P.me)}${top(P.me, glassBtn(I('Ellipsis', 19)))}
  <div class="absolute inset-x-0 top-[60px] bottom-0 bg-black/40">${reply(P.kai, 'Primera noche de aurora en la Patagonia. 30 segundos de exposición, ISO 3200.', '¿Qué lente usaste? Se ve increíble el detalle de las estrellas.', '', 4)}${reply(P.nora, 'Volvimos al mirador del refugio, la vista es otra cosa en invierno.', '¡Yo hice esa misma subida en marzo! Así quedó:', 'snow', 12)}${reply(P.mateo, '¿Alguien va a la feria de San Telmo el domingo?', 'Yo voy temprano, te aviso si veo algo 📷', '', 1)}${reply(P.ana, 'Nueva ilustración: la ciudad de noche desde mi ventana.', 'Me encanta la paleta, parece una foto de larga exposición.', '', 7)}</div>
  ${tabs(2)}`) + dock(4));
const frow = (p, btn) => `<div class="flex items-center gap-3 px-3 h-[58px]">${av(p, 40)}<div class="flex-1 min-w-0"><div class="text-[14px] font-bold">${p.name}</div><div class="text-[11px] text-blue-400">@${p.handle}</div></div>${btn}</div>`;
const fb = (t) => t === 'Following' ? '<span class="h-[30px] px-3.5 rounded-full bg-white/10 border border-white/15 text-[12px] font-bold flex items-center">Following</span>' : `<span class="h-[30px] px-3.5 rounded-full bg-white text-black text-[12px] font-bold flex items-center">${t}</span>`;
const followers = phone(page(`${glow(P.me)}${top(P.me, glassBtn(I('Ellipsis', 19)))}<div class="absolute inset-0 bg-black/55 z-40"></div>
  <div class="absolute inset-x-0 bottom-0 top-[150px] rounded-t-[28px] bg-[#0f0f10]/95 backdrop-blur-2xl border-t border-white/10 z-50 flex flex-col">
  <div class="px-4 pt-2"><div class="mx-auto w-10 h-1.5 rounded-full bg-white/20 mb-3"></div>
  <div class="flex items-center justify-between gap-3 h-[40px]"><div><div class="text-[18px] font-black leading-tight">Followers</div><div class="text-[11.5px] text-gray-500 leading-tight">2,904 people follow @${P.me.handle}</div></div><span class="h-[30px] px-3.5 rounded-full bg-white text-black text-[12px] font-black uppercase tracking-wide flex items-center">Done</span></div>
  <div class="mt-3 h-[40px] rounded-[12px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-3.5 text-[14px] text-gray-500">${I('Search', 15)}Search</div></div>
  <div class="px-4 pt-4"><div class="rounded-[16px] bg-white/[.04] border border-white/10 divide-y divide-white/[.06]">${frow(P.lucia, fb('Following'))}${frow(P.mateo, fb('Following'))}${frow(P.kai, fb('Follow back'))}${frow(P.sofi, fb('Follow back'))}${frow(P.tomas, fb('Follow back'))}${frow(P.galeria, fb('Follow back'))}</div></div></div>`) + dock(4));

render(__dirname, {
  profile: ['Profile', 'A glow from the photo (fixed 420 px) behind the name, the numbers and the photo; Edit profile / Follow; the bio; the grid (pinned first, carousel and thread badges, text posts as paper cards); the eight tabs in the bar above the dock.', [
    col('My profile', '@handle pill on top, ⋯, Edit profile and Share.', mine),
    col('Someone else', '← back, Message, Follow, Share. "Follow back" when they already follow you. Their Bluesky profile links as chips under the bio (payment pages green).', theirs),
    col('Profile card', 'A tap on someone: the card, with who I know that follows them.', userCard),
  ]],
  'profile-2': ['Profile: tabs and people', 'Each tab keeps the same bar (the chosen one white, with its name). Followers / Following open as a drawer, people you follow first.', [
    col('Replies tab', 'What I answered (their name first, two lines), then my reply, its picture and likes.', replies),
    col('Followers', 'A title, search, people you follow first; the list in a rounded box.', followers),
  ]],
});
