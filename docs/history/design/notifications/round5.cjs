// Notifications panel, round 5 (owner 2026-12-11): list A, icon filters, the drawer by kind
// (newest first inside each kind, scrolls), reposts reachable, new = background only. Width, opening, close button and bell unchanged. Only things Bluesky really gives us (listNotifications
// reasons, reasonSubject → the post, author.viewer.following, isRead, indexedAt).
// Run: node docs/history/design/notifications/round5.cjs → options-3.png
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

const col = (k) => BADGE[k][0].replace('bg-', 'text-').replace('-500', '-400');
const ic = (k, s = 13) => `<span class="${col(k)} flex-shrink-0">${I(BADGE[k][1], s, 2.5)}</span>`;
const hd = head('', 7);
const sec = (t) => `<div class="px-4 pt-2 pb-1 text-[9.5px] font-black uppercase tracking-[0.15em] text-zinc-500">${t}</div>`;
const N = (n) => `<span class="ml-0.5 px-1 rounded-[5px] bg-blue-500 text-white text-[8.5px] font-black leading-[13px]">+${n}</span>`;
const tile = (t, s = 44) => `<span class="rounded-lg flex-shrink-0 border border-white/10 bg-white/[0.06] p-1 text-[6.5px] leading-[8px] text-zinc-300 overflow-hidden" style="width:${s}px;height:${s}px">${t}</span>`;
const itile = (k, s = 44) => `<span class="rounded-lg flex-shrink-0 border border-white/10 bg-white/[0.06] flex items-center justify-center" style="width:${s}px;height:${s}px">${ic(k, 20)}</span>`;
const L = (x) => typeof x === 'number' ? thumb(x, 44) : x;
// faces on the right: always the same place, 3 at most + "+n"
const faces = (ids, more, t) => `<span class="w-[64px] self-stretch py-2 flex-shrink-0 flex flex-col items-end justify-between">${t ? time(t) : ''}${stack(ids.slice(0, 3), 22)}${more ? `<span class="text-[9px] font-bold text-zinc-500 leading-none">+${more} more</span>` : '<span class="h-[9px]"></span>'}</span>`;
const cnt = (k, n, nw) => `<span class="flex items-center gap-[3px] text-[10.5px] font-bold text-white">${ic(k, 12)}${n}${nw && nw < n ? N(nw) : ''}</span>`;
const ubar = () => '';

// A · V3 + the faces on the right.
const ra = (left, title, cnts, names, t, ids, more, u) => `<div class="relative flex items-center gap-2.5 pl-3.5 pr-3 h-[62px] border-b border-white/[0.04] ${u ? 'bg-blue-500/[0.06]' : ''}">${ubar(u)}${L(left)}
  <div class="flex-1 min-w-0 leading-[1.3]"><div class="flex items-center gap-1"><span class="text-[11.5px] text-white font-semibold truncate">${title}</span></div>
  <div class="flex items-center gap-2.5 mt-[3px]">${cnts.join('')}</div><div class="text-[10.5px] text-zinc-500 truncate mt-[2px]">${names}</div></div>${faces(ids, more, t)}</div>`;
const listA = sec('New')
  + ra(0, 'Morning fog over the harbour', [cnt('like', 7), cnt('reply', 2), cnt('repost', 1)], 'Sam: “Where was this taken? The light…”', '2m', [3, 0, 1], 7, 1)
  + ra(itile('follow'), 'New followers', [cnt('follow', 3)], 'Jules, Noor and Pat', '1h', [4, 5, 7], 0, 1)
  + ra(3, 'Golden hour from the pier', [cnt('like', 5, 2), cnt('quote', 1)], 'Noor: “This is exactly the mood I want…”', '1h', [5, 1, 7], 3, 1)
  + sec('Earlier')
  + ra(tile('“Expose for the highlights, fog fools the meter.”'), 'Your reply to @leo', [cnt('like', 2)], 'Leo and Pat', '5h', [1, 7], 0, 0)
  + ra(2, 'Mika’s post', [cnt('mention', 1)], '“@you you should enter this photo contest!”', '1d', [2], 0, 0)
  + ra(4, 'A short thread on shooting in fog', [cnt('like', 12), cnt('repost', 2), cnt('reply', 3)], 'Pat: “Saving this for my trip”', '1d', [7, 2, 3], 14, 0)
  + ra(1, 'Blue hour on the river', [cnt('like', 9), cnt('repost', 3)], 'Leo, Ana, Noor and 9 others', '4d', [1, 0, 5], 9, 0);

// B · one line per kind inside the row, each with its own faces on the right.
const sub = (k, txt, ids, more) => `<div class="flex items-center gap-1.5 h-[22px]">${ic(k, 12)}<span class="flex-1 min-w-0 text-[10.5px] text-zinc-300 truncate">${txt}</span><span class="w-[58px] flex justify-end">${stack(ids.slice(0, 3), 18)}${more ? `<span class="ml-1 text-[8.5px] font-bold text-zinc-500">+${more}</span>` : ''}</span></div>`;
const rb = (left, title, t, subs, u) => `<div class="relative flex gap-2.5 pl-3.5 pr-3 py-2 border-b border-white/[0.04] ${u ? 'bg-blue-500/[0.06]' : ''}">${ubar(u)}${L(left)}
  <div class="flex-1 min-w-0 leading-[1.3]"><div class="flex items-center gap-1 mb-0.5"><span class="text-[11.5px] text-white font-semibold truncate">${title}</span><span class="pl-1 ml-auto">${time(t)}</span></div>${subs.join('')}</div></div>`;
const listB = sec('New')
  + rb(0, 'Morning fog over the harbour', '2m', [sub('like', `<b class="text-white">7 likes</b> · Ana, Leo, Mika…`, [0, 1, 2], 4), sub('reply', `<b class="text-white">2 replies</b> · Sam, Leo`, [3, 1]), sub('repost', `<b class="text-white">1 repost</b> · Ravi`, [6])], 1)
  + rb(itile('follow'), 'New followers', '1h', [sub('follow', `<b class="text-white">3</b> · Jules, Noor and Pat`, [4, 5, 7])], 1)
  + rb(3, 'Golden hour from the pier', '1h', [sub('like', `<b class="text-white">5 likes</b> <span class="text-blue-400 font-bold">(2 new)</span> · Leo, Pat…`, [1, 7, 2], 2), sub('quote', `<b class="text-white">1 quote</b> · Noor`, [5])], 1)
  + sec('Earlier')
  + rb(tile('“Expose for the highlights, fog fools the meter.”'), 'Your reply to @leo', '5h', [sub('like', `<b class="text-white">2 likes</b> · Leo, Pat`, [1, 7])], 0)
  + rb(2, 'Mika’s post', '1d', [sub('mention', `<b class="text-white">mentioned you</b> · Mika`, [2])], 0)
  + rb(4, 'A short thread on shooting in fog', '1d', [sub('like', `<b class="text-white">12 likes</b> · Mika, Sam…`, [2, 3, 0], 9), sub('repost', `<b class="text-white">2 reposts</b> · Noor, Leo`, [5, 1])], 0);

// Filters: centred at the bottom, Explore's topic bar (glass pill, chosen = white with its name).
const fbar = (on = 0, text = false) => {
  const xs = [['Layers', 'All'], ['Heart', 'Likes'], ['MessageCircle', 'Replies'], ['Repeat2', 'Reposts'], ['Quote', 'Quotes'], ['AtSign', 'Mentions'], ['UserPlus', 'Follows']];
  const inner = text
    ? xs.slice(0, 5).map(([, n], i) => `<span class="h-[32px] px-2.5 rounded-full flex items-center text-[11px] font-bold ${i === on ? 'bg-white text-black' : 'text-gray-300'}">${n}</span>`).join('') + `<span class="h-[32px] w-[30px] flex items-center justify-center text-gray-300">${I('Ellipsis', 15)}</span>`
    : xs.map(([ico, n], i) => `<span class="h-[32px] rounded-full flex items-center justify-center gap-1.5 text-[11.5px] font-bold ${i === on ? 'px-3 bg-white text-black' : 'w-[32px] text-gray-300'}">${I(ico, 15)}${i === on ? n : ''}</span>`).join('');
  return `<div class="absolute inset-x-0 bottom-0 h-[90px] bg-gradient-to-t from-black/80 to-transparent pointer-events-none"></div><div class="absolute inset-x-0 bottom-3 flex justify-center"><div class="h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center px-1 shadow-[0_8px_30px_rgba(0,0,0,0.45)]">${inner}</div></div>`;
};


const PA = panel(hd + list(listA)) + fbar(0);
const nb = '<span class="w-1.5 h-1.5 rounded-full bg-blue-500 flex-shrink-0"></span>';
const gt = (k, t) => `<div class="sticky top-0 z-10 flex items-center gap-1.5 px-4 pt-2.5 pb-1.5 text-[10px] font-black uppercase tracking-widest text-zinc-400 bg-[#0d0d0f]">${ic(k, 12)}${t}<span class="ml-auto normal-case tracking-normal font-semibold text-zinc-600">newest first</span></div>`;
const nr = (nw) => nw ? 'bg-blue-500/[0.08]' : '';
const person = (i, n, t, f, nw, extra = '') => `<div class="flex items-center gap-2.5 px-4 ${extra ? 'h-[52px]' : 'h-[44px]'} ${nr(nw)}">${av(i, 30, '#0a0a0a')}<span class="flex-1 min-w-0 leading-tight"><span class="block text-[12px] font-bold truncate">${n} <span class="font-normal">${time(t)}</span></span>${extra}</span>${f ? btn(f, f !== 'Following') : ''}</div>`;
const rep = (i, n, txt, t, nw, meta = '') => `<div class="flex items-start gap-2.5 px-4 py-2 ${nr(nw)}">${av(i, 30, '#0a0a0a')}<div class="flex-1 min-w-0 leading-snug"><div class="text-[11.5px]">${b(n)} ${time(t)}</div><div class="text-[12px] text-white">${txt}</div>${meta}</div>${I('ChevronRight', 14, 2, 'text-zinc-500 mt-2 flex-shrink-0')}</div>`;
const meta = (r, l) => `<div class="flex items-center gap-3 mt-1 text-[10px] text-zinc-500"><span class="flex items-center gap-1">${I('MessageCircle', 11)}${r}</span><span class="flex items-center gap-1">${I('Heart', 11)}${l}</span></div>`;
const seeRepost = `<span class="h-7 px-2.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold flex items-center gap-1 flex-shrink-0 mr-1.5">${I('Repeat2', 12)}See it</span>`;
const rp = (i, n, t, f, nw) => `<div class="flex items-center gap-2.5 px-4 h-[44px] ${nr(nw)}">${av(i, 30, '#0a0a0a')}<span class="flex-1 min-w-0 text-[12px] font-bold truncate">${n} <span class="font-normal">${time(t)}</span></span>${seeRepost}${btn(f, f !== 'Following')}</div>`;
const DET = gt('reply', '3 replies') + rep(1, 'Leo', 'Same here, the fog lasted until 11', '1m', 1, meta(0, 1)) + rep(3, 'Sam', 'Where was this taken? The light is unreal', '12m', 1, meta(2, 4)) + rep(7, 'Pat', 'Love the colours on the left side', '2h', 0, meta(0, 0))
  + gt('quote', '1 quote') + rep(5, 'Noor', 'This is exactly the mood I want for my next series 😍', '40m', 1, meta(5, 18))
  + gt('repost', '2 reposts') + rp(6, 'Ravi', '3h', 'Following', 1) + rp(0, 'Ana', '6h', 'Follow back', 0)
  + gt('like', '7 likes') + person(0, 'Ana', '2m', 'Follow back', 1) + person(1, 'Leo', '3m', 'Following', 1) + person(2, 'Mika', '5m', 'Follow', 1) + person(4, 'Jules', '1h', 'Follow', 0) + person(5, 'Noor', '2h', 'Following', 0) + person(7, 'Pat', '3h', 'Following', 0) + person(3, 'Sam', '5h', 'Following', 0);
const sheet = (title, sub, img, inner, off = 0) => `<div class="absolute inset-0 bg-black/60 backdrop-blur-sm"></div><div class="absolute inset-x-0 bottom-0 h-[78%] flex flex-col overflow-hidden rounded-t-[35px] bg-[#0d0d0f]/95 backdrop-blur-3xl border-t border-white/10">
  <div class="flex justify-center pt-3 pb-2 flex-shrink-0"><span class="w-10 h-1 rounded-full bg-white/20"></span></div>
  <div class="flex items-center gap-2.5 px-4 pb-2.5 border-b border-white/[0.06] flex-shrink-0">${img}<div class="flex-1 min-w-0"><div class="text-[12.5px] font-bold truncate">${title}</div><div class="text-[10.5px] text-zinc-500">${sub}</div></div>${btn('Open post', false)}</div>
  <div class="relative flex-1 overflow-hidden"><div style="margin-top:-${off}px">${inner}</div><span class="absolute right-1 w-[3px] rounded-full bg-white/25" style="top:${8 + off / 6}px;height:70px"></span><div class="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[#0d0d0f] to-transparent"></div></div></div>`;
const S1 = panel(hd + list(listA)) + sheet('Morning fog over the harbour', '3 replies · 1 quote · 2 reposts · 7 likes', thumb(0, 40), DET);
const S2 = panel(hd + list(listA)) + sheet('Morning fog over the harbour', '3 replies · 1 quote · 2 reposts · 7 likes', thumb(0, 40), DET, 498).replace(/class="sticky top-0 z-10([^"]*)">([^]*?)7 likes/, (m) => m);
// The sticky title of the section on screen: draw "7 likes" pinned at the top of the scroller.
const S2b = S2; const _unused = S2.replace('<div class="relative flex-1 overflow-hidden">', `<div class="relative flex-1 overflow-hidden"><div class="absolute inset-x-0 top-0 z-20">${gt('like', '7 likes')}</div>`);
// Followers: not a post → their own drawer, newest first.
const F = panel(hd + list(listA)) + sheet('New followers', '3 new · newest first', itile('follow', 40), `<div class="pt-1">` + person(7, 'Pat', '1h', 'Follow back', 1, '<span class="block truncate text-[10.5px] text-zinc-500">@pat.bsky.social · 340 followers</span>') + person(5, 'Noor', '1h', 'Following', 1, '<span class="block truncate text-[10.5px] text-zinc-500">@noor.bsky.social · you follow each other</span>') + person(4, 'Jules', '2h', 'Follow back', 1, '<span class="block truncate text-[10.5px] text-zinc-500">@jules.bsky.social · 1.2K followers</span>') + person(2, 'Mika', '2d', 'Following', 0, '<span class="block truncate text-[10.5px] text-zinc-500">@mika.bsky.social · you follow each other</span>') + person(6, 'Ravi', '4d', 'Following', 0, '<span class="block truncate text-[10.5px] text-zinc-500">@ravi.bsky.social · you follow each other</span>') + '</div>').replace(btn('Open post', false), '');
const phone = (inner, label, sub = '') => `<div style="width:${W}px"><div class="text-[10.5px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[10.5px] text-zinc-500 mb-2 leading-tight h-[42px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;
const note = (t) => `<div class="text-[12.5px] text-zinc-400 leading-relaxed max-w-[1250px] mt-1">${t}</div>`;
const row = (xs) => `<div class="flex gap-6 mt-4 items-start">${xs.join('')}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1340px]"><div class="text-[26px] font-black">Notifications · round 5</div>
${note('List “A”, one row per post; filters as icons at the bottom (only the chosen one with its name); new = a lighter background only, no line on the left. A tap opens the drawer by kind: each kind newest first, the whole drawer scrolls (the kind’s title stays on top while you scroll through it). Reposts: “See it” opens that person’s profile at the repost. A plain repost on Bluesky has no text or comments of its own (replies always go to your post); what has text and comments is a <b class="text-white">quote</b>, so quotes show their text and how many replies they got, and a tap opens them.')}
${row([phone(PA, 'The list', 'Same as round 4 “A”, without the line on the left'), phone(S1, 'Tap a post → by kind', 'Replies, quotes, reposts, likes; newest first inside each. New ones with a lighter background'), phone(S2b, 'The same, scrolled', 'It scrolls; the title of the kind on screen stays on top (“7 likes”)'), phone(F, 'Tap new followers', 'Not a post, so its own list: newest first, who they are and Follow back. Scrolls too')])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-5.png'), fullPage: true });
  await browser.close();
})();
