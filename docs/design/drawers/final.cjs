// Final design: the drawers — Comments, Share, Report, Library (docs/specs/drawers.md). Run: node docs/design/drawers/final.cjs
const K = require('../kit.cjs');
const { I, P, av, scene, topBar, homePill, dock, page, phone, col, render, verified } = K;

const behind = (sc = 'sunset') => page(`${scene(sc)}${topBar(homePill('Photos'))}`) + dock(0);
const dim = '<div class="absolute inset-0 bg-black/55 z-40"></div>';
const drawer = (top, inner, bg = 'bg-[#121212]/95') => `${dim}<div class="absolute inset-x-0 bottom-0 top-[${top}px] rounded-t-[28px] ${bg} backdrop-blur-2xl border-t border-white/10 z-50 overflow-hidden flex flex-col">
  <div class="w-10 h-1 rounded-full bg-white/25 mx-auto mt-2.5 flex-shrink-0"></div>${inner}</div>`;

// Comments: author tag, likes, replies, the input bar with the composer's media / GIF / emoji buttons.
const handle = (p, author) => `<span class="h-[18px] px-2 rounded-full bg-white/10 text-[10.5px] font-bold flex items-center">${p.handle}</span>${verified.replace('w-[22px] h-[18px]', 'w-[18px] h-[15px]').replace('-ml-2.5', '-ml-2')}${author ? '<span class="h-[15px] px-1.5 rounded bg-blue-500/20 text-blue-300 text-[8.5px] font-black tracking-wide flex items-center">AUTHOR</span>' : ''}`;
const comment = (p, t, time, likes, { author = false, replies = 0, liked = false, indent = false, pic = '' } = {}) => `<div class="flex gap-2.5 px-4 py-2.5 ${indent ? 'pl-[52px]' : ''}">${av(p, indent ? 24 : 30)}
  <div class="flex-1 min-w-0"><div class="flex items-center gap-1.5">${handle(p, author)}<span class="text-[10px] text-zinc-500">${time}</span>
  <span class="ml-auto flex items-center gap-3 text-zinc-500 text-[10px] font-bold"><span class="flex items-center gap-1 ${liked ? 'text-pink-500' : ''}">${likes}${I('Heart', 13, 2, '', liked ? { fill: 'currentColor' } : {})}</span>${I('MessageCircle', 13)}${I('Ellipsis', 13)}</span></div>
  <div class="text-[13px] leading-[18px] mt-1 text-zinc-100">${t}</div>${pic ? `<div class="relative mt-2 w-[150px] h-[110px] rounded-xl overflow-hidden">${scene(pic, 150, 110)}</div>` : ''}
  ${replies ? `<div class="text-[11px] font-bold text-blue-400 mt-1.5 flex items-center gap-1">${I('CornerDownRight', 12)}${replies} ${replies === 1 ? "reply" : "replies"}</div>` : ''}</div></div>`;
const inputBar = `<div class="mt-auto border-t border-white/10 px-3 py-2.5 flex items-center gap-2.5"><span class="text-blue-400">${I('ImagePlus', 21)}</span><span class="h-[20px] px-1.5 rounded-md border-2 border-emerald-400 text-emerald-400 text-[9px] font-black flex items-center">GIF</span><span class="text-yellow-400">${I('Smile', 21)}</span>
  <span class="flex-1 h-[40px] rounded-full bg-white/[.06] border border-white/10 px-4 flex items-center text-[14px] text-zinc-500">Join the discussion…</span><span class="w-9 h-9 rounded-full bg-white/10 text-zinc-500 flex items-center justify-center">${I('Send', 16)}</span></div>`;
const comments = phone(behind() + drawer(200, `<div class="flex items-center px-4 pt-3 pb-2"><span class="text-[11px] font-black tracking-[.2em] text-zinc-300">COMMENTS</span><span class="ml-2 text-[10px] mono px-1.5 py-0.5 rounded bg-white/10 text-zinc-400">48</span>
  <span class="ml-auto flex gap-2"><span class="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">${I('ChevronUp', 16)}</span><span class="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">${I('X', 16)}</span></span></div>
  <div class="flex-1 overflow-hidden">${comment(P.nora, 'Gracias a todos! La subida es de 3 h desde el puesto de guardaparques.', '1h', 86, { author: true, replies: 4 })}
  ${comment(P.lucia, 'Qué colores!! ¿Es sin filtro?', '1h', 12, { liked: true })}${comment(P.nora, 'Nada de filtro, solo bajé un poco las luces 🙌', '58m', 9, { author: true, indent: true })}
  ${comment(P.kai, 'Estuve ahí el año pasado, así se veía a la mañana:', '40m', 31, { pic: 'snow', replies: 1 })}${comment(P.tomas, 'Guardado para el verano 🏔️', '12m', 2)}</div>${inputBar}`));

// Share: the post, search people, then copy link / share to / QR, and a message.
const person = (p, n) => `<div class="flex flex-col items-center gap-1.5 w-[64px]">${av(p, 50)}<span class="text-[11px] text-zinc-300 truncate w-full text-center">${n}</span></div>`;
const shareRow = (ic, t, sub) => `<div class="flex items-center gap-3 px-3.5 h-[54px]"><span class="w-9 h-9 rounded-xl bg-white/[.06] border border-white/10 flex items-center justify-center">${I(ic, 17)}</span><div class="min-w-0"><div class="text-[14px] font-bold">${t}</div><div class="text-[11px] text-zinc-500 truncate">${sub}</div></div></div>`;
const share = phone(behind() + drawer(330, `<div class="px-3 pt-3 space-y-2.5 flex-1 flex flex-col">
  <div class="rounded-[16px] bg-white/[.05] border border-white/10 p-2.5 flex items-center gap-3"><div class="relative w-11 h-11 rounded-lg overflow-hidden">${scene('sunset', 44, 44)}</div><div class="min-w-0"><div class="text-[13px] font-bold">${P.nora.name} <span class="text-zinc-500 font-normal">@${P.nora.handle}</span></div><div class="text-[12px] text-zinc-400 truncate">Última luz sobre la sierra. Subimos a las 6 y valió…</div></div></div>
  <div class="rounded-[16px] bg-white/[.04] border border-white/10 p-3"><div class="h-[38px] rounded-[12px] bg-black/30 border border-white/10 flex items-center gap-2 px-3 text-[14px] text-zinc-500">${I('Search', 15)}Search people</div>
    <div class="flex justify-between mt-3 px-1">${person(P.lucia, 'Lucía')}${person(P.mateo, 'Mateo')}${person(P.sofi, 'Sofi')}${person(P.tomas, 'Tomás')}${person(P.ana, 'Ana')}</div></div>
  <div class="rounded-[16px] bg-white/[.04] border border-white/10">${shareRow('Link', 'Copy link', 'bsky.app/profile/nora.walks.social/post/3lc…')}</div>
  <div class="flex gap-2.5"><div class="flex-1 rounded-[16px] bg-white/[.04] border border-white/10">${shareRow('Upload', 'Share to…', 'Other apps')}</div><div class="flex-1 rounded-[16px] bg-white/[.04] border border-white/10">${shareRow('QrCode', 'QR code', 'Show it to scan')}</div></div>
  <div class="flex gap-2.5 pb-3 mt-auto"><span class="flex-1 h-[44px] rounded-[14px] bg-white/[.04] border border-white/10 px-3.5 flex items-center text-[14px] text-zinc-500">Add a message…</span><span class="h-[44px] px-4 rounded-[14px] bg-white/10 text-zinc-300 text-[14px] font-bold flex items-center gap-2">${I('Send', 15)}Send</span></div></div>`));

// Report: four steps, the first open.
const reason = (ic, t, s) => `<div class="flex items-center gap-3 px-3 py-[6px]"><span class="w-8 h-8 rounded-full bg-white/[.06] flex items-center justify-center text-zinc-300">${I(ic, 15)}</span><div class="flex-1"><div class="text-[14px] font-bold leading-tight">${t}</div><div class="text-[11px] text-zinc-500">${s}</div></div>${I('ChevronRight', 14, 2, 'text-zinc-600')}</div>`;
const step = (n, t, on) => `<div class="flex items-center gap-2.5 px-1 h-[30px]"><span class="w-5 h-5 rounded-full text-[10px] font-black flex items-center justify-center ${on ? 'bg-blue-500' : 'bg-white/10 text-zinc-500'}">${n}</span><span class="text-[14px] font-bold ${on ? '' : 'text-zinc-500'}">${t}</span></div>`;
const report = phone(behind() + drawer(150, `<div class="px-4 pt-3 flex-1 flex flex-col"><div class="flex justify-between items-center"><span class="text-[17px] font-bold">Report post</span><span class="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center">${I('X', 14)}</span></div>
  <div class="mt-3 rounded-[14px] bg-white/[.05] border border-white/10 p-2.5 flex items-center gap-2.5">${av(P.nora, 28)}<div class="min-w-0"><div class="text-[10.5px] text-zinc-500 font-bold">${P.nora.name}</div><div class="text-[12.5px] truncate">Última luz sobre la sierra. Subimos a las 6 y valió la…</div></div></div>
  <div class="mt-2">${step(1, 'Why should this post be reviewed?', true)}</div>
  <div class="mt-1 rounded-[16px] bg-white/[.04] border border-white/10 divide-y divide-white/[.06]">${reason('TriangleAlert', 'Misleading', 'Spam or other inauthentic behavior or deception')}${reason('EyeOff', 'Adult content', 'Unlabeled, abusive, or non-consensual adult content')}${reason('MessageSquareWarning', 'Harassment or hate', 'Abusive or discriminatory behavior')}${reason('Swords', 'Violence', 'Violent or threatening content')}${reason('Baby', 'Child safety', 'Harming or endangering minors')}${reason('HeartCrack', 'Self-harm or dangerous behaviors', 'Harmful or high-risk activities')}${reason('ShieldAlert', 'Breaking site rules', 'Banned activities or security violations')}${reason('Ellipsis', 'Other', 'An issue not included in these options')}</div>
  <div class="mt-1.5">${step(2, 'Select a reason', false)}${step(3, 'Select moderation service', false)}${step(4, 'Submit report', false)}</div></div>`));

// Library: Saved / Likes / Lists / History in one drawer.
const libHead = (active) => {
  const t = [['Bookmark', 'Saved'], ['Heart', 'Likes'], ['List', 'Lists'], ['History', 'History']];
  return `<div class="flex items-center gap-2 px-3 pt-3"><span class="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">${I('SquareCheck', 17)}</span><div class="flex-1 flex justify-center"><div class="h-[42px] rounded-full bg-black/40 border border-white/10 flex items-center p-1 gap-0.5">
  ${t.map(([ic, n], i) => i === active ? `<span class="h-[34px] px-3 rounded-full bg-white text-black text-[13px] font-bold flex items-center gap-1.5">${I(ic, 15, 2.25)}${n}</span>` : `<span class="w-[34px] h-[34px] flex items-center justify-center text-zinc-400">${I(ic, 16)}</span>`).join('')}</div></div>
  <span class="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">${I('X', 17)}</span></div>`;
};
const libTile = (sc, p) => `<div class="relative h-[156px] rounded-[12px] overflow-hidden">${scene(sc, 118, 156)}<div class="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/70 to-transparent"></div><span class="absolute bottom-1.5 left-1.5 flex items-center gap-1 text-[9.5px] font-bold">${av(p, 13)}${p.name.split(' ')[0]}</span></div>`;
const kinds = `<div class="absolute bottom-3 left-1/2 -translate-x-1/2 h-[42px] rounded-full bg-black/60 backdrop-blur-xl border border-white/10 flex items-center p-1 text-[13px] font-bold"><span class="h-[34px] px-3.5 rounded-full bg-white text-black flex items-center">All</span><span class="px-3.5">Photos</span><span class="px-3.5">Videos</span><span class="px-3.5">Text</span></div>`;
const saved = phone(behind('forest') + drawer(64, `${libHead(0)}<div class="px-4 mt-3 text-[11.5px] text-zinc-500 flex items-center gap-1.5">${I('Lock', 12)}Only you see them · also in the Bluesky app</div>
  <div class="grid grid-cols-3 gap-1.5 px-3 mt-2.5">${libTile('sunset', P.nora)}${libTile('aurora', P.kai)}${libTile('city', P.mateo)}${libTile('ocean', P.sofi)}${libTile('desert', P.ana)}${libTile('snow', P.tomas)}</div>${kinds}`, 'bg-[#0e1414]/95'));
const listRow = (ic, c, t, s) => `<div class="flex items-center gap-3 px-3 h-[56px]"><span class="w-9 h-9 rounded-xl ${c} flex items-center justify-center">${I(ic, 16)}</span><div class="flex-1"><div class="text-[14px] font-bold">${t}</div><div class="text-[11px] text-zinc-500">${s}</div></div>${I('ChevronRight', 14, 2, 'text-zinc-600')}</div>`;
const lists = phone(behind('forest') + drawer(64, `${libHead(2)}<div class="px-4 mt-4 flex justify-between text-[10px] font-black tracking-[.18em] text-zinc-500"><span>MY LISTS</span><span>2</span></div>
  <div class="mx-3 mt-2 rounded-[16px] bg-white/[.04] border border-white/10 divide-y divide-white/[.06]">${listRow('Users', 'bg-blue-500/15 text-blue-300', 'Photographers I love', 'Curated list · 12 people')}${listRow('ShieldBan', 'bg-red-500/15 text-red-300', 'Spam and bots', 'Moderation list · 31 people')}
  <div class="flex items-center gap-3 px-3 h-[50px] text-blue-400 text-[14px] font-bold"><span class="w-9 h-9 rounded-xl bg-blue-500/10 flex items-center justify-center">${I('Plus', 17)}</span>New list</div></div>
  <div class="px-4 mt-5 flex justify-between text-[10px] font-black tracking-[.18em] text-zinc-500"><span>SAVED LISTS</span><span>1</span></div>
  <div class="mx-3 mt-2 rounded-[16px] bg-white/[.04] border border-white/10">${listRow('Users', 'bg-blue-500/15 text-blue-300', 'Science communicators', 'Curated list · 48 people · by @kai.photo')}</div>`, 'bg-[#0e1414]/95'));
const hist = (sc, p, t, when) => `<div class="mx-3 mt-2 rounded-[16px] bg-white/[.04] border border-white/10 p-2.5 flex gap-3"><div class="relative w-[46px] h-[60px] rounded-lg overflow-hidden flex-shrink-0">${scene(sc, 46, 60)}</div><div class="min-w-0"><div class="flex items-center gap-1.5 text-[12.5px] font-bold">${av(p, 15)}${p.name}</div><div class="text-[12px] text-zinc-300 leading-[16px] mt-0.5 line-clamp-2">${t}</div><div class="text-[10.5px] text-zinc-500 mt-0.5">Seen at ${when}</div></div></div>`;
const history = phone(behind('forest') + drawer(64, `${libHead(3)}<div class="mx-3 mt-3 rounded-[16px] bg-white/[.04] border border-white/10 px-3 h-[50px] flex items-center gap-3">${I('History', 17, 2, 'text-zinc-400')}<div class="flex-1"><div class="text-[13px] font-bold">Keep history</div><div class="text-[10.5px] text-zinc-500">Only on this device · last 500 posts</div></div>${K.toggle(true)}</div>
  <div class="px-4 mt-4 text-[10px] font-black tracking-[.18em] text-zinc-500">TODAY</div>${hist('sunset', P.nora, 'Última luz sobre la sierra. Subimos a las 6 y valió la pena cada paso 🌄', '12:40 PM')}${hist('city', P.kai, 'Night walk through the old town, 4K. Sound on 🔊', '12:38 PM')}
  <div class="px-4 mt-4 text-[10px] font-black tracking-[.18em] text-zinc-500">YESTERDAY</div>${hist('ocean', P.sofi, 'Tres días en la costa. Desliza → para ver las otras dos.', '9:12 PM')}${hist('forest', P.tomas, '2/4 · El sendero sigue por el bosque hasta el refugio.', '8:05 PM')}`, 'bg-[#0e1414]/95'));

render(__dirname, {
  drawers: ['Drawers: comments, share and report', 'Drawers slide up over a dimmed screen with a grab handle; back, Escape, the X or dragging down close them.', [
    col('Comments', 'AUTHOR tag, likes, replies (← goes up a level), the input with media, GIF and emoji.', comments),
    col('Share', 'The post, people to send it to, Copy link, Share to…, QR code, a message.', share),
    col('Report', 'Four steps: why, a reason, the moderation service, send.', report),
  ]],
  library: ['Library', 'Saved, Likes, Lists and History in one drawer (from the side menu). Saved posts are Bluesky\'s own bookmarks; History stays on this device.', [
    col('Saved', 'Only you see them; filter by kind at the bottom.', saved),
    col('Lists', 'My lists (curated, moderation), New list, saved lists.', lists),
    col('History', 'Keep history switch; posts by day with when they were seen.', history),
  ]],
});
