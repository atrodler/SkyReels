// Notifications panel, round 1 (owner 2026-12-10: "¿cómo mejorarías el área de notificaciones?").
// Today's panel + three directions. Only things Bluesky really gives us (listNotifications
// reasons, reasonSubject → the post, author.viewer.following, isRead, indexedAt).
// Run: node docs/history/design/notifications/round1.cjs → options-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const W = 300, H = 640;
const PH = ['linear-gradient(160deg,#7c2d12,#fb923c 55%,#fde68a)', 'linear-gradient(170deg,#082f49,#0ea5e9 60%,#e0f2fe)', 'linear-gradient(140deg,#052e16,#16a34a 55%,#d9f99d)', 'linear-gradient(130deg,#4c1d95,#db2777 50%,#facc15)', 'linear-gradient(150deg,#1e1b4b,#6366f1 60%,#c7d2fe)'];
const AVC = ['#f472b6,#be185d', '#fbbf24,#b45309', '#34d399,#047857', '#60a5fa,#1d4ed8', '#a78bfa,#6d28d9', '#f87171,#b91c1c', '#2dd4bf,#0f766e', '#e5e7eb,#6b7280'];
const av = (i, s = 40, ring = '#050505') => `<span class="rounded-full flex-shrink-0 inline-block" style="width:${s}px;height:${s}px;background:radial-gradient(circle at 35% 30%,${AVC[i % AVC.length]});box-shadow:0 0 0 2px ${ring}"></span>`;
const stack = (ids, s = 26) => `<span class="flex">${ids.map((i, k) => `<span style="margin-left:${k ? -8 : 0}px;z-index:${10 - k}" class="relative">${av(i, s)}</span>`).join('')}</span>`;
const BADGE = { like: ['bg-red-500', 'Heart'], follow: ['bg-blue-500', 'UserPlus'], reply: ['bg-green-500', 'MessageCircle'], repost: ['bg-purple-500', 'Repeat2'], quote: ['bg-yellow-500', 'Quote'], mention: ['bg-sky-500', 'AtSign'], pack: ['bg-teal-500', 'Package'] };
const badge = (k, s = 18) => `<span class="absolute -bottom-0.5 -right-0.5 rounded-full flex items-center justify-center border-2 border-[#050505] ${BADGE[k][0]}" style="width:${s}px;height:${s}px">${I(BADGE[k][1], s / 2, 2.5, 'text-white')}</span>`;
const typeIcon = (k) => `<span class="w-8 flex justify-end flex-shrink-0 pt-0.5"><span class="${BADGE[k][0].replace('bg-', 'text-').replace('-500', '-400')}">${I(BADGE[k][1], 20, 2.2)}</span></span>`;
const thumb = (i, s = 40) => `<span class="rounded-lg flex-shrink-0 border border-white/10" style="width:${s}px;height:${s}px;background:${PH[i]}"></span>`;
const dot = '<span class="w-2 h-2 rounded-full bg-blue-500 flex-shrink-0"></span>';
const behind = `<div class="absolute inset-0" style="background:linear-gradient(180deg,#3b0764,#7e22ce 40%,#1e1b4b)"></div><div class="absolute inset-0 bg-black/40 backdrop-blur-[2px]"></div>`;
const panel = (inner) => `<div class="absolute inset-0 bg-[#050505]/90 backdrop-blur-3xl flex flex-col">${inner}</div>
  <span class="absolute top-[7px] right-3 w-10 h-10 rounded-full bg-white/10 border border-white/10 flex items-center justify-center">${I('X', 18)}</span>`;
const head = (extra = '', count = 6) => `<div class="flex items-center gap-2.5 px-4 pt-[7px] h-[47px] flex-shrink-0"><span class="text-lg font-black tracking-tight">Notifications</span>${count ? `<span class="bg-red-500 text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none">${count}</span>` : ''}<span class="flex-1"></span>${extra}<span class="w-10"></span></div>`;
const gear = `<span class="w-9 h-9 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-300 mr-2">${I('Settings2', 16)}</span>`;
const pills = (xs, on = 0) => `<div class="flex gap-1.5 px-4 pb-2.5 border-b border-white/5 flex-shrink-0 overflow-hidden">${xs.map((x, i) => `<span class="px-3 py-1.5 rounded-full text-[10.5px] font-bold whitespace-nowrap border ${i === on ? 'bg-white text-black border-white' : 'bg-white/5 text-gray-400 border-white/5'}">${x}</span>`).join('')}</div>`;
const day = (t) => `<div class="px-4 pt-3 pb-1.5 text-[10px] font-black uppercase tracking-[0.15em] text-zinc-500">${t}</div>`;
const list = (html) => `<div class="flex-1 overflow-hidden">${html}</div>`;
const b = (t) => `<b class="text-white font-bold">${t}</b>`;
const time = (t) => `<span class="text-zinc-500 text-[10px] whitespace-nowrap">${t}</span>`;
const snip = (t) => `<div class="text-[11.5px] text-zinc-500 leading-snug mt-0.5 truncate">${t}</div>`;
const btn = (t, solid = true) => `<span class="h-7 px-3 rounded-full text-[10.5px] font-bold flex items-center flex-shrink-0 ${solid ? 'bg-white text-black' : 'bg-white/10 border border-white/15 text-white'}">${t}</span>`;
const actions = `<div class="flex items-center gap-5 mt-2 text-zinc-400">${I('MessageCircle', 15)}${I('Repeat2', 16)}${I('Heart', 15)}<span class="text-[10.5px] font-bold text-blue-400 ml-auto">Open thread</span></div>`;

// --- Today: a reproduction of the current panel.
const cur = (i, k, name, what, t, img, unread) => `<div class="flex items-center px-4 py-3 border-b border-white/5 ${unread ? 'bg-blue-500/5' : ''}"><span class="relative mr-3">${av(i, 44)}${badge(k)}</span>
  <div class="flex-1 min-w-0"><div class="flex items-center gap-1.5 mb-0.5"><span class="text-[13px] font-bold truncate">${name}</span><span class="ml-auto">${time(t)}</span></div><p class="text-[12px] text-gray-300 leading-snug">${what}</p></div>${img === undefined ? '' : `<span class="ml-3">${thumb(img)}</span>`}</div>`;
const p0 = panel(head() + pills(['All', 'Mentions', 'Replies', 'Likes', 'Follows']) + list(
  cur(0, 'like', '@ana.bsky.social', 'liked your post', '2m', undefined, 1) + cur(1, 'like', '@leo.bsky.social', 'liked your post', '3m', undefined, 1) + cur(2, 'like', '@mika.bsky.social', 'liked your post', '5m', undefined, 1)
  + cur(3, 'reply', '@sam.bsky.social', 'replied: <span class="text-white">"Where was this taken? The light is unreal"</span>', '12m', undefined, 1) + cur(4, 'follow', '@jules.bsky.social', 'followed you', '1h', undefined, 1)
  + cur(5, 'follow', '@noor.bsky.social', 'followed you', '1h', undefined, 1) + cur(6, 'repost', '@ravi.bsky.social', 'reposted your post', '3h') + cur(1, 'like', '@leo.bsky.social', 'liked your post', '5h') + cur(7, 'follow', '@pat.bsky.social', 'followed you', '1d')));

// --- A: grouped list (like Bluesky's own app, in our style).
const grp = (k, ids, text, t, { img, sn, unread, follow } = {}) => `<div class="flex gap-2.5 px-4 py-2.5 border-b border-white/5 ${unread ? 'bg-blue-500/[0.06]' : ''}">${typeIcon(k)}
  <div class="flex-1 min-w-0"><div class="flex items-center gap-2">${stack(ids)}<span class="flex-1"></span>${unread ? dot : ''}</div>
  <div class="text-[12px] text-zinc-300 leading-snug mt-1.5">${text} ${time(t)}</div>${sn ? snip(sn) : ''}${follow ? `<div class="mt-2 flex gap-1.5">${follow}</div>` : ''}</div>${img === undefined ? '' : thumb(img, 44)}</div>`;
const replyRow = (i, k, name, verb, txt, t, unread) => `<div class="flex gap-2.5 px-4 py-2.5 border-b border-white/5 ${unread ? 'bg-blue-500/[0.06]' : ''}"><span class="relative self-start">${av(i, 36)}${badge(k, 16)}</span>
  <div class="flex-1 min-w-0"><div class="flex items-center gap-1.5 text-[12px]">${b(name)}<span class="text-zinc-400">${verb}</span><span class="flex-1"></span>${time(t)}${unread ? dot : ''}</div>
  <div class="text-[12.5px] text-white leading-snug mt-0.5">${txt}</div>${actions}</div></div>`;
const pA = panel(head(gear) + pills(['All', 'Mentions', 'Replies', 'Likes', 'Reposts', 'Follows']) + list(
  day('New') + grp('like', [0, 1, 2, 3, 4], `${b('Ana')}, ${b('Leo')} and ${b('5 others')} liked your post`, '2m', { img: 0, sn: 'Morning fog over the harbour, shot on the way to…', unread: 1 })
  + replyRow(3, 'reply', 'Sam', 'replied', 'Where was this taken? The light is unreal', '12m', 1)
  + grp('follow', [4, 5], `${b('Jules')} and ${b('Noor')} followed you`, '1h', { unread: 1, follow: btn('Follow back') + btn('View all', false) })
  + day('Earlier') + grp('repost', [6], `${b('Ravi')} reposted your post`, '3h', { img: 3, sn: 'Golden hour from the pier' })
  + grp('like', [1, 7], `${b('Leo')} and ${b('Pat')} liked your reply`, '5h', { sn: '“Expose for the highlights, fog fools the meter.”' })));

// --- B: two tabs. Conversations (replies, mentions, quotes) and Activity (likes, reposts, follows).
const tabs = (on) => `<div class="flex mx-4 mb-2.5 p-1 rounded-full bg-white/[0.06] border border-white/10 flex-shrink-0">${[['Conversations', 2], ['Activity', 9]].map(([t, n], i) => `<span class="flex-1 h-8 rounded-full text-[11.5px] font-bold flex items-center justify-center gap-1.5 ${i === on ? 'bg-white text-black' : 'text-zinc-400'}">${t}<span class="text-[9.5px] px-1.5 py-px rounded-full ${i === on ? 'bg-black/10' : 'bg-red-500 text-white'}">${n}</span></span>`).join('')}</div>`;
const conv = (i, k, name, verb, txt, t, { unread, mine, img } = {}) => `<div class="mx-3 mb-2 rounded-2xl border border-white/10 ${unread ? 'bg-blue-500/[0.07]' : 'bg-white/[0.03]'} p-3">
  <div class="flex items-center gap-2"><span class="relative">${av(i, 30)}${badge(k, 15)}</span><div class="min-w-0 flex-1 text-[11.5px] leading-tight">${b(name)} <span class="text-zinc-400">${verb}</span><div>${time(t)}</div></div>${unread ? dot : ''}</div>
  <div class="text-[13px] text-white leading-snug mt-2">${txt}</div>
  ${mine ? `<div class="mt-2 flex items-center gap-2 rounded-xl bg-white/[0.04] border border-white/[0.07] p-1.5">${img === undefined ? '' : thumb(img, 30)}<span class="text-[10.5px] text-zinc-500 truncate">${mine}</span></div>` : ''}${actions}</div>`;
const pB1 = panel(head(gear, 11) + tabs(0) + list(`<div class="pt-1">`
  + conv(3, 'reply', 'Sam', 'replied to your post', 'Where was this taken? The light is unreal', '12m', { unread: 1, mine: 'Morning fog over the harbour, shot on the way…', img: 0 })
  + conv(5, 'quote', 'Noor', 'quoted your post', 'This is exactly the mood I want for my next series 😍', '40m', { unread: 1, mine: 'Golden hour from the pier', img: 3 })
  + conv(2, 'mention', 'Mika', 'mentioned you', '@you you should enter this photo contest!', '1d') + '</div>'));
const act = (img, title, rows, unread) => `<div class="mx-3 mb-2 rounded-2xl border border-white/10 ${unread ? 'bg-blue-500/[0.07]' : 'bg-white/[0.03]'} p-3 flex gap-3">${thumb(img, 52)}
  <div class="flex-1 min-w-0"><div class="text-[12px] text-white font-semibold truncate">${title}</div>${rows.map(([k, ids, t]) => `<div class="flex items-center gap-2 mt-1.5"><span class="${BADGE[k][0].replace('bg-', 'text-').replace('-500', '-400')}">${I(BADGE[k][1], 13, 2.5)}</span>${stack(ids, 20)}<span class="text-[10.5px] text-zinc-400 truncate">${t}</span></div>`).join('')}</div>${unread ? dot : ''}</div>`;
const pB2 = panel(head(gear, 11) + tabs(1) + list(`<div class="pt-1">`
  + act(0, 'Morning fog over the harbour', [['like', [0, 1, 2], '+7 likes · 2m'], ['repost', [6], '+1 repost · 3h']], 1)
  + `<div class="mx-3 mb-2 rounded-2xl border border-white/10 bg-blue-500/[0.07] p-3"><div class="flex items-center gap-2"><span class="text-blue-400">${I('UserPlus', 15, 2.5)}</span><span class="text-[12px] font-semibold flex-1">2 new followers</span>${time('1h')}${dot}</div>
     ${[[4, 'Jules', '@jules.bsky.social', 'Follow back'], [5, 'Noor', '@noor.bsky.social', 'Following']].map(([i, n, h, f]) => `<div class="flex items-center gap-2.5 mt-2.5">${av(i, 32)}<div class="flex-1 min-w-0 leading-tight"><div class="text-[12px] font-bold">${n}</div><div class="text-[10.5px] text-zinc-500 truncate">${h}</div></div>${btn(f, f === 'Follow back')}</div>`).join('')}</div>`
  + act(3, 'Golden hour from the pier', [['like', [1, 7], '+2 likes · 5h']])
  + act(4, 'A short thread on shooting in fog', [['like', [2, 3, 0], '+12 likes · 1d'], ['repost', [5, 1], '+2 reposts · 1d']]) + '</div>'));

// --- C: one tap on a group → who, in a secondary drawer (the post three-dots style).
const sheetC = `<div class="absolute inset-0 bg-black/60 backdrop-blur-sm"></div><div class="absolute inset-x-0 bottom-0 rounded-t-[35px] bg-[#0a0a0a]/80 backdrop-blur-3xl border-t border-white/10 pb-4">
  <div class="flex justify-center pt-3 pb-2"><span class="w-10 h-1 rounded-full bg-white/20"></span></div>
  <div class="flex items-center gap-3 px-4 pb-3 border-b border-white/[0.06]">${thumb(0, 44)}<div class="flex-1 min-w-0"><div class="text-[13px] font-bold">7 likes</div><div class="text-[11px] text-zinc-500 truncate">Morning fog over the harbour, shot on the way…</div></div>${btn('Open post', false)}</div>
  ${[[0, 'Ana', '@ana.bsky.social', 'Follow back', '2m'], [1, 'Leo', '@leo.bsky.social', 'Following', '3m'], [2, 'Mika', '@mika.bsky.social', 'Follow', '5m'], [3, 'Sam', '@sam.bsky.social', 'Following', '9m'], [4, 'Jules', '@jules.bsky.social', 'Follow', '20m']].map(([i, n, h, f, t]) => `<div class="flex items-center gap-2.5 px-4 py-2">${av(i, 36, '#0a0a0a')}<div class="flex-1 min-w-0 leading-tight"><div class="text-[12.5px] font-bold">${n} <span class="font-normal">${time(t)}</span></div><div class="text-[10.5px] text-zinc-500 truncate">${h}</div></div>${btn(f, f !== 'Following')}</div>`).join('')}</div>`;
const pC = pA + sheetC;

// --- D: notification settings in one tap (the gear): the same preferences Settings already saves.
const sw = (on) => `<span class="w-9 h-5 rounded-full ${on ? 'bg-blue-500' : 'bg-white/15'} relative flex-shrink-0"><span class="absolute top-0.5 ${on ? 'right-0.5' : 'left-0.5'} w-4 h-4 rounded-full bg-white"></span></span>`;
const sheetD = `<div class="absolute inset-0 bg-black/60 backdrop-blur-sm"></div><div class="absolute inset-x-0 bottom-0 rounded-t-[35px] bg-[#0a0a0a]/80 backdrop-blur-3xl border-t border-white/10 pb-4">
  <div class="flex justify-center pt-3 pb-2"><span class="w-10 h-1 rounded-full bg-white/20"></span></div>
  <div class="px-4 pb-2 text-[14px] font-bold">Notify me about</div>
  <div class="mx-3 rounded-2xl bg-white/[0.04] border border-white/[0.07] divide-y divide-white/[0.06]">${[['Heart', 'Likes', 'Everyone', 1], ['Repeat2', 'Reposts', 'Everyone', 1], ['UserPlus', 'New followers', 'Everyone', 1], ['MessageCircle', 'Replies', 'Everyone', 1], ['AtSign', 'Mentions', 'People I follow', 1], ['Quote', 'Quotes', 'Everyone', 1], ['Package', 'Starter pack joins', 'Off', 0]].map(([ic, t, s, on]) => `<div class="flex items-center gap-3 px-3 h-[42px]"><span class="text-zinc-400">${I(ic, 16)}</span><span class="text-[12.5px] flex-1">${t}</span><span class="text-[10.5px] text-zinc-500">${s}</span>${sw(on)}</div>`).join('')}</div>
  <div class="mx-3 mt-2 rounded-2xl bg-white/[0.04] border border-white/[0.07] flex items-center gap-3 px-3 h-[42px]"><span class="text-zinc-400">${I('Settings', 16)}</span><span class="text-[12.5px] flex-1">All notification settings</span>${I('ChevronRight', 15, 2, 'text-zinc-500')}</div></div>`;
const pD = pA + sheetD;

const phone = (inner, label, sub = '') => `<div style="width:${W}px"><div class="text-[10.5px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[10.5px] text-zinc-500 mb-2 leading-tight h-[42px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;
const note = (t) => `<div class="text-[12.5px] text-zinc-400 leading-relaxed max-w-[1250px] mt-1">${t}</div>`;
const row = (xs) => `<div class="flex gap-6 mt-4 items-start">${xs.join('')}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1340px]"><div class="text-[26px] font-black">Notifications · round 1</div>
${note('Fixes for all options: mentions and starter-pack joins today show up as “followed you” (wrong type); the post picture never appears; “Mentions” only shows quotes. All options: “New” / “Earlier” sections, a blue dot on unread items, a gear for the notification settings, and the text of your post that was liked or reposted. Everything shown is real Bluesky data.')}
${row([phone(p0, 'Today', 'One row per like, follow, repost: 3 likes on the same post = 3 rows. No picture of the post'), phone(pA, 'A · Grouped list', 'Likes / reposts of the same post in one row with the people stacked. Replies show the text with reply / repost / like right there. “Follow back” on follows'), phone(pB1, 'B · Two tabs: Conversations', 'What people said to you (replies, quotes, mentions) as small cards with your post underneath'), phone(pB2, 'B · Two tabs: Activity', 'One card per post of yours with what it got (+7 likes, +1 repost); new followers together with “Follow back”')])}
${row([phone(pC, 'Tap on a group (A or B)', 'Who liked it, with a follow button for each one, and “Open post”. Same style as the post three-dots drawer'), phone(pD, 'The gear', 'What to be notified about, in one tap: the same settings Settings already saves on Bluesky')])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-1.png'), fullPage: true });
  await browser.close();
})();
