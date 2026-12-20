// Profile links (Bluesky's app.bsky.actor.link, owner 2026-12-20): three ways to show them on a profile, and the
// Edit Profile drawer. Run: node docs/history/design/profile-links/options-1.cjs
const K = require('../../../design/kit.cjs');
const { I, P, av, scene, topBar, glassBtn, bell, dock, page, phone, col, render } = K;

// The profile header as in docs/design/profile/final.cjs.
const glow = (p, scenes = ['aurora', 'city', 'snow']) => `<div class="absolute inset-x-0 top-0 h-[420px] overflow-hidden" style="filter:blur(30px) saturate(1.5)">
  <div class="absolute -left-10 -top-10 w-[260px] h-[230px] rounded-full opacity-80" style="background:radial-gradient(circle at 30% 25%,${p.g[0]},${p.g[1]})"></div>
  <div class="absolute right-[-40px] top-[-30px] w-[250px] h-[190px] rounded-full overflow-hidden opacity-70">${scene(scenes[0], 250, 190)}</div>
  <div class="absolute left-[90px] top-[120px] w-[230px] h-[170px] rounded-full overflow-hidden opacity-60">${scene(scenes[1], 230, 170)}</div></div>
  <div class="absolute inset-x-0 top-[200px] h-[220px] bg-gradient-to-b from-transparent via-black/60 to-black"></div>`;
const handlePill = (p) => `<span class="h-[26px] px-2.5 rounded-full bg-black/50 backdrop-blur border border-white/10 text-[12px] font-bold flex items-center gap-1.5">${p.handle}<span class="w-[18px] h-[15px] rounded-[5px] bg-blue-600 flex items-center justify-center">${I('Check', 10, 3)}</span></span>`;
const stat = (n, l) => `<div class="flex-1 flex flex-col items-center justify-center border-r border-white/10 last:border-0"><span class="text-[14px] font-black leading-tight">${n}</span><span class="text-[8px] uppercase font-bold text-gray-500">${l}</span></div>`;
const round = (ic, cls = 'bg-white/10 border border-white/15') => `<span class="w-[34px] h-[34px] rounded-full ${cls} flex items-center justify-center flex-shrink-0">${I(ic, 15)}</span>`;
const header = (p, extra, { links = true } = {}) => `<div class="absolute inset-x-[25px] top-[64px] z-10"><div class="flex items-stretch gap-4"><div class="flex-1 min-w-0 flex flex-col gap-2">
  <div class="text-[22px] font-black leading-6 tracking-tight truncate">${p.name}</div>
  <div class="flex items-stretch bg-zinc-900/70 backdrop-blur-md rounded-xl border border-white/15 h-12 overflow-hidden">${stat('412', 'Posts')}${stat('18.2K', 'Followers')}${stat('380', 'Following')}</div></div>
  <div class="w-[80px] h-[80px] rounded-full p-[2px] bg-gradient-to-tr from-white/20 to-white/5 border border-white/10 self-end">${av(p, 74)}</div></div>
  <div class="flex items-center gap-2 mt-2.5">${round('MessageCircle')}<span class="flex-1 h-[34px] rounded-full bg-white text-black text-[13px] font-bold flex items-center justify-center">Follow</span>${links ? round('Link') : ''}${round('Share2')}</div>
  <div class="text-[12.5px] text-zinc-300 mt-2.5 leading-[17px]">Night skies, long exposures. Prints in my links. <span class="text-blue-400">#astrophotography</span></div>${extra}</div>`;
const tile = (sc) => `<div class="relative h-[164px] rounded-[12px] overflow-hidden">${scene(sc, 124, 164)}<div class="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent"></div><span class="absolute bottom-1.5 left-1.5 text-[10px] font-bold flex items-center gap-1">${I('Heart', 10)}345</span></div>`;
const grid = (top) => `<div class="absolute inset-x-[6px] top-[${top}px] grid grid-cols-3 gap-[4px]">${['aurora', 'city', 'snow', 'ocean', 'forest', 'sunset', 'desert', 'coffee', 'aurora'].map(tile).join('')}</div>`;
const shell = (inner) => phone(page(`${glow(P.kai)}${topBar(handlePill(P.kai), { left: `<div class="flex gap-2">${glassBtn(I('Menu', 20))}${glassBtn(I('ChevronLeft', 20))}</div>`, right: `<div class="flex gap-2">${glassBtn(I('Ellipsis', 19))}${bell()}</div>` })}${inner}`) + dock(0));

// The links (invented for the drawing). The site's icon is the one Bluesky stores with each link.
const LINKS = [
  { title: 'Print shop', url: 'kaiprints.com', icon: ['#f59e0b', 'K'] },
  { title: 'Newsletter', url: 'kai.substack.com', icon: ['#ff6719', 'S'] },
  { title: 'Ko-fi', url: 'ko-fi.com/kainight', icon: ['#29abe0', '☕'], pay: true },
  { title: 'Instagram', url: 'instagram.com/kai.night', icon: ['#d6249f', '◎'] },
];
const fav = (l, s = 16) => `<span class="rounded-[5px] flex items-center justify-center text-white font-black flex-shrink-0" style="width:${s}px;height:${s}px;background:${l.icon[0]};font-size:${Math.round(s * 0.6)}px">${l.icon[1]}</span>`;
const chip = (l) => l.pay
  ? `<span class="h-[30px] pl-1.5 pr-3 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[12px] font-bold flex items-center gap-1.5 flex-shrink-0">${fav(l, 18)}${l.title}</span>`
  : `<span class="h-[30px] pl-1.5 pr-3 rounded-full bg-white/10 border border-white/15 text-[12px] font-bold flex items-center gap-1.5 flex-shrink-0">${fav(l, 18)}${l.title}</span>`;

// A · chips under the bio, a row that scrolls sideways.
const optA = shell(header(P.kai, `<div class="flex gap-1.5 mt-2.5 -mr-[25px] overflow-hidden">${LINKS.map(chip).join('')}</div>`, { links: true }) + grid(318));

// B · a single line under the bio: the first link, "+3 more" opens the Links drawer.
const optB = shell(header(P.kai, `<div class="flex items-center gap-1.5 mt-2 text-[12.5px] font-bold">${I('Link', 13, 2.25, 'text-zinc-400')}<span class="text-blue-400">kaiprints.com</span><span class="text-zinc-500 font-semibold">· +3 more</span></div>`, { links: true }) + grid(304));

// C · nothing new on the profile: the Links drawer gets them first.
const drawerRow = (l) => `<div class="flex items-center gap-3 px-3 h-[56px] rounded-[14px] ${l.pay ? 'bg-emerald-500/10 border border-emerald-400/30' : 'bg-white/[.04] border border-white/10'}">${fav(l, 30)}<div class="flex-1 min-w-0"><div class="text-[14px] font-bold ${l.pay ? 'text-emerald-300' : ''}">${l.title}</div><div class="text-[11.5px] text-zinc-500 truncate">${l.url}</div></div>${I('ArrowUpRight', 16, 2, 'text-zinc-500')}</div>`;
const sectionTitle = (t, n, cls) => `<div class="flex items-center gap-2 mb-2 text-[10px] font-black tracking-[.16em] uppercase ${cls}">${t}<span class="text-zinc-600">${n}</span></div>`;
const optC = shell(header(P.kai, '') + grid(286) + `<div class="absolute inset-0 bg-black/55 z-40"></div>
  <div class="absolute inset-x-0 bottom-0 rounded-t-[28px] bg-[#0f0f10]/95 backdrop-blur-2xl border-t border-white/10 z-50 px-4 pt-2 pb-6">
  <div class="mx-auto w-10 h-1.5 rounded-full bg-white/20 mb-3"></div>
  <div class="flex items-center justify-between h-[40px] mb-3"><div class="text-[18px] font-black">Links</div><span class="h-[30px] px-3.5 rounded-full bg-white text-black text-[12px] font-black uppercase flex items-center">Done</span></div>
  ${sectionTitle('Profile links', 4, 'text-white')}<div class="space-y-2">${LINKS.map(drawerRow).join('')}</div>
  <div class="mt-5">${sectionTitle('Pinned · from the description', 1, 'text-amber-400')}</div>
  <div class="flex items-center gap-3 px-3 h-[50px] rounded-[14px] bg-amber-500/10 border border-amber-400/30"><span class="w-[30px] h-[30px] rounded-lg bg-white/[.06] flex items-center justify-center text-zinc-300">${I('Hash', 15)}</span><div class="flex-1 text-[14px] font-bold">#astrophotography</div><span class="text-[10px] font-bold text-zinc-500">Hashtag</span></div>
  <div class="mt-5">${sectionTitle('From recent posts', 2, 'text-sky-400')}</div>
  <div class="flex items-center gap-3 px-3 h-[50px] rounded-[14px] bg-white/[.04] border border-white/10"><span class="w-[30px] h-[30px] rounded-lg bg-white/[.06] flex items-center justify-center text-sky-400">${I('Newspaper', 15)}</span><div class="flex-1 text-[14px] font-bold">astronomy.com/news/…</div><span class="text-[10px] font-bold text-zinc-500">Link</span></div></div>`);

// The Edit Profile drawer: the links section in Bluesky's way (up to 10, a title each, drag to reorder).
const field = (ic, label, value, cls = '') => `<div class="space-y-1.5 ${cls}"><div class="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">${label}</div><div class="bg-white/5 border border-white/5 rounded-xl px-4 flex items-center gap-3 min-h-[50px] py-3">${I(ic, 16, 2, 'text-gray-500 flex-shrink-0 self-start mt-0.5')}<div class="text-sm text-gray-200 leading-relaxed">${value}</div></div></div>`;
const editRow = (l) => `<div class="flex items-center gap-2"><span class="text-zinc-600 w-4 flex justify-center">${I('GripVertical', 16)}</span>
  <div class="flex-1 min-w-0 bg-white/5 border border-white/5 rounded-xl px-3 h-[54px] flex items-center gap-3">${fav(l, 26)}<div class="flex-1 min-w-0"><div class="text-[13.5px] font-bold">${l.title}</div><div class="text-[11px] text-zinc-500 truncate">${l.url}</div></div>${I('Pencil', 15, 2, 'text-zinc-500')}</div>
  <span class="w-[44px] h-[54px] rounded-xl bg-white/5 border border-white/5 flex items-center justify-center text-gray-500">${I('Trash', 17)}</span></div>`;
const editor = (inner) => `<div class="absolute inset-0 bg-black/60 z-40"></div><div class="absolute inset-x-0 bottom-0 top-[70px] rounded-t-[35px] bg-[#0a0a0a]/95 border-t border-white/10 z-50 flex flex-col">
  <div class="absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 bg-white/20 rounded-full"></div>
  <div class="h-[60px] flex justify-between items-center px-5 border-b border-white/5 relative"><span class="text-white/70 text-[15px] font-medium">Cancel</span><span class="absolute left-1/2 -translate-x-1/2 text-sm font-bold uppercase tracking-wider">Edit Profile</span><span class="bg-white text-black text-[14px] font-bold px-5 py-1.5 rounded-full">Save</span></div>
  <div class="p-6 flex flex-col gap-5">${inner}</div></div>`;
const top = `<div class="flex items-start gap-5"><div class="flex flex-col items-center gap-2 pt-1"><div class="w-20 h-20 rounded-full p-[2px] bg-gradient-to-tr from-white/20 to-white/5 border border-white/10">${av(P.kai, 74)}</div><span class="text-[10px] font-bold text-blue-400">Edit photo</span></div>
  ${field('User', 'Display Name', `<b>${P.kai.name}</b>`, 'flex-1')}</div>${field('Edit', 'Description', 'Night skies, long exposures. Prints in my links. #astrophotography')}`;
const linksHead = (n) => `<div class="flex items-center justify-between"><div class="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Links (${n}/10)</div><span class="text-[10px] font-bold text-gray-600">Drag to reorder</span></div>`;
const edit = phone(page(`${scene('aurora')}${editor(`${top}<div class="space-y-2">${linksHead(4)}${LINKS.map(editRow).join('')}
  <div class="h-[50px] rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center gap-2 text-blue-400 text-[13.5px] font-bold">${I('Plus', 18)}Add link</div></div>`)}`));
// Adding (or editing) one: its address and an optional title.
const add = phone(page(`${scene('aurora')}${editor(`${top}<div class="space-y-2">${linksHead(4)}${LINKS.slice(0, 2).map(editRow).join('')}
  <div class="rounded-2xl border border-blue-500/40 bg-blue-500/[.06] p-3 space-y-2">
    <div class="bg-white/5 border border-blue-500/50 rounded-xl px-3 h-[48px] flex items-center gap-3">${I('Link', 16, 2, 'text-gray-500')}<span class="text-sm text-white">https://vimeo.com/kainight</span></div>
    <div class="bg-white/5 border border-white/5 rounded-xl px-3 h-[48px] flex items-center gap-3">${I('Type', 16, 2, 'text-gray-500')}<span class="text-sm text-gray-500">Title (optional): vimeo.com</span></div>
    <div class="flex gap-2"><span class="flex-1 h-[40px] rounded-xl bg-white/5 border border-white/10 text-[13px] font-bold flex items-center justify-center text-zinc-300">Cancel</span><span class="flex-1 h-[40px] rounded-xl bg-white text-black text-[13px] font-bold flex items-center justify-center">Add</span></div></div></div>`)}`));

render(__dirname, {
  'options-1': ['Profile links: on the profile', "Bluesky's own profile links (up to 10, each with a title and the site's icon; payment sites in green, as in Bluesky). Tapping one opens it outside the app; a long press shows the whole address. All three also list them first in the Links drawer.", [
    col('A · Chips under the bio', 'Every link as a small chip (icon + title), the row scrolls sideways. Ko-fi / Patreon green.', optA),
    col('B · One line under the bio', 'Only the first link and "+3 more"; the rest in the Links drawer (the 🔗 button).', optB),
    col('C · Only in the Links drawer', 'The profile stays as it is; the 🔗 button opens the drawer with "Profile links" first.', optC),
  ]],
  'edit-1': ['Profile links: Edit Profile', 'The links section becomes Bluesky\'s: up to 10 (today 3, added to the description), each with an optional title; drag to reorder, the bin removes one. The description is no longer touched.', [
    col('The links', 'Each link with its icon, title and address; ✎ edits it.', edit),
    col('Adding one', 'The address, then a title (empty: the site\'s name). Add saves it in the list.', add),
  ]],
}, { tag: 'Options · round 1 (2026-12-20)' });
