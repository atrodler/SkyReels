// Notifications panel, round 2 (owner 2026-12-10): compact variations of A · Grouped list,
// lots of information per row. Only things Bluesky really gives us (listNotifications
// reasons, reasonSubject → the post, author.viewer.following, isRead, indexedAt).
// Run: node docs/history/design/notifications/round2.cjs → options-2.png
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
const ic = (k, s = 14) => `<span class="${col(k)} flex-shrink-0">${I(BADGE[k][1], s, 2.5)}</span>`;
const g = (t) => `<span class="text-zinc-500">${t}</span>`;
const hd = head(gear, 9) + pills(['All', 'Mentions', 'Replies', 'Likes', 'Reposts', 'Follows']);
const summary = `<div class="flex items-center gap-3 px-4 h-[30px] border-b border-white/5 text-[10.5px] font-bold text-zinc-300 flex-shrink-0"><span class="text-zinc-500 font-semibold">Since last time</span>${ic('like', 12)}18 ${ic('repost', 12)}3 ${ic('reply', 12)}4 ${ic('follow', 12)}+2</div>`;
const sec = (t) => `<div class="px-4 pt-2 pb-1 text-[9.5px] font-black uppercase tracking-[0.15em] text-zinc-500">${t}</div>`;

// V1 · One line per group (≈40 px): icon, mini faces, who + what + the post, time, picture.
const l1 = (k, ids, txt, t, { img, unread } = {}) => `<div class="flex items-center gap-2 px-3 h-[40px] border-b border-white/[0.04] ${unread ? 'bg-blue-500/[0.06]' : ''}">${ic(k)}${stack(ids, 20)}<span class="flex-1 min-w-0 truncate text-[11.5px] text-zinc-300">${txt}</span>${time(t)}${img === undefined ? '' : thumb(img, 28)}</div>`;
const v1 = panel(hd + summary + list(sec('New')
  + l1('like', [0, 1, 2], `${b('Ana, Leo')} +5 ${g('· Morning fog over the harbour')}`, '2m', { img: 0, unread: 1 })
  + l1('reply', [3], `${b('Sam')} “Where was this taken? The light is unreal”`, '12m', { img: 0, unread: 1 })
  + l1('follow', [4, 5], `${b('Jules, Noor')} followed you ${g('· 1 you follow back')}`, '1h', { unread: 1 })
  + l1('quote', [5], `${b('Noor')} “This is exactly the mood I want…”`, '1h', { img: 3, unread: 1 })
  + l1('like', [6, 2], `${b('Ravi, Mika')} +3 ${g('· Golden hour from the pier')}`, '2h', { img: 3, unread: 1 })
  + sec('Earlier')
  + l1('repost', [6], `${b('Ravi')} ${g('· Golden hour from the pier')}`, '3h', { img: 3 })
  + l1('like', [1, 7], `${b('Leo, Pat')} ${g('· your reply “Expose for the…”')}`, '5h')
  + l1('mention', [2], `${b('Mika')} “@you enter this photo contest!”`, '1d')
  + l1('like', [2, 3, 0], `${b('Mika, Sam')} +10 ${g('· A short thread on shooting…')}`, '1d', { img: 4 })
  + l1('repost', [5, 1], `${b('Noor, Leo')} ${g('· A short thread on shooting…')}`, '1d', { img: 4 })
  + l1('follow', [7], `${b('Pat')} followed you`, '2d')
  + l1('pack', [3], `${b('Sam')} joined with your starter pack ${g('· Photo people')}`, '3d')));

// V2 · Two lines (≈52 px): line 1 who + what + time, line 2 the post or the reply's text.
const l2 = (k, ids, top, sub, t, { img, unread, act, white } = {}) => `<div class="flex items-center gap-2.5 px-3 h-[52px] border-b border-white/[0.04] ${unread ? 'bg-blue-500/[0.06]' : ''}"><span class="relative flex-shrink-0 w-[46px] flex justify-center">${stack(ids, ids.length > 1 ? 24 : 30)}<span class="absolute -bottom-1.5 right-0 w-4 h-4 rounded-full ${BADGE[k][0]} border-2 border-[#050505] flex items-center justify-center">${I(BADGE[k][1], 8, 3, 'text-white')}</span></span>
  <div class="flex-1 min-w-0 leading-[1.3]"><div class="flex items-center gap-1 text-[11.5px] text-zinc-300"><span class="truncate">${top}</span><span class="ml-auto pl-1">${time(t)}</span></div><div class="text-[11px] truncate ${white ? 'text-white' : 'text-zinc-500'}">${sub}</div></div>${act || ''}${img === undefined ? '' : thumb(img, 36)}</div>`;
const mini = (t) => `<span class="h-6 px-2.5 rounded-full bg-white text-black text-[10px] font-bold flex items-center flex-shrink-0">${t}</span>`;
const v2 = panel(hd + list(sec('New')
  + l2('like', [0, 1, 2], `${b('Ana, Leo')} and 5 others liked`, 'Morning fog over the harbour, shot on the way…', '2m', { img: 0, unread: 1 })
  + l2('reply', [3], `${b('Sam')} replied`, 'Where was this taken? The light is unreal', '12m', { img: 0, unread: 1, white: 1 })
  + l2('follow', [4], `${b('Jules')} followed you`, '@jules.bsky.social · 1.2K followers', '1h', { unread: 1, act: mini('Follow back') })
  + l2('follow', [5], `${b('Noor')} followed you`, '@noor.bsky.social · you follow each other', '1h', { unread: 1 })
  + l2('quote', [5], `${b('Noor')} quoted`, 'This is exactly the mood I want for my next…', '1h', { img: 3, unread: 1, white: 1 })
  + sec('Earlier')
  + l2('repost', [6], `${b('Ravi')} reposted`, 'Golden hour from the pier', '3h', { img: 3 })
  + l2('like', [1, 7], `${b('Leo, Pat')} liked your reply`, 'Expose for the highlights, fog fools the meter.', '5h')
  + l2('mention', [2], `${b('Mika')} mentioned you`, '@you you should enter this photo contest!', '1d', { white: 1 })
  + l2('like', [2, 3, 0], `${b('Mika, Sam')} and 10 others liked`, 'A short thread on shooting in fog 🧵', '1d', { img: 4 })));

// V3 · One row per post of yours: every kind it got together, in counters.
const cnt = (k, n, on) => `<span class="flex items-center gap-[3px] text-[10.5px] font-bold ${on ? 'text-white' : 'text-zinc-400'}">${ic(k, 11)}${n}</span>`;
const l3 = (img, title, counts, who, t, unread) => `<div class="flex items-center gap-2.5 px-3 h-[56px] border-b border-white/[0.04] ${unread ? 'bg-blue-500/[0.06]' : ''}">${thumb(img, 40)}
  <div class="flex-1 min-w-0 leading-[1.3]"><div class="flex items-center gap-1"><span class="text-[11.5px] text-white font-semibold truncate">${title}</span><span class="ml-auto pl-1">${time(t)}</span></div>
  <div class="flex items-center gap-2.5 mt-0.5">${counts.map(([k, n]) => cnt(k, n, unread)).join('')}</div><div class="text-[10.5px] text-zinc-500 truncate">${who}</div></div></div>`;
const v3 = panel(hd + summary + list(sec('Your posts')
  + l3(0, 'Morning fog over the harbour', [['like', '+7'], ['repost', '+1'], ['reply', '+2'], ['quote', '+1']], 'Ana, Leo, Sam and 6 others', '2m', 1)
  + l3(3, 'Golden hour from the pier', [['like', '+5'], ['repost', '+1'], ['quote', '+1']], 'Noor, Ravi, Mika and 4 others', '1h', 1)
  + l3(4, 'A short thread on shooting in fog', [['like', '+12'], ['repost', '+2']], 'Mika, Sam, Noor and 11 others', '1d')
  + l3(2, 'Morning walk, part 2', [['like', '+3'], ['reply', '+1']], 'Jules, Pat and Ravi', '3d')
  + l3(1, 'Blue hour on the river', [['like', '+9'], ['repost', '+3'], ['quote', '+1']], 'Leo, Ana, Noor and 10 others', '4d')
  + `<div class="flex items-center gap-2.5 px-3 h-[48px] border-b border-white/[0.04]"><span class="w-10 h-10 rounded-lg bg-white/[0.05] border border-white/10 flex items-center justify-center text-zinc-400 flex-shrink-0">${I('MessageCircle', 16)}</span><div class="flex-1 min-w-0 leading-[1.3]"><div class="flex"><span class="text-[11.5px] text-white font-semibold truncate">Your reply to @leo</span><span class="ml-auto">${time('5h')}</span></div><div class="flex items-center gap-2.5 mt-0.5">${cnt('like', '+2')}</div></div></div>`
  + sec('People') + `<div class="flex items-center gap-2.5 px-3 h-[48px] border-b border-white/[0.04] bg-blue-500/[0.06]">${ic('follow', 16)}${stack([4, 5, 7], 24)}<div class="flex-1 min-w-0 text-[11.5px] text-zinc-300 truncate">${b('Jules, Noor')} +1 followed you</div>${mini('See')}</div>`
  + `<div class="flex items-center gap-2.5 px-3 h-[48px] border-b border-white/[0.04]">${ic('mention', 16)}${av(2, 24)}<div class="flex-1 min-w-0 leading-[1.3]"><div class="text-[11.5px] text-zinc-300">${b('Mika')} mentioned you ${time('1d')}</div><div class="text-[11px] text-white truncate">@you you should enter this photo contest!</div></div></div>`));

// V4 · Grid of 2 lines with a time rail on the left: the most per screen, still readable.
const l4 = (t, k, txt, sub, { img, unread } = {}) => `<div class="flex items-center gap-2 px-3 h-[38px] ${unread ? 'bg-blue-500/[0.06]' : ''}"><span class="w-7 text-[9.5px] text-zinc-500 text-right flex-shrink-0">${t}</span><span class="w-[3px] self-stretch ${unread ? 'bg-blue-500' : 'bg-white/[0.06]'}"></span>${ic(k, 13)}<div class="flex-1 min-w-0 leading-[1.25]"><div class="text-[11px] text-zinc-300 truncate">${txt}</div>${sub ? `<div class="text-[10px] text-zinc-500 truncate">${sub}</div>` : ''}</div>${img === undefined ? '' : thumb(img, 26)}</div>`;
const v4 = panel(hd + summary + list(`<div class="pt-1">`
  + l4('2m', 'like', `${b('Ana, Leo')} +5 liked`, 'Morning fog over the harbour', { img: 0, unread: 1 })
  + l4('12m', 'reply', `${b('Sam')}: <span class="text-white">Where was this taken? The light…</span>`, 'on Morning fog over the harbour', { img: 0, unread: 1 })
  + l4('1h', 'follow', `${b('Jules, Noor')} followed you`, '', { unread: 1 })
  + l4('1h', 'quote', `${b('Noor')}: <span class="text-white">This is exactly the mood…</span>`, 'quoting Golden hour from the pier', { img: 3, unread: 1 })
  + l4('2h', 'like', `${b('Ravi, Mika')} +3 liked`, 'Golden hour from the pier', { img: 3, unread: 1 })
  + l4('3h', 'repost', `${b('Ravi')} reposted`, 'Golden hour from the pier', { img: 3 })
  + l4('5h', 'like', `${b('Leo, Pat')} liked your reply`, 'Expose for the highlights, fog fools…')
  + l4('1d', 'mention', `${b('Mika')}: <span class="text-white">@you enter this photo contest!</span>`, '')
  + l4('1d', 'like', `${b('Mika, Sam')} +10 liked`, 'A short thread on shooting in fog', { img: 4 })
  + l4('1d', 'repost', `${b('Noor, Leo')} reposted`, 'A short thread on shooting in fog', { img: 4 })
  + l4('2d', 'follow', `${b('Pat')} followed you`, '')
  + l4('3d', 'pack', `${b('Sam')} joined via your starter pack`, 'Photo people')
  + l4('3d', 'like', `${b('Jules')} liked`, 'Morning walk, part 2', { img: 2 }) + '</div>'));

// Swipe on a row (V1–V4): the quick actions, without leaving the list.
const swipe = panel(hd + list(sec('New') + `<div class="relative h-[52px] border-b border-white/[0.04] overflow-hidden"><div class="absolute inset-y-0 right-0 flex"><span class="w-[52px] bg-blue-500 flex flex-col items-center justify-center text-[8.5px] font-bold gap-0.5">${I('MessageCircle', 15)}Reply</span><span class="w-[52px] bg-pink-600 flex flex-col items-center justify-center text-[8.5px] font-bold gap-0.5">${I('Heart', 15)}Like</span><span class="w-[52px] bg-zinc-700 flex flex-col items-center justify-center text-[8.5px] font-bold gap-0.5">${I('BellOff', 15)}Mute</span></div>
  <div class="absolute inset-y-0 left-[-156px] right-[156px] bg-[#0b0f17]">${l2('reply', [3], `${b('Sam')} replied`, 'Where was this taken? The light is unreal', '12m', { img: 0, unread: 1, white: 1 })}</div></div>`
  + l2('like', [0, 1, 2], `${b('Ana, Leo')} and 5 others liked`, 'Morning fog over the harbour, shot on the way…', '2m', { img: 0, unread: 1 })
  + l2('follow', [4], `${b('Jules')} followed you`, '@jules.bsky.social · 1.2K followers', '1h', { unread: 1, act: mini('Follow back') })
  + l2('quote', [5], `${b('Noor')} quoted`, 'This is exactly the mood I want for my next…', '1h', { img: 3, unread: 1, white: 1 }) + sec('Earlier')
  + l2('repost', [6], `${b('Ravi')} reposted`, 'Golden hour from the pier', '3h', { img: 3 })
  + l2('like', [1, 7], `${b('Leo, Pat')} liked your reply`, 'Expose for the highlights, fog fools the meter.', '5h')
  + l2('mention', [2], `${b('Mika')} mentioned you`, '@you you should enter this photo contest!', '1d', { white: 1 })
  + l2('like', [2, 3, 0], `${b('Mika, Sam')} and 10 others liked`, 'A short thread on shooting in fog 🧵', '1d', { img: 4 })));
const phone = (inner, label, sub = '') => `<div style="width:${W}px"><div class="text-[10.5px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[10.5px] text-zinc-500 mb-2 leading-tight h-[42px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;
const note = (t) => `<div class="text-[12.5px] text-zinc-400 leading-relaxed max-w-[1250px] mt-1">${t}</div>`;
const row = (xs) => `<div class="flex gap-6 mt-4 items-start">${xs.join('')}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1340px]"><div class="text-[26px] font-black">Notifications · round 2 · compact grouped list</div>
${note('Four ways to fit more in the same screen. Today: 9 rows per screen with one fact each; these: 11–14 rows, each with who, what, which post and when. “Since last time” sums up everything new in one line. Same fixes as round 1 (right type for mentions and starter packs, picture of the post).')}
${row([phone(v1, 'V1 · One line', '≈40 px per row: icon, faces, names, the post’s title, time, picture. 13 rows per screen'), phone(v2, 'V2 · Two lines', '≈52 px: line 1 who and what, line 2 the post or the reply’s text in white. “Follow back” inside the row'), phone(v3, 'V3 · By post', 'One row per post of yours with all it got (+7 ♥ +1 ↻ +2 replies) and who. Follows and mentions below'), phone(v4, 'V4 · Time rail', '≈38 px with the time on the left and a blue bar for unread: the most per screen. 13+ rows')])}
${row([phone(swipe, 'Swipe a row left', 'Quick actions without opening anything: reply, like, mute that thread. Works with any version')])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-2.png'), fullPage: true });
  await browser.close();
})();
