// Notifications panel, round 6 (owner 2026-12-12): the left picture and the faces on the right stay;
// the middle is redone so each thing reads in its context, like Bluesky's reply notification
// (who · @handle, "↳ replied to: my text" small and grey, their reply white). The line of counters
// is gone from the middle. Only what Bluesky gives us (listNotifications + the posts).
// Run: node docs/history/design/notifications/round6.cjs → options-6.png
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
const ubar = () => '';

// Filters: centred at the bottom, Explore's topic bar (glass pill, chosen = white with its name).
const fbar = (on = 0, text = false) => {
  const xs = [['Layers', 'All'], ['Heart', 'Likes'], ['MessageCircle', 'Replies'], ['Repeat2', 'Reposts'], ['Quote', 'Quotes'], ['AtSign', 'Mentions'], ['UserPlus', 'Follows']];
  const inner = text
    ? xs.slice(0, 5).map(([, n], i) => `<span class="h-[32px] px-2.5 rounded-full flex items-center text-[11px] font-bold ${i === on ? 'bg-white text-black' : 'text-gray-300'}">${n}</span>`).join('') + `<span class="h-[32px] w-[30px] flex items-center justify-center text-gray-300">${I('Ellipsis', 15)}</span>`
    : xs.map(([ico, n], i) => `<span class="h-[32px] rounded-full flex items-center justify-center gap-1.5 text-[11.5px] font-bold ${i === on ? 'px-3 bg-white text-black' : 'w-[32px] text-gray-300'}">${I(ico, 15)}${i === on ? n : ''}</span>`).join('');
  return `<div class="absolute inset-x-0 bottom-0 h-[90px] bg-gradient-to-t from-black/80 to-transparent pointer-events-none"></div><div class="absolute inset-x-0 bottom-3 flex justify-center"><div class="h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center px-1 shadow-[0_8px_30px_rgba(0,0,0,0.45)]">${inner}</div></div>`;
};


const phone = (inner, label, sub = '') => `<div style="width:${W}px"><div class="text-[10.5px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[10.5px] text-zinc-500 mb-2 leading-tight h-[42px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;
const note = (t) => `<div class="text-[12.5px] text-zinc-400 leading-relaxed max-w-[1250px] mt-1">${t}</div>`;
const row = (xs) => `<div class="flex gap-6 mt-4 items-start">${xs.join('')}</div>`;

const H_ = (t) => `<span class="text-zinc-500 font-normal truncate">${t}</span>`;
const who = (n, h) => `<div class="flex items-baseline gap-1 min-w-0 text-[12px] leading-[15px]"><b class="text-white font-bold truncate flex-shrink-0 max-w-[70%]">${n}</b>${h ? H_(h) : ''}</div>`;
const ctx = (k, t) => `<div class="flex items-center gap-1 min-w-0 text-[10.5px] leading-[14px] text-zinc-500 mt-[2px]">${I('CornerDownRight', 11, 2, 'text-zinc-600 flex-shrink-0')}${ic(k, 11)}<span class="truncate">${t}</span></div>`;
const body = (t, lines = 2) => `<div class="text-[12px] leading-[16px] text-white mt-[3px]" style="display:-webkit-box;-webkit-line-clamp:${lines};-webkit-box-orient:vertical;overflow:hidden">${t}</div>`;
const greybody = (t) => `<div class="text-[11px] leading-[15px] text-zinc-500 mt-[2px] truncate">“${t}”</div>`;
const tinyCounts = (xs) => `<span class="flex items-center gap-1.5">${xs.map(([k, n, nw]) => `<span class="flex items-center gap-[2px] text-[9.5px] font-bold ${nw ? 'text-blue-400' : 'text-zinc-400'}">${ic(k, 10)}${n}</span>`).join('')}</span>`;
const right = (t, ids, counts) => `<span class="w-[76px] self-stretch flex-shrink-0 flex flex-col items-end justify-between gap-1 py-0.5">${time(t)}${stack(ids.slice(0, 3), 30)}${counts ? tinyCounts(counts) : ''}</span>`;
const rowX = (left, mid, t, ids, u, counts) => `<div class="flex items-stretch gap-2.5 pl-3.5 pr-3 py-2.5 border-b border-white/[0.04] ${u ? 'bg-blue-500/[0.07]' : ''}">${L(left)}<div class="flex-1 min-w-0">${mid}</div>${right(t, ids, counts)}</div>`;

// Today (for comparison): title · counters · summary.
const cnt = (k, n, nw) => `<span class="flex items-center gap-[3px] text-[10.5px] font-bold text-white">${ic(k, 12)}${n}${nw && nw < n ? N(nw) : ''}</span>`;
const now = (left, title, cnts, names, t, ids, u) => `<div class="flex items-center gap-2.5 pl-3.5 pr-3 min-h-[66px] py-2 border-b border-white/[0.04] ${u ? 'bg-blue-500/[0.07]' : ''}">${L(left)}
  <div class="flex-1 min-w-0 leading-[1.3]"><div class="text-[12px] text-white font-semibold truncate">${title}</div><div class="flex items-center gap-2.5 mt-[3px]">${cnts.join('')}</div><div class="text-[10.5px] text-zinc-500 truncate mt-[2px]">${names}</div></div>${right(t, ids)}</div>`;
const TXT = itile('reply');
const textTile = `<span class="rounded-lg flex-shrink-0 border border-white/10 bg-white/[0.06] flex items-center justify-center text-zinc-300" style="width:44px;height:44px">${I('TextAlignStart', 20)}</span>`;
const listNow = sec('New')
  + now(1, 'Expose for the highlights, fog fools the meter.', [cnt('reply', 1)], 'Sam: “Thanks! Did you bracket or…”', '2m', [3], 1)
  + now(0, 'Morning fog over the harbour', [cnt('like', 7), cnt('reply', 2), cnt('repost', 1)], 'Sam: “Where was this taken? The light…”', '9m', [3, 0, 1], 1)
  + now(itile('follow'), 'New followers', [cnt('follow', 3)], 'Jules, Noor and Pat', '1h', [4, 5, 7], 1)
  + sec('Earlier')
  + now(textTile, 'Fog fools the meter every single time', [cnt('like', 2)], 'Leo and Pat', '5h', [1, 7], 0)
  + now(2, 'Mika’s post', [cnt('mention', 1)], 'Mika: “@you you should enter this…”', '1d', [2], 0)
  + now(3, 'Golden hour from the pier', [cnt('quote', 1)], 'Noor: “This is exactly the mood I want…”', '1d', [5], 0);

// A · Bluesky's order: who → "↳ what, on what" (small, grey) → their words (white). Counters of a
// busy post go small under the faces.
const listA = sec('New')
  + rowX(1, who('Sam Lee', '@sam.bsky.social') + ctx('reply', 'Replied to: “Expose for the highlights, fog fools the meter.”') + body('Thanks! Did you bracket or just expose for the sky? Trying this tomorrow.'), '2m', [3], 1)
  + rowX(0, who('Sam Lee', 'and 9 others') + ctx('reply', 'Replied to your post: “Morning fog over the harbour”') + body('Where was this taken? The light is unreal.', 1), '9m', [3, 0, 1], 1, [['like', 7, 1], ['reply', 2, 1], ['repost', 1]])
  + rowX(itile('follow'), who('Jules, Noor and Pat') + ctx('follow', 'Followed you'), '1h', [4, 5, 7], 1)
  + sec('Earlier')
  + rowX(textTile, who('Leo and Pat') + ctx('like', 'Liked your reply') + greybody('Fog fools the meter every single time'), '5h', [1, 7], 0)
  + rowX(2, who('Mika', '@mika.bsky.social') + ctx('mention', 'Mentioned you') + body('@you you should enter this photo contest! Deadline is Friday.'), '1d', [2], 0)
  + rowX(3, who('Noor', '@noor.bsky.social') + ctx('quote', 'Quoted: “Golden hour from the pier”') + body('This is exactly the mood I want for my next series 😍'), '1d', [5], 0);

// B · The action first, in one line ("Sam replied to your reply"), their words, then what it was on.
const act = (k, html) => `<div class="flex items-center gap-1.5 min-w-0 text-[12px] leading-[15px] text-zinc-300">${ic(k, 13)}<span class="truncate">${html}</span></div>`;
const on = (t) => `<div class="text-[10.5px] leading-[14px] text-zinc-500 mt-[3px] truncate">on “${t}”</div>`;
const listB = sec('New')
  + rowX(1, act('reply', `${b('Sam Lee')} replied to your reply`) + body('Thanks! Did you bracket or just expose for the sky? Trying this tomorrow.') + on('Expose for the highlights, fog fools the meter.'), '2m', [3], 1)
  + rowX(0, act('reply', `${b('Sam Lee')} and 9 others`) + `<div class="text-[10.5px] text-zinc-400 mt-[2px]">7 likes · 2 replies · 1 repost</div>` + body('Sam: Where was this taken? The light is unreal.', 1), '9m', [3, 0, 1], 1)
  + rowX(itile('follow'), act('follow', `${b('Jules, Noor and Pat')} followed you`), '1h', [4, 5, 7], 1)
  + sec('Earlier')
  + rowX(textTile, act('like', `${b('Leo and Pat')} liked your reply`) + on('Fog fools the meter every single time'), '5h', [1, 7], 0)
  + rowX(2, act('mention', `${b('Mika')} mentioned you`) + body('@you you should enter this photo contest! Deadline is Friday.'), '1d', [2], 0)
  + rowX(3, act('quote', `${b('Noor')} quoted your post`) + body('This is exactly the mood I want for my next series 😍') + on('Golden hour from the pier'), '1d', [5], 0);

// C · Like A, but the counters move onto the picture (a small badge per kind at its bottom edge),
// so the right side keeps only time + faces.
const badgeTile = (i, xs) => `<span class="flex-shrink-0 flex flex-col items-center gap-[3px]" style="width:44px"><span class="block rounded-lg border border-white/10" style="width:44px;height:44px;background:${PH[i]}"></span><span class="flex gap-[3px]">${xs.map(([k, n]) => `<span class="flex items-center gap-[1px] text-[8.5px] font-black text-zinc-300">${ic(k, 8)}${n}</span>`).join('')}</span></span>`;
const listC = sec('New')
  + rowX(1, who('Sam Lee', '@sam.bsky.social') + ctx('reply', 'Replied to: “Expose for the highlights, fog fools the meter.”') + body('Thanks! Did you bracket or just expose for the sky? Trying this tomorrow.'), '2m', [3], 1)
  + rowX(badgeTile(0, [['like', 7], ['reply', 2], ['repost', 1]]), who('Sam Lee', 'and 9 others') + ctx('reply', 'Replied to your post: “Morning fog over the harbour”') + body('Where was this taken? The light is unreal.', 1), '9m', [3, 0, 1], 1)
  + rowX(itile('follow'), who('Jules, Noor and Pat') + ctx('follow', 'Followed you'), '1h', [4, 5, 7], 1)
  + sec('Earlier')
  + rowX(textTile, who('Leo and Pat') + ctx('like', 'Liked your reply') + greybody('Fog fools the meter every single time'), '5h', [1, 7], 0)
  + rowX(2, who('Mika', '@mika.bsky.social') + ctx('mention', 'Mentioned you') + body('@you you should enter this photo contest! Deadline is Friday.'), '1d', [2], 0)
  + rowX(3, who('Noor', '@noor.bsky.social') + ctx('quote', 'Quoted: “Golden hour from the pier”') + body('This is exactly the mood I want for my next series 😍'), '1d', [5], 0);

const P = (l) => panel(hd + list(l)) + fbar(0);
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1340px]"><div class="text-[26px] font-black">Notifications · round 6 — the middle of each row</div>
${note('Same left picture and faces on the right. The middle tells, in order: <b class="text-white">who</b>, <b class="text-white">what they did and on what</b> (small, grey), and <b class="text-white">their words</b> (white). The row of counters leaves the middle: a busy post (likes + replies + repost) shows its newest reply, and the counts go somewhere smaller. Rows get a bit taller where there is text to read; likes and follows stay short.')}
${row([phone(P(listNow), 'Today', 'For comparison'), phone(P(listA), 'A · Like Bluesky', 'Name · @handle → “↳ Replied to: …” → their reply. Counts of a busy post: small, under the faces'), phone(P(listB), 'B · The action first', '“Sam replied to your reply” → their reply → “on …” at the end'), phone(P(listC), 'C · A + counts under the picture', 'Like A; a busy post’s counts sit small under its picture')])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-6.png'), fullPage: true });
  await browser.close();
})();
