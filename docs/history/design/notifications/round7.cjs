// Notifications panel, round 7 (owner 2026-12-12): from round 6 "A", but each kind gets its own
// layout (3 lines at most), and the coloured icon of the action moves out of the text. Tried in
// three places: on the post's picture, on the newest face, or before the first line.
// Run: node docs/history/design/notifications/round7.cjs → options-7.png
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

const textTile = `<span class="rounded-lg flex-shrink-0 border border-white/10 bg-white/[0.06] flex items-center justify-center text-zinc-300" style="width:44px;height:44px">${I('TextAlignStart', 20)}</span>`;
const followTile = `<span class="rounded-lg flex-shrink-0 border border-white/10 bg-white/[0.06] flex items-center justify-center text-zinc-300" style="width:44px;height:44px">${I('Users', 20)}</span>`;
const g = (t) => `<span class="text-zinc-500 font-normal">${t}</span>`;
const l1 = (html, inl = '') => `<div class="flex items-center gap-1 min-w-0 text-[12px] leading-[16px]">${inl}<span class="truncate">${html}</span></div>`;
const l1wrap = (html, inl = '') => `<div class="text-[12px] leading-[16px]" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${inl ? `<span class="inline-block align-[-2px] mr-1">${inl}</span>` : ''}${html}</div>`;
const grey = (t, lines = 1) => `<div class="text-[11px] leading-[15px] text-zinc-500 mt-[2px]" style="display:-webkit-box;-webkit-line-clamp:${lines};-webkit-box-orient:vertical;overflow:hidden">${t}</div>`;
const white = (t, lines = 1) => `<div class="text-[12px] leading-[16px] text-white mt-[2px]" style="display:-webkit-box;-webkit-line-clamp:${lines};-webkit-box-orient:vertical;overflow:hidden">${t}</div>`;
const arrow = I('CornerDownRight', 11, 2, 'text-zinc-600 inline-block align-[-1px] mr-0.5');

// The kinds, each with its own layout. `inl`: the coloured icon when it goes before the first line.
const K = {
  // Reply: who → ↳ replied to what (grey) → their reply (white).
  reply: (inl) => l1(`${b('Sam Lee')} ${g('@sam.bsky.social')}`, inl) + grey(`${arrow}Replied to: “Expose for the highlights, fog fools the meter.”`) + white('Thanks! Did you bracket or just expose for the sky? Trying this tomorrow.'),
  // Busy post: who → the counts in words, on what (grey) → the newest reply (white).
  busy: (inl) => l1(`${b('Sam Lee')} ${g('and 9 others')}`, inl) + grey('7 likes · 2 replies · 1 repost on “Morning fog over the harbour”') + white('<span class="text-zinc-400">Sam:</span> Where was this taken? The light is unreal.'),
  // Likes / reposts: one sentence (up to 2 lines) → the post (grey).
  likes: (inl) => l1wrap(`${b('Leo Park')} ${g('and')} ${b('Pat')} ${g('liked your reply')}`, inl) + grey('“Fog fools the meter every single time”'),
  reposts: (inl) => l1wrap(`${b('Ana')}, ${b('Ravi')} ${g('and 3 others reposted your post')}`, inl) + grey('“Blue hour on the river”'),
  // Follows: one sentence, nothing else.
  follows: (inl) => l1wrap(`${b('Jules')}, ${b('Noor')} ${g('and')} ${b('Pat')} ${g('followed you')}`, inl),
  // Mention: who mentioned you (one line) → what they wrote (white, 2 lines).
  mention: (inl) => l1(`${b('Mika')} ${g('mentioned you')}`, inl) + white('@you you should enter this photo contest! Deadline is Friday, I already sent mine.', 2),
  // Quote: who → ↳ quoted what (grey) → their words (white).
  quote: (inl) => l1(`${b('Noor')} ${g('@noor.bsky.social')}`, inl) + grey(`${arrow}Quoted: “Golden hour from the pier”`) + white('This is exactly the mood I want for my next series 😍'),
  // Quote, the short way: like a mention.
  quote2: (inl) => l1(`${b('Noor')} ${g('quoted your post')}`, inl) + white('This is exactly the mood I want for my next series 😍 Saving it.', 2),
};
const ROWS = [ // [kind, layout, left, time, faces, unread]
  ['reply', 'reply', 1, '2m', [3], 1],
  ['reply', 'busy', 0, '9m', [3, 0, 1], 1],
  ['follow', 'follows', followTile, '1h', [4, 5, 7], 1],
  ['like', 'likes', textTile, '5h', [1, 7], 0],
  ['mention', 'mention', 2, '1d', [2], 0],
  ['quote', 'quote', 3, '1d', [5], 0],
  ['repost', 'reposts', 4, '2d', [0, 6, 2], 0],
];
const inlineIcon = (k) => `<span class="w-[18px] h-[18px] rounded-full ${BADGE[k][0]} flex items-center justify-center flex-shrink-0">${I(BADGE[k][1], 10, 2.6, 'text-white')}</span>`;
const withBadge = (inner, k, s = 18) => `<span class="relative flex flex-shrink-0 self-start">${inner}${badge(k, s)}</span>`;
const facesCol = (t, ids, k) => `<span class="w-[76px] self-stretch flex-shrink-0 flex flex-col items-end justify-between gap-1 py-0.5">${time(t)}<span class="relative flex">${stack(ids.slice(0, 3), 30)}${k ? `<span class="absolute" style="left:17px;top:17px;z-index:20">${badge(k, 16).replace('absolute -bottom-0.5 -right-0.5', 'relative')}</span>` : ''}</span></span>`;
const rowY = (place, quoteShort) => ([k, lay, left, t, ids, u]) => {
  const layout = lay === 'quote' && quoteShort ? 'quote2' : lay;
  const pic = L(left);
  const leftHtml = place === 'pic' ? withBadge(pic, k) : `<span class="flex flex-shrink-0 self-start">${pic}</span>`;
  const mid = K[layout](place === 'inline' ? inlineIcon(k) : '');
  return `<div class="flex items-stretch gap-2.5 pl-3.5 pr-3 py-2.5 border-b border-white/[0.04] ${u ? 'bg-blue-500/[0.07]' : ''}">${leftHtml}<div class="flex-1 min-w-0">${mid}</div>${facesCol(t, ids, place === 'face' ? k : null)}</div>`;
};
const listOf = (place, quoteShort = false) => sec('New') + ROWS.slice(0, 3).map(rowY(place, quoteShort)).join('') + sec('Earlier') + ROWS.slice(3).map(rowY(place, quoteShort)).join('');
const hd7 = head('', 7);
const P = (l) => panel(hd7 + list(l)) + fbar(0);

// The kinds side by side, larger, to compare their layouts.
const card = (title, html) => `<div class="w-[300px]"><div class="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1">${title}</div><div class="rounded-2xl overflow-hidden bg-[#050505] border border-white/10">${html}</div></div>`;
const one = (r, quoteShort = false) => rowY('pic', quoteShort)(r);
const kinds = `<div class="grid grid-cols-4 gap-x-6 gap-y-4 mt-4">${[
  card('Reply · 3 lines', one(ROWS[0])), card('Busy post · 3 lines', one(ROWS[1])), card('Quote · as a reply (3 lines)', one(ROWS[5])), card('Quote · as a mention (2–3 lines)', one(ROWS[5], true)),
  card('Mention · 2–3 lines', one(ROWS[4])), card('Likes · 1–2 lines + the post', one(ROWS[3])), card('Reposts · the same', one(ROWS[6])), card('Follows · 1–2 lines', one(ROWS[2])),
].join('')}</div>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1340px]"><div class="text-[26px] font-black">Notifications · round 7 — a layout per kind</div>
${note('From “A”. Each kind says only what it needs, in 3 lines at most: <b class="text-white">replies and quotes</b> keep who → “↳ replied to / quoted …” (grey) → their words; <b class="text-white">mentions</b> say “Mika mentioned you” in one line and give the text two; <b class="text-white">likes, reposts and follows</b> are one sentence (“Leo and Pat liked your reply”) plus, for likes and reposts, the post in grey; a <b class="text-white">busy post</b> says the counts in words and shows its newest reply. The coloured icon leaves the text — three places to choose from:')}
${row([phone(P(listOf('pic')), '1 · On the picture', 'A small coloured circle on the corner of the post’s picture'), phone(P(listOf('face')), '2 · On the newest face', 'The same circle on the photo of whoever did it last'), phone(P(listOf('inline')), '3 · Before the first line', 'A small coloured circle at the start of the first line')])}
<div class="text-[18px] font-black mt-8">Each kind, larger (icon on the picture)</div>
${note('Quotes two ways: like a reply (with what they quoted) or like a mention (shorter, the picture already shows which post).')}
${kinds}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-7.png'), fullPage: true });
  await browser.close();
})();
