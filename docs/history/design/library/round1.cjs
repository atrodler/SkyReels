// Library drawer, round 1 (owner 2026-12-08: "the Library drawer is completely broken, redo it": Saved, Lists,
// Likes, History; Settings-like glass; on top: manage on the left, the tabs in the middle, X on the right).
// What Bluesky really has: Saved = native bookmarks (app.bsky.bookmark.*, private, shared with the official
// app); Likes = getActorLikes (only your own); Lists = getLists (yours) + lists saved/pinned in your
// preferences; History = nothing on Bluesky → kept on this device only.
// Run: node docs/history/design/library/round1.cjs → options-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const T = [
  'linear-gradient(160deg,#0f766e,#5eead4)', 'linear-gradient(160deg,#1e3a8a,#60a5fa)', 'linear-gradient(160deg,#3f6212,#a3e635)',
  'linear-gradient(160deg,#7c2d12,#fb923c)', 'linear-gradient(160deg,#581c87,#c084fc)', 'linear-gradient(160deg,#164e63,#22d3ee)',
  'linear-gradient(160deg,#831843,#f472b6)', 'linear-gradient(160deg,#334155,#cbd5e1)', 'linear-gradient(160deg,#14532d,#4ade80)',
  'linear-gradient(160deg,#713f12,#facc15)', 'linear-gradient(160deg,#312e81,#818cf8)', 'linear-gradient(160deg,#7f1d1d,#f87171)',
];
const FACE = ['radial-gradient(circle at 35% 30%,#fecaca,#ef4444)', 'radial-gradient(circle at 35% 30%,#bbf7d0,#16a34a)', 'radial-gradient(circle at 35% 30%,#ddd6fe,#7c3aed)', 'radial-gradient(circle at 35% 30%,#fde68a,#f59e0b)', 'radial-gradient(circle at 35% 30%,#a5f3fc,#0891b2)'];
const face = (i, s = 18) => `<span class="inline-block rounded-full flex-shrink-0" style="width:${s}px;height:${s}px;background:${FACE[i % 5]}"></span>`;
const TEXTS = ['Hot take: the best camera is the one you forget at home.', 'Thread: how the AT Protocol moves your data between servers', 'Reading list for the long weekend, all free online', 'This bridge at 6am, no filter'];
const PEOPLE = [['Lucía Gómez', 'lucia.bsky.social'], ['Mateo Ruiz', 'mateo.dev'], ['Nora Fields', 'nora.bsky.social'], ['Kenji Sato', 'kenji.photo'], ['Ana Silva', 'ana.bsky.social']];

const TABS = [['Bookmark', 'Saved'], ['Heart', 'Likes'], ['List', 'Lists'], ['History', 'History']];
// The feed behind the sheet, blurred.
const behind = () => `<div class="absolute inset-0" style="background:${T[1]}"></div><div class="absolute inset-0 bg-black/55 backdrop-blur-[6px]"></div>`;
const round = (icon, extra = '') => `<div class="w-9 h-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-300 ${extra}">${I(icon, 17)}</div>`;
const header = (active, manage) => manage
  ? `<div class="flex items-center justify-between h-10">
      <div class="h-8 px-3.5 rounded-full bg-white/10 text-[12px] font-bold flex items-center">Cancel</div>
      <div class="text-center leading-tight"><div class="text-[13px] font-black">${manage.title}</div><div class="text-[10.5px] text-zinc-400">${manage.sub}</div></div>
      <div class="h-8 px-3.5 rounded-full ${manage.allOn ? 'bg-white text-black' : 'bg-white/10'} text-[12px] font-bold flex items-center">${manage.all || 'All'}</div></div>`
  : `<div class="flex items-center justify-between h-10">${round('SquareCheckBig')}
      <div class="flex items-center gap-0.5 p-1 rounded-full bg-white/5 border border-white/10">${TABS.map(([ic, t], i) => i === active
        ? `<div class="h-8 px-3 rounded-full bg-white text-black flex items-center gap-1.5 text-[12.5px] font-bold">${I(ic, 15, 2.5)}${t}</div>`
        : `<div class="w-9 h-8 flex items-center justify-center text-zinc-500">${I(ic, 17)}</div>`).join('')}</div>${round('X')}</div>`;
const sheet = (active, body, { manage, bar, overlay = '' } = {}) => `${behind()}
  <div class="absolute inset-x-0 bottom-0 top-[44px] rounded-t-[35px] bg-[#0a0a0a]/75 backdrop-blur-3xl border-t border-white/10 flex flex-col overflow-hidden">
    <div class="px-3 pt-2.5 pb-2.5 flex-shrink-0"><div class="mx-auto w-10 h-1.5 rounded-full bg-white/20 mb-2.5"></div>${header(active, manage)}</div>
    <div class="flex-1 overflow-hidden px-3 pb-4 flex flex-col gap-2.5">${body}</div>
    ${bar ? `<div class="absolute inset-x-0 bottom-0 px-3 pt-3 pb-4 bg-gradient-to-t from-black via-black/90 to-transparent">${bar}</div>` : ''}
    ${overlay}</div>`;

const note = (icon, text) => `<div class="flex items-center gap-2 px-1 text-[10.5px] text-zinc-500">${I(icon, 12)}<span>${text}</span></div>`;
const check = (on) => `<span class="absolute top-1.5 right-1.5 w-5 h-5 rounded-full border-2 ${on ? 'bg-blue-500 border-blue-500' : 'border-white/80 bg-black/30'} flex items-center justify-center">${on ? I('Check', 11, 4) : ''}</span>`;
// A tile: photo/video, or a text post on glass.
const tile = (i, { sel, video, text, seen } = {}) => text
  ? `<div class="relative rounded-xl overflow-hidden bg-white/[0.07] border border-white/5 p-2 flex flex-col" style="aspect-ratio:3/4">
      <div class="flex items-center gap-1 mb-1">${face(i, 14)}<span class="text-[8.5px] font-bold text-zinc-400 truncate">${PEOPLE[i % 5][0].split(' ')[0]}</span></div>
      <div class="text-[9.5px] leading-snug text-zinc-200 font-medium" style="display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden">${TEXTS[i % 4]}</div>
      ${sel !== undefined ? check(sel) : ''}${sel ? '<div class="absolute inset-0 bg-blue-500/15 ring-2 ring-inset ring-blue-500 rounded-xl"></div>' : ''}</div>`
  : `<div class="relative rounded-xl overflow-hidden" style="aspect-ratio:3/4;background:${T[i % 12]}">
      ${video ? `<span class="absolute top-1.5 left-1.5 text-white drop-shadow">${I('Play', 11, 3)}</span>` : ''}
      <span class="absolute bottom-1 left-1.5 flex items-center gap-1 text-[9px] font-bold drop-shadow">${face(i, 12)}${seen ? seen : PEOPLE[i % 5][0].split(' ')[0]}</span>
      ${sel !== undefined ? check(sel) : ''}${sel ? '<div class="absolute inset-0 bg-blue-500/15 ring-2 ring-inset ring-blue-500 rounded-xl"></div>' : ''}</div>`;
const grid = (items) => `<div class="grid grid-cols-3 gap-1.5">${items.join('')}</div>`;
const label = (t, right = '') => `<div class="flex items-center justify-between px-1 pt-1"><span class="text-[10px] font-black uppercase tracking-widest text-zinc-500">${t}</span>${right}</div>`;
const card = (rows) => `<div class="rounded-xl bg-white/5 border border-white/5 overflow-hidden">${rows.join('<div class="h-px bg-white/5 ml-12"></div>')}</div>`;
// A post as a row (option B).
const postRow = (i, { meta, text, sel } = {}) => `<div class="flex items-center gap-2.5 px-2.5 py-2">
  ${sel !== undefined ? `<span class="w-5 h-5 rounded-full border-2 flex-shrink-0 ${sel ? 'bg-blue-500 border-blue-500' : 'border-white/40'} flex items-center justify-center">${sel ? I('Check', 11, 4) : ''}</span>` : ''}
  <div class="w-11 h-14 rounded-lg flex-shrink-0 ${text ? 'bg-white/[0.07] flex items-center justify-center text-zinc-500' : ''}" style="${text ? '' : `background:${T[i % 12]}`}">${text ? I('TextAlignStart', 16) : ''}</div>
  <div class="flex-1 min-w-0"><div class="flex items-center gap-1.5">${face(i, 14)}<span class="text-[11.5px] font-bold truncate">${PEOPLE[i % 5][0]}</span><span class="text-[10px] text-zinc-500">· ${['2h', '1d', '3d', '1w', '2w'][i % 5]}</span></div>
  <div class="text-[11px] text-zinc-300 leading-snug mt-0.5" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${TEXTS[i % 4]}</div>
  ${meta ? `<div class="text-[9.5px] text-zinc-500 mt-0.5">${meta}</div>` : ''}</div></div>`;
// A list row.
const listRow = (name, kind, n, i, { mine = true, sel, del } = {}) => `<div class="flex items-center gap-2.5 px-2.5 h-[54px]">
  ${del ? `<span class="w-5 h-5 rounded-full bg-red-500 flex items-center justify-center flex-shrink-0">${I('Minus', 12, 4)}</span>` : ''}
  <div class="w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center" style="background:${T[(i + 3) % 12]}">${I(kind === 'Moderation' ? 'ShieldBan' : 'Users', 16)}</div>
  <div class="flex-1 min-w-0"><div class="text-[12.5px] font-bold truncate">${name}</div><div class="text-[10px] text-zinc-500 truncate">${kind} · ${n} people${mine ? '' : ` · by @${PEOPLE[i % 5][1]}`}</div></div>
  ${del ? '' : `<span class="text-white/30">${I('ChevronRight', 14)}</span>`}</div>`;
const myLists = (opts = {}) => [listRow('Photographers I love', 'Curated list', 24, 0, opts), listRow('Buenos Aires news', 'Curated list', 11, 1, opts), listRow('Spam & bots', 'Moderation', 37, 2, opts)];
const savedLists = (opts = {}) => [listRow('Science communicators', 'Curated list', 210, 3, { mine: false, ...opts }), listRow('Indie game devs', 'Curated list', 86, 4, { mine: false, ...opts })];
const newList = `<div class="flex items-center gap-2.5 px-2.5 h-[46px] text-blue-400"><div class="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center">${I('Plus', 17, 2.5)}</div><span class="text-[12.5px] font-bold">New list</span></div>`;
const toggle = (on) => `<span class="w-9 h-[22px] rounded-full ${on ? 'bg-blue-500' : 'bg-white/15'} relative flex-shrink-0"><span class="absolute top-[3px] ${on ? 'right-[3px]' : 'left-[3px]'} w-4 h-4 rounded-full bg-white"></span></span>`;
const historyHead = `<div class="rounded-xl bg-white/5 border border-white/5 flex items-center gap-2.5 px-3 h-[46px]">${I('History', 16, 2, 'text-zinc-400')}<div class="flex-1 leading-tight"><div class="text-[12px] font-bold">Keep history</div><div class="text-[9.5px] text-zinc-500">Only on this phone · last 500 posts</div></div>${toggle(true)}</div>`;
const sortChips = (items, on = 0) => `<div class="flex gap-1.5 px-0.5">${items.map((t, i) => `<span class="h-7 px-3 rounded-full text-[11px] font-bold flex items-center ${i === on ? 'bg-white text-black' : 'bg-white/5 border border-white/10 text-zinc-300'}">${t}</span>`).join('')}</div>`;

// ---- Tabs, option A (tiles) ----
const savedA = () => sheet(0, `${note('Lock', 'Only you see them · also in the Bluesky app')}${sortChips(['All', 'Photos', 'Videos', 'Text'])}
  ${grid([tile(0), tile(1, { video: true }), tile(0, { text: true }), tile(3), tile(1, { text: true }), tile(5, { video: true }), tile(6), tile(7), tile(2, { text: true }), tile(9), tile(10, { video: true }), tile(11)])}`);
const likesA = () => sheet(1, `${sortChips(['All', 'Photos', 'Videos', 'Text'])}
  ${grid([tile(4), tile(2, { video: true }), tile(8), tile(3, { text: true }), tile(6, { video: true }), tile(1), tile(11), tile(0, { text: true }), tile(5), tile(7, { video: true }), tile(9), tile(10)])}`);
const listsA = () => sheet(2, `${label('My lists', '<span class="text-[10px] text-zinc-500">3</span>')}${card([...myLists(), newList])}
  ${label('Saved lists', '<span class="text-[10px] text-zinc-500">2</span>')}${card(savedLists())}
  ${note('Info', 'Curated lists can be pinned as a feed on Home')}`);
const historyA = () => sheet(3, `${historyHead}${label('Today')}${grid([tile(2, { seen: '10:42' }), tile(6, { video: true, seen: '10:40' }), tile(1, { text: true }), tile(8, { seen: '09:15' }), tile(4, { video: true, seen: '09:12' }), tile(3, { seen: '09:10' })])}
  ${label('Yesterday')}${grid([tile(10, { seen: '22:31' }), tile(5, { video: true, seen: '22:30' }), tile(0, { seen: '21:02' })])}`);

// ---- Option B (rows) ----
const savedB = () => sheet(0, `${note('Lock', 'Only you see them · also in the Bluesky app')}${card([0, 1, 2, 3, 4, 5].map(i => postRow(i, { text: i % 3 === 2 })))}`);
const likesB = () => sheet(1, `${sortChips(['All', 'Photos', 'Videos', 'Text'])}${card([4, 2, 8, 3, 6, 1].map(i => postRow(i, { text: i === 3 })))}`);
const listsB = () => sheet(2, `${grid ? '' : ''}<div class="grid grid-cols-2 gap-1.5">${[['Photographers I love', 'Curated', 24, 0], ['Buenos Aires news', 'Curated', 11, 1], ['Spam & bots', 'Moderation', 37, 2]].map(([n, k, c, i]) => `<div class="rounded-xl bg-white/5 border border-white/5 p-2.5"><div class="w-full h-16 rounded-lg mb-2 flex items-center justify-center" style="background:${T[(i + 3) % 12]}">${I(k === 'Moderation' ? 'ShieldBan' : 'Users', 22)}</div><div class="text-[11.5px] font-bold truncate">${n}</div><div class="text-[9.5px] text-zinc-500">${k} · ${c}</div></div>`).join('')}
  <div class="rounded-xl border border-dashed border-blue-400/40 flex flex-col items-center justify-center text-blue-400 gap-1">${I('Plus', 20, 2.5)}<span class="text-[11px] font-bold">New list</span></div></div>
  ${label('Saved lists')}${card(savedLists())}`);
const historyB = () => sheet(3, `${historyHead}${label('Today')}${card([2, 6, 1].map((i, k) => postRow(i, { text: i === 1, meta: `Seen at ${['10:42', '10:40', '09:58'][k]}${k === 1 ? ' · watched 0:48 of 1:10' : ''}` })))}
  ${label('Yesterday')}${card([10, 5].map((i, k) => postRow(i, { meta: `Seen at ${['22:31', '22:30'][k]}` })))}`);

// ---- Manage (works the same in A or B) ----
const redBar = (txt, sub = '') => `<div class="h-11 rounded-2xl bg-red-500 text-white font-bold text-[13px] flex items-center justify-center gap-2 shadow-lg">${txt}</div>${sub ? `<div class="text-center text-[10px] text-zinc-500 mt-1.5">${sub}</div>` : ''}`;
const manageSaved = () => sheet(0, `${grid([tile(0, { sel: true }), tile(1, { video: true, sel: false }), tile(0, { text: true, sel: true }), tile(3, { sel: false }), tile(1, { text: true, sel: false }), tile(5, { video: true, sel: true }), tile(6, { sel: false }), tile(7, { sel: false }), tile(2, { text: true, sel: false }), tile(9, { sel: false })])}`,
  { manage: { title: 'Select', sub: '3 saved posts' }, bar: redBar(`${I('BookmarkX', 17)} Remove 3 from Saved`, 'The posts stay on Bluesky, only your bookmark goes') });
const manageLikes = () => sheet(1, `${grid([tile(4, { sel: true }), tile(2, { video: true, sel: true }), tile(8, { sel: false }), tile(3, { text: true, sel: false }), tile(6, { video: true, sel: false }), tile(1, { sel: true }), tile(11, { sel: false }), tile(0, { text: true, sel: false }), tile(5, { sel: false }), tile(7, { sel: false })])}`,
  { manage: { title: 'Select', sub: '3 liked posts' }, bar: redBar(`${I('HeartOff', 17)} Unlike 3 posts`, 'Their authors will see the like go away') });
const confirm = `<div class="absolute inset-0 bg-black/55 backdrop-blur-[3px]"></div>
  <div class="absolute inset-x-3 bottom-4 rounded-[26px] bg-[#161616]/95 border border-white/10 p-4 flex flex-col items-center text-center gap-2">
    <div class="w-11 h-11 rounded-full bg-red-500/15 text-red-400 flex items-center justify-center">${I('Trash2', 20)}</div>
    <div class="text-[15px] font-black">Delete “Spam &amp; bots”?</div>
    <div class="text-[11.5px] text-zinc-400 leading-snug">The list is erased from your profile for everyone. Its 37 people are not blocked or muted any more by it.</div>
    <div class="w-full h-11 mt-1 rounded-2xl bg-red-500 font-bold text-[13px] flex items-center justify-center">Delete list</div>
    <div class="w-full h-10 rounded-2xl bg-white/10 font-bold text-[13px] flex items-center justify-center">Keep it</div></div>`;
const manageLists = () => sheet(2, `${label('My lists · delete')}${card(myLists({ del: true }))}${label('Saved lists · stop saving')}${card(savedLists({ del: true }))}`,
  { manage: { title: 'Edit lists', sub: 'Tap − to remove' }, overlay: confirm });
const manageHistory = () => sheet(3, `${label('Today')}${grid([tile(2, { seen: '10:42', sel: true }), tile(6, { video: true, seen: '10:40', sel: true }), tile(1, { text: true, sel: false }), tile(8, { seen: '09:15', sel: false }), tile(4, { video: true, seen: '09:12', sel: false }), tile(3, { seen: '09:10', sel: false })])}${label('Yesterday')}${grid([tile(10, { seen: '22:31', sel: false }), tile(5, { video: true, seen: '22:30', sel: false })])}`,
  { manage: { title: 'Select', sub: '2 posts' }, bar: `<div class="flex gap-2"><div class="flex-1 h-11 rounded-2xl bg-white/10 font-bold text-[12.5px] flex items-center justify-center">Clear all history</div><div class="flex-1 h-11 rounded-2xl bg-red-500 font-bold text-[12.5px] flex items-center justify-center">Remove 2</div></div><div class="text-center text-[10px] text-zinc-500 mt-1.5">Only from this phone</div>` });

const phone = (inner, l) => `<div><div class="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1.5">${l}</div>
  <div class="relative w-[330px] h-[690px] rounded-[34px] overflow-hidden bg-black border border-white/10 text-white">${inner}</div></div>`;
const ROWS = [
  ['A · Tiles', 'Saved, Likes and History as a grid of rounded tiles (like Explore); text posts as small glass cards with their first lines. Lists as Settings-style rows.', [[savedA, 'Saved'], [likesA, 'Likes'], [listsA, 'Lists'], [historyA, 'History']]],
  ['B · Rows', 'Each post as a row: picture, author, time and its first two lines — easier to recognise text posts and links. Lists as cards.', [[savedB, 'Saved'], [likesB, 'Likes'], [listsB, 'Lists'], [historyB, 'History']]],
  ['Manage (the button on the left)', 'Each tab removes something different, and says it: Saved → only your bookmark goes; Likes → unlike; Lists → your own lists are deleted from your profile (asks first), saved ones are just un-saved; History → only from this phone, or clear it all.', [[manageSaved, 'Saved · remove bookmarks'], [manageLikes, 'Likes · unlike'], [manageLists, 'Lists · delete (asks)'], [manageHistory, 'History · remove / clear']]],
];
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8"><div class="text-[26px] font-black">Library · round 1</div>
<div class="text-[14px] text-zinc-400 mt-1 mb-7 max-w-[1300px]">One glass sheet like Settings. Top: manage (left) · Saved / Likes / Lists / History (middle, only the active one named, the pill slides like the profile tabs) · close (right). Saved = Bluesky’s own bookmarks (private, the same as in the Bluesky app). Likes = your likes. Lists = yours + the ones you saved. History = kept only on this phone (Bluesky doesn’t keep one), last 500 posts, can be switched off.</div>
${ROWS.map(([t, n, ph]) => `<div class="mb-10"><div class="text-[19px] font-black">${t}</div><div class="text-[12.5px] text-zinc-400 mt-1 mb-3 max-w-[1300px]">${n}</div>
<div class="flex gap-[24px]">${ph.map(([f, l]) => phone(f(), l)).join('')}</div></div>`).join('')}</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1460, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-1.png'), fullPage: true });
  await browser.close();
  console.log('ok');
})();
