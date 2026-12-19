// Search page, round 3 (owner 2026-12-09): mixed results in rows of at most 3 lines, like today's cards:
// a feed (image · name / description / @creator · likes · info + save), a person (photo · name / @handle /
// posts · followers · following · Follow), a post (still preview · @handle + day / text on 2 lines).
// Run: node docs/history/design/search/round3.cjs → options-3.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const AV = ['radial-gradient(circle at 35% 30%,#fde68a,#f59e0b 55%,#9a3412)', 'radial-gradient(circle at 35% 30%,#fecaca,#ef4444)',
  'radial-gradient(circle at 35% 30%,#bbf7d0,#16a34a)', 'radial-gradient(circle at 35% 30%,#bae6fd,#0284c7)',
  'radial-gradient(circle at 35% 30%,#ddd6fe,#7c3aed)', 'radial-gradient(circle at 35% 30%,#a5f3fc,#0891b2)'];
const PH = ['linear-gradient(160deg,#7c2d12,#fb923c 55%,#fde68a)', 'linear-gradient(160deg,#0f172a,#334155 50%,#94a3b8)',
  'linear-gradient(200deg,#422006,#a16207 45%,#fef3c7)', 'linear-gradient(140deg,#052e16,#16a34a 55%,#d9f99d)',
  'linear-gradient(170deg,#082f49,#0ea5e9 60%,#e0f2fe)', 'linear-gradient(130deg,#4c1d95,#db2777 50%,#facc15)',
  'linear-gradient(150deg,#1e1b4b,#6366f1 60%,#c7d2fe)', 'linear-gradient(200deg,#3f0d12,#e11d48 50%,#fda4af)', 'linear-gradient(120deg,#022c22,#14b8a6 60%,#ccfbf1)'];
const face = (av, s = 26) => `<span class="inline-block rounded-full flex-shrink-0 border border-black/40" style="width:${s}px;height:${s}px;background:${av}"></span>`;
const pill = (h) => `<span class="h-[18px] inline-flex items-center rounded-full border bg-black/60 border-white/10 px-2 text-[9px] font-bold text-white">${h}</span>`;
const cap = (t) => `<div class="text-[10px] font-black text-white/35 uppercase tracking-[0.18em]">${t}</div>`;

// The app around the page: menu, the search field, bell; the dock.
const topbar = (q, { sort } = {}) => `<div class="absolute top-0 inset-x-0 h-[52px] z-20 flex items-start pt-[7px] px-[10px] gap-[7px] bg-[#0a0a0a]/90 border-b border-white/5">
  <span class="w-10 h-10 rounded-full bg-black/60 border border-white/20 flex items-center justify-center">${I('Menu', 18)}</span>
  <div class="flex-1 h-10 rounded-full bg-black/60 border border-white/20 flex items-center px-3 gap-2">${I('Search', 15, 2, 'text-zinc-500')}
    <span class="flex-1 min-w-0 truncate whitespace-nowrap text-[13px] font-bold ${q ? 'text-white' : 'text-zinc-600'}">${q || 'Search Bluesky'}${q ? '<span class="inline-block w-[1.5px] h-[14px] bg-blue-400 align-middle ml-px"></span>' : ''}</span>
    ${sort ? `<span class="h-7 px-2 rounded-full bg-white/10 text-[10px] font-black flex items-center gap-1">${I('ArrowDownUp', 11)}${sort}</span>` : ''}
    <span class="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-zinc-300">${I('X', 14)}</span></div>
  <span class="relative w-10 h-10 rounded-full bg-black/60 border border-white/20 flex items-center justify-center">${I('Bell', 18)}<span class="absolute top-2 right-2.5 w-1.5 h-1.5 rounded-full bg-red-500"></span></span></div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[62px] z-20 bg-black/80 border-t border-white/5 flex items-center justify-around px-3 text-zinc-400">
  ${I('House', 20)}<span class="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center text-white">${I('Compass', 20)}</span><span class="w-12 h-9 rounded-xl bg-white text-black flex items-center justify-center">${I('Plus', 20, 2.5)}</span>${I('MessageCircle', 20)}${I('User', 20)}</div>`;
const phone = (inner, label, sub = '') => `<div class="w-[340px]"><div class="text-[10px] font-black uppercase tracking-widest text-zinc-400 mb-0.5">${label}</div><div class="text-[10.5px] text-zinc-500 mb-1.5 h-[30px] leading-tight">${sub}</div>
  <div class="relative w-[340px] h-[720px] rounded-[34px] overflow-hidden bg-[#050505] border border-white/10 text-white">${inner}${dock}</div></div>`;
const body = (html, top = 52) => `<div class="absolute inset-x-0 bottom-[62px] overflow-hidden" style="top:${top}px">${html}</div>`;


const PIC = 48; // the picture on the left, the same for every kind
const pic = { person: (a) => `<span class="rounded-full flex-shrink-0 border border-black/40" style="width:${PIC}px;height:${PIC}px;background:${AV[a]}"></span>`,
  feed: (p) => `<span class="rounded-xl flex-shrink-0" style="width:${PIC}px;height:${PIC}px;background:${PH[p]}"></span>`,
  post: (p, b = '') => p === 'text'
    ? `<span class="relative rounded-lg flex-shrink-0 bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-500" style="width:${PIC}px;height:${PIC}px">${I('TextAlignStart', 20)}</span>`
    : `<span class="relative rounded-lg flex-shrink-0 overflow-hidden" style="width:${PIC}px;height:${PIC}px;background:${PH[p]}">${b}</span>` };
const vb = `<span class="absolute inset-0 flex items-center justify-center"><span class="w-5 h-5 rounded-full bg-black/55 flex items-center justify-center">${I('Play', 9, 3, 'fill-white')}</span></span>`;
const nb = (n) => `<span class="absolute top-0.5 right-0.5 text-[7.5px] font-black bg-black/60 rounded px-1">1/${n}</span>`;
const L1 = (t, right = '') => `<div class="flex items-center gap-2 h-[17px]"><span class="flex-1 min-w-0 truncate text-[13px] font-bold">${t}</span>${right}</div>`;
const L = (t, cls = 'text-zinc-400') => `<div class="truncate text-[11.5px] leading-[16px] ${cls}">${t}</div>`;
const num = (n, l) => `<b class="text-zinc-300 font-bold">${n}</b> ${l}`;
const followBtn = (on) => on ? `<span class="h-[22px] px-2.5 rounded-full bg-white/10 border border-white/10 text-zinc-300 text-[10px] font-bold flex items-center flex-shrink-0">Following</span>` : `<span class="h-[22px] px-3 rounded-full bg-white text-black text-[10px] font-bold flex items-center flex-shrink-0">Follow</span>`;
const feedBtns = (saved) => `<span class="flex items-center gap-1 flex-shrink-0"><span class="w-[22px] h-[22px] rounded-full flex items-center justify-center text-zinc-500">${I('Info', 15)}</span><span class="w-[26px] h-[22px] rounded-md flex items-center justify-center ${saved ? 'bg-blue-600 text-white' : 'bg-white/10 text-zinc-300'}">${I('Bookmark', 12, 2, saved ? 'fill-current' : '')}</span></span>`;

const person = (a, name, h, posts, fol, fing, { on, rel } = {}) => ({ left: pic.person(a), lines: [L1(name, followBtn(on)), L(`@${h}${rel ? ` <span class="ml-1 text-[9px] font-bold text-zinc-300 bg-white/10 rounded px-1 py-px">${rel}</span>` : ''}`, 'text-zinc-500'), L(`${num(posts, 'posts')} · ${num(fol, 'followers')} · ${num(fing, 'following')}`, 'text-zinc-500 text-[10.5px]')] });
const feed = (p, name, desc, h, likes, saved) => ({ left: pic.feed(p), lines: [L1(name, feedBtns(saved)), L(desc), L(`by @${h} · ${num(likes, 'likes')}`, 'text-zinc-500 text-[10.5px]')] });
const postR = (p, h, day, text, badge) => ({ left: pic.post(p, badge), lines: [L1(`<span class="text-[12px] text-zinc-300">@${h}</span>`, `<span class="text-[10.5px] text-zinc-500 font-semibold flex-shrink-0">${day}</span>`), `<div class="text-[12px] leading-[16px] text-zinc-200" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">${text}</div>`] });

const inner = (r) => `${r.left}<div class="flex-1 min-w-0 flex flex-col justify-center gap-[1px]">${r.lines.join('')}</div>${r.right ? `<div class="flex items-center gap-1">${r.right}</div>` : ''}`;
const asCards = (rs) => `<div class="space-y-1.5">${rs.map((r) => `<div class="flex items-center gap-3 rounded-2xl bg-white/[0.04] border border-white/10 px-2.5 h-[68px]">${inner(r)}</div>`).join('')}</div>`;
const asRows = (rs) => `<div class="rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden">${rs.map((r, i) => `<div class="flex items-center gap-3 px-2.5 h-[66px] ${i < rs.length - 1 ? 'border-b border-white/5' : ''}">${inner(r)}</div>`).join('')}</div>`;

const RES = {
  lucia: person(0, 'Lucía Photo', 'lucia.bsky.social', '1.8K', '12.4K', 310, { rel: 'Follows you' }),
  sky: person(3, 'Sky Watch', 'skywatch.bsky.social', 640, '3.4K', 88, { on: true }),
  club: person(5, 'Photo Club BA', 'photoclub.ar', 210, '2.1K', 45),
  sofi: person(4, 'Sofía Ruiz', 'sofi.bsky.social', '1.1K', 980, 400),
  fPhoto: feed(2, 'Photography', 'The best photos on Bluesky, no text-only posts.', 'bob.bsky.social', '12K', true),
  fFilm: feed(7, 'Film Photography', 'Analog only: 35 mm, medium format, instant.', 'analog.club', '3.2K', false),
  p1: postR(4, 'lucia.bsky.social', 'Dec 9', 'Morning fog over the harbour, shot on the way to work. <span class="text-blue-400">#photography</span>', nb(2)),
  p2: postR('text', 'mateo.ar', 'Dec 8', 'Any tips for street photography at night? My shots always come out blurry, even at 1/60.'),
  p3: postR(6, 'skywatch.bsky.social', 'Dec 9', 'Tonight’s aurora from the lake, 8 s exposure. Sound on 🔊', vb),
  p4: postR(2, 'analog.club', 'Dec 7', 'Portra 400 vs Ektar for snow? Our members voted, results inside.'),
  p5: postR(8, 'sofi.bsky.social', 'Nov 30', 'First roll from my grandfather’s camera. Not bad for 1972!', nb(4)),
  p6: postR('text', 'photoclub.ar', 'Mar 3, 2025', 'Photo walk this Saturday at 10, meeting point Plaza Dorrego.'),
};
const filters = (on, sort = true) => `<div class="absolute bottom-3 inset-x-0 flex justify-center gap-1.5 z-10">
  <div class="h-[40px] rounded-full bg-black/60 backdrop-blur-xl border border-white/15 flex items-center p-1 gap-0.5 shadow-2xl">${['All', 'Users', 'Posts', 'Feeds'].map((t) => `<span class="h-full px-3 rounded-full flex items-center text-[11px] font-bold ${t === on ? 'bg-white text-black' : 'text-white/60'}">${t}</span>`).join('')}</div>
  ${sort ? `<div class="h-[40px] rounded-full bg-black/60 backdrop-blur-xl border border-white/15 flex items-center px-3 gap-1 text-[11px] font-bold shadow-2xl">${I('ArrowDownUp', 12)}Top</div>` : ''}</div>`;
const page = (content, on, sort) => `${topbar('photography')}${body(`<div class="px-2.5 pt-2.5 h-full overflow-hidden">${content}</div><div class="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#050505] to-transparent"></div>${filters(on, sort)}`)}`;
const mixed = [RES.lucia, RES.fPhoto, RES.p1, RES.p2, RES.sky, RES.p3, RES.p4, RES.fFilm, RES.p5];
const allCards = page(asCards(mixed), 'All', true);
const allRows = page(asRows(mixed), 'All', true);
const posts = page(asCards([RES.p1, RES.p3, RES.p2, RES.p5, RES.p4, RES.p6, postR(0, 'lucia.bsky.social', 'Nov 28', 'Harbour cranes at golden hour, three frames.', nb(3)), postR(5, 'mateo.ar', 'Nov 27', 'Night street, finally sharp! Thanks for all the tips 🙏')]), 'Posts', true);
const users = page(asCards([RES.lucia, RES.sky, RES.club, RES.sofi, person(1, 'Lucía Fotógrafa', 'luciafoto.com.ar', 320, 870, 512), person(2, 'Mateo R.', 'mateo.ar', 890, 640, 700, { rel: 'Follows you' })]), 'Users', false);

// Close-up: the three kinds, bigger, with what each line is.
const zoom = (r, label, lines) => `<div class="flex items-center gap-6"><div class="w-[360px] scale-[1.35] origin-left"><div class="flex items-center gap-3 rounded-2xl bg-white/[0.04] border border-white/10 px-2.5 h-[68px]">${inner(r)}</div></div>
  <div class="ml-[140px] text-[11.5px] text-zinc-400 leading-relaxed"><b class="text-zinc-200">${label}</b><br>${lines}</div></div>`;

const note = (t) => `<div class="text-[12px] text-zinc-400 leading-relaxed max-w-[1440px]">${t}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1520px]"><div class="text-[26px] font-black">Search page · round 3 · results in 3 lines</div>
${note('As today’s cards: the picture on the left, at most 3 lines. The buttons sit on the right of the first line (like a post’s day), so lines 2 and 3 use the whole width and the numbers fit. Each kind has its own shape on the left, so no “Person / Post / Feed” tag is needed: <b class="text-zinc-200">round = person</b>, <b class="text-zinc-200">rounded square = feed</b>, <b class="text-zinc-200">square = post</b> (its photo or the video’s still frame; a text-only post shows a text icon of the same size).')}
<div class="mt-6 text-[19px] font-black mb-3">1 · The three kinds</div>
<div class="space-y-9 pl-1">
${zoom(RES.fPhoto, 'Feed', '1 · its name<br>2 · its description (one line, ends in …)<br>3 · by @creator · likes<br>On the right of line 1: ⓘ opens its details, the bookmark saves it (blue = saved).')}
${zoom(RES.lucia, 'Person', '1 · full name<br>2 · @handle (+ “Follows you” when they do)<br>3 · posts · followers · following<br>On the right of line 1: Follow, or Following when you already do (a tap unfollows).')}
${zoom(RES.p3, 'Post', '1 · @handle, and on the right the day (no time; the year only if it isn’t this one)<br>2–3 · its text, ending in … if longer<br>Left: its first photo or the video’s frame, with ▶ for a video and 1/n for several photos.')}
${zoom(RES.p2, 'Post with text only', 'The same, with the text icon on the left.')}
</div>
<div class="mt-12 text-[19px] font-black mb-1">2 · The page</div>
${note('Two ways for the same rows: <b class="text-zinc-200">separate cards</b> (like today, a small gap between them) or <b class="text-zinc-200">one box with lines between</b> (a bit more fits). The filters float at the bottom: All · Users · Posts · Feeds, and Top / Latest for posts.')}
<div class="flex gap-[26px] mt-3">${phone(allCards, 'All · separate cards')}${phone(allRows, 'All · one box')}${phone(posts, 'Posts filter')}${phone(users, 'Users filter', '')}</div>
${note('<br><b class="text-zinc-200">Suggestions:</b> (1) Bluesky gives feeds no subscriber number: what today shows as “subs” is really its likes, so line 3 says “likes”. (2) Bluesky’s search gives people without their numbers: the app would read them in one extra request per page (real numbers, they may appear a moment later). (3) A tap on a post opens it full screen and lets you swipe through the other posts found, like Explore.')}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1580, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-3.png'), fullPage: true });
  await browser.close();
})();
