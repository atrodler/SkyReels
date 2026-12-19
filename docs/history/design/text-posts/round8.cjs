// Text-only posts, round 8 (owner 2026-12-15): the big fitted words are "acceptable" but not comfortable for reading
// "tweets". A tweet reads well as a few lines of SMALL text. Four new ideas, each shown at real phone size (375 × 812),
// with a short post and a long one (or two screens).
// Run: node docs/history/design/text-posts/round8.cjs → reading.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => {
  if (!icons[n]) throw new Error('icon ' + n);
  return S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));
};

const W = 375, H = 812;
// Sample posts (mockup only).
const P = {
  short: { name: 'Nadia Romero', handle: 'nadia.bsky.social', time: '10m', av: ['#fde68a', '#f97316', '#9a3412'], likes: '345', replies: '28', reposts: '12',
    text: 'Spent the whole morning fixing a bug that turned out to be a missing comma. Programming is humbling. Anyway, coffee time ☕' },
  long: { name: 'Tomás Ibarra', handle: 'tomas.ibarra.dev', time: '2h', av: ['#a7f3d0', '#10b981', '#065f46'], likes: '1.2K', replies: '96', reposts: '210',
    text: 'Hot take: the best feature of a small social network is that you can actually finish your timeline. You read, you reply to three people you like, and you close the app. No infinite scroll guilt.<br><br>I don’t miss the firehose at all. I miss nothing about it.' },
  a: { name: 'Lucía Paz', handle: 'luciapaz.bsky.social', time: '4m', av: ['#c7d2fe', '#6366f1', '#312e81'], likes: '18', replies: '2', reposts: '1', text: 'gm ☀️ who else is up way too early?' },
  b: { name: 'Marc Duval', handle: 'marcd.bsky.social', time: '22m', av: ['#fecaca', '#ef4444', '#7f1d1d'], likes: '402', replies: '31', reposts: '57',
    text: 'Reminder that “I’ll do it later” is how I ended up with 214 open browser tabs and a vague sense of dread.' },
  c: { name: 'Ana Kim', handle: 'anakim.art', time: '1h', av: ['#fbcfe8', '#ec4899', '#831843'], likes: '88', replies: '9', reposts: '4',
    text: 'Finished the commission tonight. Six weeks, four sketches, one very patient client. Posting the final piece tomorrow in daylight because my lamp lies about colours.' },
  d: { name: 'Jon Ellis', handle: 'jonellis.bsky.social', time: '3h', av: ['#bae6fd', '#0ea5e9', '#0c4a6e'], likes: '2.3K', replies: '140', reposts: '380',
    text: 'The library near my place started lending tools. Drills, ladders, a sewing machine. This is the future I want.' },
};
const REPLIES = [
  { name: 'Ana Kim', handle: 'anakim.art', time: '8m', av: ['#fbcfe8', '#ec4899', '#831843'], likes: '41', text: 'The comma always wins. Always.' },
  { name: 'Marc Duval', handle: 'marcd.bsky.social', time: '6m', av: ['#fecaca', '#ef4444', '#7f1d1d'], likes: '23', text: 'Mine was a trailing space in a YAML file. Three hours. I still think about it.' },
  { name: 'Jon Ellis', handle: 'jonellis.bsky.social', time: '2m', av: ['#bae6fd', '#0ea5e9', '#0c4a6e'], likes: '9', text: 'Coffee is the real fix here' },
];

const av = (p, s) => `<span class="rounded-full flex-shrink-0 border border-white/15" style="width:${s}px;height:${s}px;background:radial-gradient(circle at 35% 30%,${p.av[0]},${p.av[1]} 55%,${p.av[2]})"></span>`;
const check = `<span class="inline-flex w-[14px] h-[14px] rounded bg-blue-500 items-center justify-center align-[-2px]">${I('Check', 10, 3.5)}</span>`;
const PROFILE_GLOW = 'radial-gradient(60% 40% at 18% 14%,rgba(234,108,24,.55),transparent 70%),radial-gradient(55% 35% at 85% 10%,rgba(20,140,150,.45),transparent 70%),radial-gradient(60% 40% at 60% 55%,rgba(120,60,160,.35),transparent 72%),radial-gradient(55% 40% at 15% 85%,rgba(200,150,60,.25),transparent 70%),#060607';
const GLOW2 = 'radial-gradient(60% 40% at 20% 12%,rgba(16,185,129,.45),transparent 70%),radial-gradient(55% 35% at 85% 20%,rgba(14,165,233,.35),transparent 70%),radial-gradient(60% 45% at 50% 80%,rgba(6,95,70,.35),transparent 72%),#050706';

const top = `<div class="absolute top-0 inset-x-0 h-[64px] pt-[10px] flex items-center justify-between px-3 z-30">
  <span class="w-11 h-11 rounded-full bg-black/40 border border-white/15 flex items-center justify-center">${I('Menu', 20)}</span>
  <span class="h-11 px-1 rounded-full bg-black/40 border border-white/15 flex items-center gap-1 text-[13px] font-bold"><span class="px-2.5 text-zinc-300">Following</span><span class="px-3 h-9 rounded-full bg-white text-black flex items-center">Discover</span>${I('Zap', 16, 2, 'mx-2 text-zinc-300')}</span>
  <span class="w-11 h-11 rounded-full bg-black/40 border border-white/15 flex items-center justify-center">${I('Bell', 19)}</span></div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[64px] bg-black flex items-center justify-around z-30 text-zinc-400">${I('House', 23, 2, 'text-white')}${I('Compass', 23)}<span class="w-12 h-10 rounded-2xl bg-white text-black flex items-center justify-center">${I('Plus', 22, 2.5)}</span>${I('MessageCircle', 23)}${I('User', 23)}</div>`;
const act = (n, t) => `<div class="flex flex-col items-center gap-0.5"><span class="w-11 h-11 rounded-full bg-black/30 border border-white/15 flex items-center justify-center">${I(n, 20)}</span>${t ? `<span class="text-[11px] font-bold">${t}</span>` : ''}</div>`;
const column = (p) => `<div class="absolute right-2.5 bottom-[84px] flex flex-col items-center gap-2.5 z-30">${I('Ellipsis', 20)}${act('Heart', p.likes)}${act('MessageCircle', p.replies)}${act('Repeat2', p.reposts)}${act('Share2', '')}</div>`;
// A tweet's own row of actions (small, under the text).
const inline = (p, cls = 'text-zinc-400', size = 17) => `<div class="flex items-center justify-between ${cls} text-[13px] font-medium pr-1">
  <span class="flex items-center gap-1.5">${I('MessageCircle', size)}${p.replies}</span><span class="flex items-center gap-1.5">${I('Repeat2', size)}${p.reposts}</span>
  <span class="flex items-center gap-1.5">${I('Heart', size)}${p.likes}</span><span class="flex items-center gap-1.5">${I('Share2', size)}</span>${I('Ellipsis', size)}</div>`;
const nameLine = (p, cls = '') => `<div class="flex items-baseline gap-1.5 min-w-0 ${cls}"><span class="font-bold text-[15px] text-white flex-shrink-0">${p.name}</span><span class="flex-shrink-0">${check}</span><span class="text-[14px] text-zinc-400 truncate min-w-0">@${p.handle} · ${p.time}</span></div>`;
const TXT = 'font-family:Inter,sans-serif;letter-spacing:-.005em';

const phone = (label, inner, bg = PROFILE_GLOW) => `<div><div class="text-[13px] font-black uppercase tracking-widest text-zinc-300 mb-2">${label}</div>
  <div class="relative rounded-[40px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">
  <div class="absolute inset-0" style="background:${bg}"></div>${inner}${top}${dock}</div></div>`;

// A · Tweet card: the post as a glass card, like a tweet, centred between the top buttons and the actions column.
const cardA = (p) => `<div class="absolute left-3 right-[68px] top-[76px] bottom-[84px] flex items-center z-20">
  <div class="w-full rounded-[22px] bg-black/45 backdrop-blur-xl border border-white/12 px-4 pt-4 pb-4" style="border-color:rgba(255,255,255,.12)">
    <div class="flex items-center gap-2.5">${av(p, 40)}<div class="min-w-0"><div class="font-bold text-[15px] truncate">${p.name} ${check}</div><div class="text-[13px] text-zinc-400 truncate">@${p.handle} · ${p.time}</div></div></div>
    <p class="mt-3 text-[17px] leading-[1.45] text-zinc-50" style="${TXT}">${p.text}</p>
  </div></div>`;

// B · Post + its best replies: the post on top in tweet size, actions under it, then the top replies.
const replyRow = (r) => `<div class="flex gap-2.5 py-3 border-t border-white/[.08]">${av(r, 32)}<div class="min-w-0 flex-1">${nameLine(r, '!text-[13px]')}<p class="text-[15px] leading-[1.4] text-zinc-200 mt-0.5" style="${TXT}">${r.text}</p>
  <div class="flex items-center gap-4 text-zinc-500 text-[12px] mt-1.5"><span class="flex items-center gap-1">${I('Heart', 14)}${r.likes}</span><span>${I('MessageCircle', 14)}</span></div></div></div>`;
const screenB = (p, n) => `<div class="absolute inset-x-0 top-[76px] bottom-[64px] px-4 z-20 flex flex-col">
  <div class="flex items-center gap-2.5">${av(p, 42)}<div class="min-w-0"><div class="font-bold text-[16px] truncate">${p.name} ${check}</div><div class="text-[13px] text-zinc-400 truncate">@${p.handle} · ${p.time}</div></div></div>
  <p class="mt-3 text-[19px] leading-[1.42] text-white" style="${TXT}">${p.text}</p>
  <div class="mt-3 mb-1">${inline(p, 'text-zinc-300', 19)}</div>
  <div class="mt-2 rounded-[20px] bg-black/40 border border-white/10 px-3.5 pt-2.5 pb-1">
    <div class="text-[11px] font-black uppercase tracking-widest text-zinc-400 pb-1 flex justify-between"><span>Top replies</span><span class="text-zinc-500 normal-case tracking-normal font-semibold">See all ${p.replies} ›</span></div>
    ${REPLIES.slice(0, n).map(replyRow).join('')}
  </div></div>`;

// C · Text pack: several text posts that come one after another in the feed share ONE screen, like a little timeline.
const packRow = (p, first) => `<div class="flex gap-3 py-3.5 ${first ? '' : 'border-t border-white/[.08]'}">${av(p, 40)}<div class="min-w-0 flex-1">${nameLine(p)}
  <p class="text-[16px] leading-[1.42] text-zinc-50 mt-0.5" style="${TXT}">${p.text}</p><div class="mt-2.5">${inline(p, 'text-zinc-500', 16)}</div></div></div>`;
const screenC = (list, pill) => `<div class="absolute inset-x-0 top-[72px] bottom-[64px] z-20 flex flex-col">
  <div class="mx-3 rounded-[24px] bg-black/55 backdrop-blur-xl border border-white/10 px-4 py-1">${list.map((p, i) => packRow(p, i === 0)).join('')}</div>
  <div class="mt-auto mb-3 mx-auto h-8 px-3.5 rounded-full bg-black/60 border border-white/15 text-[12px] font-bold text-zinc-300 flex items-center gap-1.5">${I('ChevronsUp', 15)}${pill}</div></div>`;

// D · Reading page: like a post opened on its own page (top-aligned, author first), text at reading size;
// the actions stay in their column, the free space below shows the start of the conversation.
const screenD = (p, n) => `<div class="absolute left-0 right-[64px] top-[78px] bottom-[64px] pl-5 pr-2 z-20 flex flex-col">
  <div class="flex items-center gap-3">${av(p, 46)}<div class="min-w-0"><div class="font-bold text-[16px] truncate">${p.name} ${check}</div><div class="text-[13.5px] text-zinc-400 truncate">@${p.handle}</div></div></div>
  <p class="mt-4 text-[21px] leading-[1.4] text-white font-[450]" style="${TXT}">${p.text}</p>
  <div class="mt-3 text-[13px] text-zinc-400">${p.time === '10m' ? '10:42 AM · Dec 15' : '8:15 AM · Dec 15'} · <span class="text-zinc-300 font-semibold">${p.likes}</span> likes</div>
  <div class="mt-auto mb-4">
    ${REPLIES.slice(0, n).map(r => `<div class="flex items-start gap-2 mb-2.5 opacity-90">${av(r, 24)}<div class="text-[14px] leading-[1.35] text-zinc-300 min-w-0"><span class="font-bold text-white">${r.name.split(' ')[0]}</span> ${r.text}</div></div>`).join('')}
    <div class="mt-3 h-11 rounded-full bg-white/[.07] border border-white/10 flex items-center px-4 text-[14px] text-zinc-500 gap-2">${av({ av: ['#e9d5ff', '#a855f7', '#581c87'] }, 22)}Reply to ${p.name.split(' ')[0]}…</div>
  </div></div>`;

const concept = (id, title, sub, phones, pros) => `<div class="mt-14"><div class="text-[26px] font-black">${id} · ${title}</div><div class="text-[15px] text-zinc-400 mt-1 max-w-[1180px] leading-snug">${sub}</div>
  <div class="flex gap-8 mt-5 items-start">${phones}<div class="w-[330px] text-[14px] leading-relaxed text-zinc-300 pt-7">${pros}</div></div></div>`;
const li = (good, t) => `<div class="flex gap-2 mb-2"><span class="${good ? 'text-emerald-400' : 'text-amber-400'} font-black">${good ? '+' : '–'}</span><span>${t}</span></div>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;450;500;600;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-10 w-[1280px]"><div class="text-[30px] font-black">Text-only posts · made for reading · round 8</div>
<div class="text-[15px] text-zinc-400 max-w-[1180px] mt-2 leading-snug">A tweet is comfortable because it is a few lines of small text (16–19 px, like X or Bluesky) next to who wrote it. Instead of making the words as big as the screen, these ideas keep tweet-sized text and use the rest of the screen for something worth reading. Phones at real size (375 × 812). Sample texts.</div>
${concept('A', 'Tweet card', 'The post as a tweet: a glass card with the author on top and the text at 17 px, centred on the author’s profile glow. The action column and the rest of the screen stay as they are.',
  phone('Short post', cardA(P.short) + column(P.short)) + phone('Long post', cardA(P.long) + column(P.long), GLOW2),
  li(1, 'Looks exactly like a tweet: instantly familiar, easy to read.') + li(1, 'Smallest change to the app: same buttons, same swipe.') + li(0, 'A short post leaves a lot of empty glow around the card.'))}
${concept('B', 'Post + best replies', 'Text posts are conversations, so the screen shows the post at 19 px with its own row of actions, and under it the top replies (the ones Bluesky ranks first). “See all” opens the comments drawer.',
  phone('Short post', screenB(P.short, 3)) + phone('Long post', screenB(P.long, 2), GLOW2),
  li(1, 'No empty space: every screen is full of things to read.') + li(1, 'You see the conversation without opening anything.') + li(0, 'Actions move under the text (like a tweet) instead of the right column.') + li(0, 'Loads the replies of each text post (one more request per post).'))}
${concept('C', 'Text pack', 'When text posts come one after another in a feed, they share one screen as a small timeline (as many as fit, 3–5). Swipe up and the next screen comes, as with any post. Photos and videos keep their own full screen.',
  phone('Screen 1', screenC([P.short, P.a, P.b], 'Swipe for the next 3')) + phone('Screen 2', screenC([P.c, P.d], 'Only 2 fit: a long one waits for the next screen')),
  li(1, 'Reads like Bluesky’s own timeline: many short texts, fast.') + li(1, 'Uses the screen best; a one-line “gm” no longer takes a whole page.') + li(0, 'The biggest change: one swipe moves past several posts; likes and replies are per row.') + li(0, 'Feeds of only text become a normal timeline (good or bad, your call).'))}
${concept('D', 'Reading page', 'Like a post opened on its own page: author first, then the text at 21 px from the top (no centring, no fitting), the time and likes. The space left shows the first replies and a reply box. The action column stays.',
  phone('Short post', screenD(P.short, 3) + column(P.short)) + phone('Long post', screenD(P.long, 2) + column(P.long), GLOW2),
  li(1, 'Calm and readable; always the same text size, so the eye learns where to look.') + li(1, 'Keeps the app’s buttons; replying is one tap away.') + li(0, 'Very long posts (300 chars) leave little room for replies.'))}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.evaluate(() => document.fonts.ready);
  await pg.waitForTimeout(300);
  await pg.screenshot({ path: path.join(__dirname, 'reading.png'), fullPage: true });
  await browser.close();
})();
