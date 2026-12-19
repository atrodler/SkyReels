// Notifications panel, round 3 (owner 2026-12-11): rows grouped by post with counters per kind
// AND the faces of who; one tap = one destination; no swipe actions; width, opening,
// close button and bell unchanged. Only things Bluesky really gives us (listNotifications
// reasons, reasonSubject → the post, author.viewer.following, isRead, indexedAt).
// Run: node docs/history/design/notifications/round3.cjs → options-3.png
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
const g = (t) => `<span class="text-zinc-500">${t}</span>`;
const hd = head(gear, 7) + pills(['All', 'Mentions', 'Replies', 'Likes', 'Reposts', 'Follows']);
const sec = (t) => `<div class="px-4 pt-2 pb-1 text-[9.5px] font-black uppercase tracking-[0.15em] text-zinc-500">${t}</div>`;
const bar = (u) => `<span class="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full ${u ? 'bg-blue-500' : 'bg-transparent'}"></span>`;
const N = (n) => `<span class="ml-0.5 px-1 rounded-[5px] bg-blue-500 text-white text-[8.5px] font-black leading-[13px]">+${n}</span>`;
// one counter = icon + how many + the faces of who (the new ones first)
const ctr = (k, tot, ids, nw) => `<span class="flex items-center gap-1">${ic(k)}<span class="text-[10.5px] font-bold text-white">${tot}</span>${nw && nw < tot ? N(nw) : ''}${stack(ids, 16)}</span>`;
const tile = (t) => `<span class="w-11 h-11 rounded-lg flex-shrink-0 border border-white/10 bg-white/[0.06] p-1 text-[6.5px] leading-[8px] text-zinc-300 overflow-hidden">${t}</span>`;
const pin = (n, cls = '') => `<span class="absolute z-30 w-[17px] h-[17px] rounded-full bg-yellow-400 text-black text-[9.5px] font-black flex items-center justify-center shadow ${cls}">${n}</span>`;

// Grouped row: everything WITHOUT text on one post of yours (likes, reposts, likes/reposts of your
// reposts). Square = your post. Counters with the faces. One tap → that post.
const grow = (img, title, ctrs, names, t, u, { pins = '' } = {}) => `<div class="relative flex items-center gap-2.5 px-3.5 h-[64px] border-b border-white/[0.04] ${u ? 'bg-blue-500/[0.06]' : ''}">${bar(u)}${pins}${typeof img === 'number' ? thumb(img, 44) : tile(img)}
  <div class="flex-1 min-w-0 leading-[1.3]"><div class="flex items-center gap-1"><span class="text-[11.5px] text-white font-semibold truncate">${title}</span><span class="ml-auto pl-1">${time(t)}</span></div>
  <div class="flex items-center gap-3 mt-[3px]">${ctrs.join('')}</div><div class="text-[10.5px] text-zinc-500 truncate mt-[2px]">${names}</div></div></div>`;
// Conversation row: a reply / quote / mention is always its own row (it has its own text and its own place).
// Circle = a person. One tap → that reply in the comments (as today).
const crow = (i, k, name, verb, txt, t, u, { img, pins = '' } = {}) => `<div class="relative flex items-start gap-2.5 px-3.5 py-2.5 border-b border-white/[0.04] ${u ? 'bg-blue-500/[0.06]' : ''}">${bar(u)}${pins}<span class="relative flex-shrink-0 w-11 flex justify-center">${av(i, 38)}${badge(k, 16)}</span>
  <div class="flex-1 min-w-0 leading-[1.3]"><div class="flex items-center gap-1 text-[11.5px]">${b(name)}<span class="text-zinc-400 truncate">${verb}</span><span class="ml-auto pl-1">${time(t)}</span></div>
  <div class="text-[12px] text-white leading-snug mt-0.5 line-clamp-2">${txt}</div></div>${img === undefined ? '' : `<span class="mt-0.5 flex flex-shrink-0">${thumb(img, 32)}</span>`}</div>`;
// Follows: one row; one tap → the list of new followers.
const frow = (ids, n, names, t, u, pins = '') => `<div class="relative flex items-center gap-2.5 px-3.5 h-[56px] border-b border-white/[0.04] ${u ? 'bg-blue-500/[0.06]' : ''}">${bar(u)}${pins}<span class="relative w-11 flex-shrink-0 flex justify-center">${stack(ids.slice(0, 2), 30)}${badge('follow', 16)}</span>
  <div class="flex-1 min-w-0 leading-[1.3]"><div class="flex items-center gap-1 text-[11.5px]">${b(`${n} new followers`)}<span class="ml-auto">${time(t)}</span></div><div class="text-[10.5px] text-zinc-500 truncate">${names}</div></div>${I('ChevronRight', 15, 2, 'text-zinc-500')}</div>`;

const rows = (p = {}) => sec('New')
  + grow(0, 'Morning fog over the harbour', [ctr('like', 7, [0, 1, 2]), ctr('repost', 1, [6])], 'Ana, Leo, Mika and 4 others · Ravi reposted', '2m', 1, { pins: p.a || '' })
  + crow(3, 'reply', 'Sam', 'replied', 'Where was this taken? The light is unreal', '12m', 1, { img: 0, pins: p.b || '' })
  + frow([4, 5, 7], 3, 'Jules, Noor and Pat · 1 you don’t follow back', '1h', 1, p.c || '')
  + crow(5, 'quote', 'Noor', 'quoted your post', 'This is exactly the mood I want for my next series', '1h', 1, { img: 3 })
  + sec('Earlier')
  + grow(3, 'Golden hour from the pier', [ctr('like', 5, [1, 7, 2]), ctr('repost', 2, [6, 0])], 'Leo, Pat, Mika and 2 others · Ravi, Ana reposted', '3h', 0)
  + grow('“Expose for the highlights, fog fools the meter.”', 'Your reply to @leo', [ctr('like', 2, [1, 7])], 'Leo and Pat', '5h', 0)
  + crow(2, 'mention', 'Mika', 'mentioned you', '@you you should enter this photo contest! Closes Friday', '1d', 0)
  + grow(4, 'A short thread on shooting in fog', [ctr('like', 12, [2, 3, 0]), ctr('repost', 2, [5, 1])], 'Mika, Sam, Ana and 9 others', '1d', 0);

const R1 = panel(hd + list(rows()));
// Tap map: same screen with numbers.
const R2 = panel(hd + list(rows({ a: pin(1, 'left-[30px] top-[22px]') + pin(2, 'left-[150px] top-[24px]'), b: pin(3, 'left-[30px] top-[16px]') + pin(4, 'right-[46px] top-[10px]'), c: pin(5, 'left-[160px] top-[8px]') })));
// Later: the same group updated, back on top.
const R3 = panel(head(gear, 4) + pills(['All', 'Mentions', 'Replies', 'Likes', 'Reposts', 'Follows']) + list(sec('New')
  + grow(0, 'Morning fog over the harbour', [ctr('like', 10, [5, 4, 3], 3), ctr('repost', 1, [6])], 'Noor, Jules, Sam and 7 others · Ravi reposted', 'now', 1)
  + crow(1, 'reply', 'Leo', 'replied', 'Same here, the fog lasted until 11 😅', '1m', 1, { img: 0 })
  + sec('Earlier')
  + crow(3, 'reply', 'Sam', 'replied', 'Where was this taken? The light is unreal', '15m', 0, { img: 0 })
  + frow([4, 5, 7], 3, 'Jules, Noor and Pat · 1 you don’t follow back', '1h', 0)
  + crow(5, 'quote', 'Noor', 'quoted your post', 'This is exactly the mood I want for my next series', '1h', 0, { img: 3 })
  + grow(3, 'Golden hour from the pier', [ctr('like', 5, [1, 7, 2]), ctr('repost', 2, [6, 0])], 'Leo, Pat, Mika and 2 others · Ravi, Ana reposted', '3h', 0)
  + grow('“Expose for the highlights, fog fools the meter.”', 'Your reply to @leo', [ctr('like', 2, [1, 7])], 'Leo and Pat', '5h', 0)));
// Tap on the follows row → the new followers, in the drawer style of the post three dots.
const sheetF = `<div class="absolute inset-0 bg-black/60 backdrop-blur-sm"></div><div class="absolute inset-x-0 bottom-0 rounded-t-[35px] bg-[#0a0a0a]/80 backdrop-blur-3xl border-t border-white/10 pb-4">
  <div class="flex justify-center pt-3 pb-2"><span class="w-10 h-1 rounded-full bg-white/20"></span></div><div class="px-4 pb-2 text-[14px] font-bold">3 new followers</div>
  ${[[4, 'Jules', '@jules.bsky.social', 'Follow back', '1h'], [5, 'Noor', '@noor.bsky.social', 'Following', '1h'], [7, 'Pat', '@pat.bsky.social', 'Follow back', '2h']].map(([i, n, h, f, t]) => `<div class="flex items-center gap-2.5 px-4 py-2">${av(i, 36, '#0a0a0a')}<div class="flex-1 min-w-0 leading-tight"><div class="text-[12.5px] font-bold">${n} <span class="font-normal">${time(t)}</span></div><div class="text-[10.5px] text-zinc-500 truncate">${h}</div></div>${btn(f, f !== 'Following')}</div>`).join('')}</div>`;
const R4 = panel(hd + list(rows())) + sheetF;

// Alternative: replies inside the post's row too. Each counter becomes its own tap target.
const arow = (img, title, ctrs, last, t, u, pins = '') => `<div class="relative flex gap-2.5 px-3.5 py-2.5 border-b border-white/[0.04] ${u ? 'bg-blue-500/[0.06]' : ''}">${bar(u)}${pins}${thumb(img, 44)}
  <div class="flex-1 min-w-0 leading-[1.3]"><div class="flex items-center gap-1"><span class="text-[11.5px] text-white font-semibold truncate">${title}</span><span class="ml-auto pl-1">${time(t)}</span></div>
  <div class="flex flex-wrap items-center gap-x-1.5 gap-y-1 mt-1">${ctrs.map((c) => `<span class="px-1.5 py-[3px] rounded-full bg-white/[0.06] border border-white/[0.08]">${c}</span>`).join('')}</div>${last ? `<div class="text-[11px] text-white truncate mt-1">${last}</div>` : ''}</div></div>`;
const A1 = panel(hd + list(sec('New')
  + arow(0, 'Morning fog over the harbour', [ctr('like', 7, [0, 1, 2], 7), ctr('reply', 2, [3, 1], 2), ctr('repost', 1, [6], 1), ctr('quote', 1, [5], 1)], `${b('Sam:')} Where was this taken? The light is unreal`, '2m', 1, pin(1, 'left-[92px] top-[30px]') + pin(2, 'left-[170px] top-[30px]') + pin(3, 'left-[30px] top-[26px]'))
  + frow([4, 5, 7], 3, 'Jules, Noor and Pat · 1 you don’t follow back', '1h', 1)
  + arow(3, 'Golden hour from the pier', [ctr('like', 5, [1, 7, 2], 2), ctr('quote', 1, [5], 1)], `${b('Noor:')} This is exactly the mood I want…`, '1h', 1)
  + sec('Earlier')
  + arow(4, 'A short thread on shooting in fog', [ctr('like', 12, [2, 3, 0]), ctr('repost', 2, [5, 1]), ctr('reply', 3, [7, 2])], `${b('Pat:')} Saving this for my trip`, '1d', 0)
  + crow(2, 'mention', 'Mika', 'mentioned you', '@you you should enter this photo contest! Closes Friday', '1d', 0)));
const phone = (inner, label, sub = '') => `<div style="width:${W}px"><div class="text-[10.5px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[10.5px] text-zinc-500 mb-2 leading-tight h-[42px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;
const note = (t) => `<div class="text-[12.5px] text-zinc-400 leading-relaxed max-w-[1250px] mt-1">${t}</div>`;
const row = (xs) => `<div class="flex gap-6 mt-4 items-start">${xs.join('')}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1340px]"><div class="text-[26px] font-black">Notifications · round 3 · grouped by post, one tap = one place</div>
${note('Unchanged: the panel’s width, how it opens, the close button and the bell. No swipe on rows (a swipe right closes the panel). Idea: <b class="text-white">only what has no text gets grouped</b> (likes, reposts), so the row still has one destination: the post. A reply, quote or mention has its own text and its own place, so it stays its own row, and a tap opens it like today. Every row has: time (top right, no column), type icon, the faces of who, and your post. Square = your post, circle = a person. The blue bar on the left = new (from the time rail, without the column).')}
${row([phone(R1, 'R · Recommended', 'Likes + reposts of a post: one row with counters and faces that keeps updating. Replies, quotes and mentions: their own row with the text'), `<div>${phone(R2, 'R · What each tap opens', 'Still one destination per row')}<div class="mt-3 space-y-1.5"><div class="flex gap-2 text-[11px] text-zinc-300 leading-snug"><span class="w-[17px] h-[17px] rounded-full bg-yellow-400 text-black text-[9.5px] font-black flex items-center justify-center flex-shrink-0">1</span><span>Your post → opens that post (the likes and reposts are about it)</span></div><div class="flex gap-2 text-[11px] text-zinc-300 leading-snug"><span class="w-[17px] h-[17px] rounded-full bg-yellow-400 text-black text-[9.5px] font-black flex items-center justify-center flex-shrink-0">2</span><span>Any face → that person’s card (as today)</span></div><div class="flex gap-2 text-[11px] text-zinc-300 leading-snug"><span class="w-[17px] h-[17px] rounded-full bg-yellow-400 text-black text-[9.5px] font-black flex items-center justify-center flex-shrink-0">3</span><span>Reply → opens that reply in the comments (as today)</span></div><div class="flex gap-2 text-[11px] text-zinc-300 leading-snug"><span class="w-[17px] h-[17px] rounded-full bg-yellow-400 text-black text-[9.5px] font-black flex items-center justify-center flex-shrink-0">4</span><span>Your post’s picture → the post</span></div><div class="flex gap-2 text-[11px] text-zinc-300 leading-snug"><span class="w-[17px] h-[17px] rounded-full bg-yellow-400 text-black text-[9.5px] font-black flex items-center justify-center flex-shrink-0">5</span><span>New followers → the list, with “Follow back”</span></div></div></div>`, phone(R3, 'R · Later', 'More likes arrive: the same row goes back to the top, “+3” in blue = new since you last looked; the new faces go first'), phone(R4, 'R · Tap on new followers', 'The only group that opens a list: each one with “Follow back”. Drawer like the post three dots')])}
${row([`<div>${phone(A1, 'Alternative · replies inside too', 'All of a post in one row, the newest reply below. Needs more than one tap target per row')}<div class="mt-3 space-y-1.5"><div class="flex gap-2 text-[11px] text-zinc-300 leading-snug"><span class="w-[17px] h-[17px] rounded-full bg-yellow-400 text-black text-[9.5px] font-black flex items-center justify-center flex-shrink-0">1</span><span>♥ counter → who liked it (drawer)</span></div><div class="flex gap-2 text-[11px] text-zinc-300 leading-snug"><span class="w-[17px] h-[17px] rounded-full bg-yellow-400 text-black text-[9.5px] font-black flex items-center justify-center flex-shrink-0">2</span><span>Reply counter → the comments at the newest reply</span></div><div class="flex gap-2 text-[11px] text-zinc-300 leading-snug"><span class="w-[17px] h-[17px] rounded-full bg-yellow-400 text-black text-[9.5px] font-black flex items-center justify-center flex-shrink-0">3</span><span>Rest of the row → the post</span></div></div></div>`, `<div style="width:300px" class="text-[11.5px] text-zinc-400 leading-relaxed pt-14"><div class="text-[10.5px] font-black uppercase tracking-widest text-zinc-300 mb-2">My opinion</div>I’d go with <b class="text-white">R</b>. The repetition that tires is likes and reposts (10 likes = 10 rows today); those have nothing to read, so grouping them loses nothing and the tap still goes to the post. Replies are different: each one is something to answer, so hiding them behind a counter adds a step. The alternative fits more per screen, but asks you to aim at a counter inside a row. In both, your post’s text shows when it has no picture.</div>`])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-3.png'), fullPage: true });
  await browser.close();
})();
