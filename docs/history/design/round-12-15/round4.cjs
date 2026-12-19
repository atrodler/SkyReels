// Owner 2026-12-15, round 4: grid badges (carousel vs thread), the carousel pill with only dots, the starter pack
// drawer (fixed header, scrolling box, Follow all confirmation) and a colour for the pinned links.
//  grid-badges.png, carousel-dots.png, starter-pack.png, pinned-color.png
// Run: node docs/history/design/round-12-15/round4.cjs
const path = require('path');
const { chromium } = require('playwright');
const { W, PH, LUCIA, ME, BOB, svg, I, handlePill, dock, phone, page } = require('./parts.cjs');

Object.assign(I, {
  thread: '<circle cx="12" cy="4.5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19.5" r="2.2"/><path d="M12 6.7v3.1M12 14.2v3.1"/>',
  play: '<path d="M6 3l14 9-14 9z" fill="currentColor" stroke="none"/>',
  userplus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
});
const av = (bg, s = 26, extra = '') => `<div class="rounded-full shrink-0 ${extra}" style="width:${s}px;height:${s}px;background:${bg}"></div>`;

// ── 1 · Grid tiles ────────────────────────────────────────────────────────────────────────────────────────
const BADGE = 'absolute h-[18px] px-1.5 rounded-full bg-black/55 backdrop-blur flex items-center gap-1 text-[9px] font-bold text-white';
const dotsRow = (n) => `<span class="flex gap-[3px]">${Array.from({ length: Math.min(n, 5) }, (_, k) => `<span class="w-1 h-1 rounded-full ${k ? 'bg-white/45' : 'bg-white'}"></span>`).join('')}</span>`;
const tile = (bg, likes, badges, label) => `<div class="flex flex-col gap-1"><div class="relative aspect-[3/4] rounded-[12px] overflow-hidden" style="background:${bg}">
  <div class="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent"></div>${badges}
  <div class="absolute bottom-2 left-2 flex items-center gap-1 text-white">${svg(I.heart, 10)}<span class="text-[10px] font-bold">${likes}</span></div></div>
  <div class="text-[9px] text-zinc-500 text-center leading-tight">${label}</div></div>`;
const grid = (kinds) => `<div class="absolute inset-0 bg-black"></div><div class="absolute inset-x-0 top-0 h-[64px] flex items-end px-4 pb-2 text-[13px] font-extrabold">bob.mock.test · Posts</div>
  <div class="absolute inset-x-2 top-[72px] grid grid-cols-3 gap-1.5">${kinds.map(([bg, likes, b, l]) => tile(bg, likes, b, l)).join('')}</div>`;
const video = `<span class="${BADGE} top-1.5 right-1.5 px-[5px]">${svg(I.play, 9)}</span>`;
const TODAY = [
  [PH.sea, 345, '', 'Photo'],
  [PH.sunset, 120, `<span class="${BADGE} top-1.5 right-1.5">${svg(I.layers, 10)} 3</span><span class="absolute bottom-2.5 right-2">${dotsRow(3)}</span>`, 'Carousel (3 photos)'],
  [PH.night, 88, '', 'Thread (4 posts) — no sign'],
  [PH.forest, 51, video, 'Video'],
  [PH.flowers, 230, `<span class="${BADGE} top-1.5 right-1.5">${svg(I.layers, 10)} 4</span><span class="absolute bottom-2.5 right-2">${dotsRow(4)}</span>`, 'Carousel + thread'],
  [PH.desert, 19, '', 'Photo'],
];
// G1: one pill bottom right, a different icon each: ▣ photos, ⋮ (dots joined by a line) posts of the thread.
const g1c = (n) => `<span class="${BADGE} bottom-1.5 right-1.5">${svg(I.layers, 10)} ${n}</span>`;
const g1t = (n) => `<span class="${BADGE} bottom-1.5 right-1.5">${svg(I.thread, 11)} ${n}</span>`;
const g1b = (p, t) => `<span class="${BADGE} bottom-1.5 right-1.5">${svg(I.layers, 10)} ${p}<span class="w-px h-2.5 bg-white/30"></span>${svg(I.thread, 11)} ${t}</span>`;
const G1 = [[PH.sea, 345, '', 'Photo'], [PH.sunset, 120, g1c(3), '▣ 3 photos'], [PH.night, 88, g1t(4), '⋮ 4 posts'], [PH.forest, 51, video, 'Video (top right, as today)'], [PH.flowers, 230, g1b(4, 3), 'Both in one pill'], [PH.desert, 19, '', 'Photo']];
// G2: how they move. Photos go sideways → a row of dots; a thread is posts one after another → a stack of bars + count.
const bars = (n) => `<span class="flex flex-col gap-[2px]">${Array.from({ length: Math.min(n, 4) }, (_, k) => `<span class="w-2.5 h-[2px] rounded-full ${k ? 'bg-white/45' : 'bg-white'}"></span>`).join('')}</span>`;
const g2c = (n) => `<span class="${BADGE} bottom-1.5 right-1.5 px-2">${dotsRow(n)}</span>`;
const g2t = (n) => `<span class="${BADGE} bottom-1.5 right-1.5">${bars(n)} ${n}</span>`;
const G2 = [[PH.sea, 345, '', 'Photo'], [PH.sunset, 120, g2c(3), '• • • photos (sideways)'], [PH.night, 88, g2t(4), '≡ 4 posts of the thread'], [PH.forest, 51, video, 'Video'], [PH.flowers, 230, `<span class="${BADGE} bottom-1.5 right-1.5 px-2">${dotsRow(4)}<span class="w-px h-2.5 bg-white/30"></span>${bars(3)} 3</span>`, 'Both in one pill'], [PH.desert, 19, '', 'Photo']];
// G3: carousel stays top right as today (without the dots); the thread bottom right with its own word.
const g3t = (n) => `<span class="${BADGE} bottom-1.5 right-1.5">${svg(I.thread, 11)} 1/${n}</span>`;
const G3 = [[PH.sea, 345, '', 'Photo'], [PH.sunset, 120, `<span class="${BADGE} top-1.5 right-1.5">${svg(I.layers, 10)} 3</span>`, 'Carousel: top right'], [PH.night, 88, g3t(4), 'Thread: bottom right'], [PH.forest, 51, video, 'Video'], [PH.flowers, 230, `<span class="${BADGE} top-1.5 right-1.5">${svg(I.layers, 10)} 4</span>${g3t(3)}`, 'One in each corner'], [PH.desert, 19, '', 'Photo']];
const GH = 420;
const gridPage = page('Grid tiles · a carousel and a thread, told apart',
  'Today a carousel shows ▣ 3 at the top right and dots at the bottom right; a thread shows nothing. The count of a thread needs one small request per tile that has replies (asked only for tiles on screen, kept, and reused when the post opens). Same in the profile, Explore and Search grids.',
  [phone(grid(TODAY), 'Today', 'A thread looks like any other post', GH),
   phone(grid(G1), 'G1 · One pill, two icons', 'Both bottom right: ▣ = photos, ⋮ (three joined dots) = posts of a thread', GH),
   phone(grid(G2), 'G2 · How they move', 'Photos: a row of dots (they slide sideways). Thread: stacked lines + how many', GH),
   phone(grid(G3), 'G3 · One corner each', 'Carousel stays at the top right as today; the thread "⋮ 1/4" goes bottom right', GH)]);

// ── 2 · The carousel pill: only dots, the active one with its number ─────────────────────────────────────
const shot = (pill) => `<div class="absolute inset-0" style="background:${PH.sunset}"></div><div class="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent"></div>
  <div class="absolute top-[7px] left-3 w-10 h-10 rounded-full bg-black/60 border border-white/20 flex items-center justify-center">${svg(I.menu, 18)}</div>
  <div class="absolute top-[7px] left-1/2 -translate-x-1/2 h-10 px-1 rounded-full bg-black/60 border border-white/20 flex items-center"><span class="px-3 text-[12px] font-bold">Following</span><span class="h-8 px-3 rounded-full bg-white text-black text-[12px] font-bold flex items-center">Mock Photos</span></div>
  <div class="absolute top-[7px] right-3 w-10 h-10 rounded-full bg-black/60 border border-white/20 flex items-center justify-center">${svg(I.bell, 18)}</div>
  <div class="absolute z-20 top-[58px] left-1/2 -translate-x-1/2">${pill}</div>
  <div class="absolute left-3 bottom-[70px] flex items-center gap-2">${av(BOB, 34)}${handlePill('bob.mock.test')}</div>${dock(0)}`;
const PILL = 'h-6 px-2.5 rounded-full bg-black/45 backdrop-blur-xl border border-white/15 flex items-center gap-1.5 text-[11px] font-bold';
const today = `<div class="${PILL} gap-2">${svg(I.layers, 12)}2 / 3<span class="flex gap-1"><span class="w-[5px] h-[5px] rounded-full bg-white/40"></span><span class="w-[5px] h-[5px] rounded-full bg-white"></span><span class="w-[5px] h-[5px] rounded-full bg-white/40"></span></span></div>`;
const small = '<span class="w-[5px] h-[5px] rounded-full bg-white/40"></span>';
// D1: the active dot stretches into a little pill with the number.
const d1 = (i, n) => `<div class="${PILL}">${Array.from({ length: n }, (_, k) => k === i ? `<span class="h-[14px] min-w-[18px] px-1 rounded-full bg-white text-black text-[9px] font-black flex items-center justify-center">${k + 1}</span>` : small).join('')}</div>`;
// D2: the active dot is a round white dot with the number.
const d2 = (i, n) => `<div class="${PILL}">${Array.from({ length: n }, (_, k) => k === i ? `<span class="w-[15px] h-[15px] rounded-full bg-white text-black text-[9px] font-black flex items-center justify-center">${k + 1}</span>` : small).join('')}</div>`;
const threadDots = '<span class="flex gap-1"><span class="w-[5px] h-[5px] rounded-full bg-white/40"></span><span class="w-[5px] h-[5px] rounded-full bg-white"></span><span class="w-[5px] h-[5px] rounded-full bg-white/40"></span></span>';
const withThread = (inner) => inner.replace(`<div class="${PILL}">`, `<div class="${PILL}">${threadDots}<span class="w-px h-3 bg-white/25 mx-0.5"></span>`);
const states = (fn) => `<div class="absolute z-30 inset-x-0 top-[120px] flex flex-col items-center gap-3 text-[10px] text-zinc-300">
  <div class="flex flex-col items-center gap-1">${fn(0, 3)}<span>first of 3</span></div>
  <div class="flex flex-col items-center gap-1">${fn(4, 6)}<span>5th of 6</span></div>
  <div class="flex flex-col items-center gap-1">${withThread(fn(1, 4))}<span>in a thread: the thread's dots, a line, the photos</span></div></div>`;
const CH = 560;
const dotsPage = page('Open carousel · only dots, the number inside the active one',
  'The pill keeps its place (under Home\'s header, or inside a viewer\'s header), always centred. No icon and no "2 / 3": one dot per photo, and the dot of the photo on screen carries its number. In a thread, the thread\'s dots stay as they are (no numbers), then a thin line, then the photos.',
  [phone(shot(today), 'Today', 'Icon, "2 / 3" and the dots', CH),
   phone(shot(d1(1, 3)) + states(d1), 'D1 · A little pill with the number', 'The active dot stretches into a small white pill: 2', CH),
   phone(shot(d2(1, 3)) + states(d2), 'D2 · A round dot with the number', 'The active dot grows into a white circle: ②', CH)]);

// ── 3 · Starter pack drawer ────────────────────────────────────────────────────────────────────────────
const behind = `<div class="absolute inset-0" style="background:${PH.night};filter:brightness(.4)"></div><div class="absolute inset-0 bg-black/60"></div>`;
const PEOPLE = [['Lucía Fernández', 'lucia.photo', LUCIA, 0], ['Kenji Mori', 'kenji.art', ME, 1], ['Ana Costa', 'anacosta.bsky.social', BOB, 0], ['Tom Field', 'tomfield.dev', LUCIA, 0], ['Rosa Vidal', 'rosav.bsky.social', ME, 1], ['Iván Sol', 'ivan.sol', BOB, 0], ['Mei Lin', 'meilin.art', LUCIA, 0], ['Paul Ode', 'paulode.dev', ME, 0]];
const row = ([n, h, bg, f]) => `<div class="flex items-center gap-3 px-3 py-2.5">${av(bg, 36)}<div class="flex-1 min-w-0"><div class="text-[13px] font-bold">${n}</div><div class="text-[11px] text-zinc-500">@${h}</div></div><span class="h-7 px-3 rounded-full ${f ? 'bg-white/10 text-white' : 'bg-white text-black'} text-[11px] font-bold flex items-center">${f ? 'Following' : 'Follow'}</span></div>`;
const head = (btn) => `<div class="px-4 pt-2 pb-3"><div class="text-[18px] font-extrabold">Street photographers</div><div class="text-[11px] text-zinc-500 mt-0.5">Starter pack by @bob.mock.test · 48 people · 120 joined</div>
  <div class="text-[12px] text-zinc-300 mt-2 leading-snug">People who shoot the city every day. Film, digital, phones.</div><div class="mt-3">${btn}</div></div>`;
const followBtn = `<div class="h-11 rounded-xl bg-white text-black font-bold text-[13px] flex items-center justify-center gap-2">${svg(I.userplus, 15)}Follow all</div>`;
const SP_H = 760;
const spDrawer = (btn, over = '', scrolled = false) => `${behind}<div class="absolute inset-x-0 bottom-0 top-[44px] rounded-t-[35px] bg-[#0a0a0a]/90 border-t border-white/10 flex flex-col">
  <div class="relative pt-2.5 pb-1"><div class="mx-auto w-10 h-1.5 rounded-full bg-white/20"></div><span class="absolute right-3 top-2.5 w-9 h-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-300">${svg(I.close, 15)}</span><div class="h-7"></div></div>
  ${head(btn)}
  <div class="flex-1 min-h-0 px-3 pb-5"><div class="h-full rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden relative"><div class="divide-y divide-white/5" style="transform:translateY(${scrolled ? -150 : 0}px)">${PEOPLE.concat(PEOPLE).map(row).join('')}</div>
  ${scrolled ? '<div class="absolute right-1 top-[30%] w-1 h-16 rounded-full bg-white/25"></div>' : ''}</div></div></div>${over}`;
// F1: a small confirmation sheet.
const confirmSheet = `<div class="absolute inset-0 bg-black/55 z-30"></div><div class="absolute z-40 inset-x-3 bottom-6 rounded-[26px] bg-[#161616] border border-white/10 p-5">
  <div class="flex -space-x-2 mb-3">${[LUCIA, BOB, ME, LUCIA].map((b) => av(b, 30, 'border-2 border-[#161616]')).join('')}</div>
  <div class="text-[16px] font-extrabold">Follow 45 people?</div><div class="text-[12px] text-zinc-400 mt-1 leading-snug">Everyone in "Street photographers" you don't follow yet. You can unfollow them one by one later.</div>
  <div class="flex gap-2 mt-4"><span class="flex-1 h-11 rounded-xl bg-white/10 font-bold text-[13px] flex items-center justify-center">Cancel</span><span class="flex-1 h-11 rounded-xl bg-white text-black font-bold text-[13px] flex items-center justify-center">Follow 45</span></div></div>`;
// F2: the button asks again in place.
const askAgain = `<div class="h-11 rounded-xl bg-amber-400 text-black font-bold text-[13px] flex items-center justify-center gap-2">${svg(I.userplus, 15)}Tap again to follow 45 people</div>`;
const spPage = page('Starter pack · the list scrolls, Follow all asks first',
  'Today the list can\'t be scrolled. The name, description and Follow all stay fixed at the top; only the box with the people scrolls, its four corners always rounded. Follow all asks before following anyone: only the people you don\'t follow yet are counted.',
  [phone(spDrawer(followBtn), 'Fixed header', 'Name, who made it, how many, Follow all', SP_H),
   phone(spDrawer(followBtn, '', true), 'Scrolling the people', 'Only the rounded box moves; the header stays', SP_H),
   phone(spDrawer(followBtn, confirmSheet), 'F1 · A small confirmation', '"Follow 45 people?" with Cancel / Follow 45', SP_H),
   phone(spDrawer(askAgain), 'F2 · Tap again', 'The button turns amber and asks for a second tap (goes back after 4 s)', SP_H)]);

// ── 4 · Pinned links: their own colour ──────────────────────────────────────────────────────────────────
const linkRow = (icon, color, title, badge, detail, ext, box) => `<div class="w-full flex items-center gap-3 p-2.5 ${box} rounded-xl border">
  <div class="w-10 h-10 rounded-[10px] flex items-center justify-center border shrink-0 ${color}">${svg(I[icon], 18)}</div>
  <div class="flex-1 min-w-0"><div class="flex items-center gap-2 mb-0.5"><h4 class="font-bold text-white text-[13px] truncate">${title}</h4>${box.includes('pin') ? '' : ''}<span class="text-[8px] uppercase tracking-wider bg-white/10 px-1.5 py-0.5 rounded text-gray-300 border border-white/5 font-bold">${badge}</span></div><p class="text-[11px] text-gray-500 truncate font-mono">${detail}</p></div>
  <div class="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-gray-500 shrink-0">${svg(ext ? I.ext : I.chev, ext ? 12 : 14)}</div></div>`;
const L = { link: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20', post: 'text-sky-400 bg-sky-500/10 border-sky-500/20', at: 'text-blue-400 bg-blue-500/10 border-blue-500/20', hash: 'text-violet-400 bg-violet-500/10 border-violet-500/20' };
const D_LINKS = [['link', L.link, 'bobrivera.com', 'Link', 'bobrivera.com', 1], ['at', L.at, 'lucia.mock.test', 'Mention', '@lucia.mock.test', 0], ['hash', L.hash, '#filmphotography', 'Hashtag', 'Search posts with this hashtag', 0]];
const P_LINKS = [['newspaper', L.post, 'lanacion.com.ar', 'From a post', 'lanacion.com.ar/fotografia/expo-2026', 1], ['newspaper', L.post, 'youtube.com', 'From a post', 'youtube.com/watch?v=street-bsas', 1]];
const section = (icon, label, n, c = 'text-zinc-400') => `<div class="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest ${c} mb-2 mt-1">${icon ? svg(icon, 11) : ''}${label}<span class="ml-1 text-zinc-600">${n}</span></div>`;
const pinned = (box) => (r) => linkRow(...r, box).replace('<span class="text-[8px] uppercase', `<span class="text-amber-300 -ml-1">${svg(I.pin, 11)}</span><span class="text-[8px] uppercase`);
const linksDrawer = (box, c) => `${behind}<div class="absolute inset-x-0 bottom-0 rounded-t-[30px] bg-[#121212]/90 border-t border-white/10 p-6 pb-10"><div class="w-10 h-1 bg-white/20 rounded-full mx-auto mb-6"></div>
  ${section(I.pin, 'Pinned · from the description', 3, c)}<div class="space-y-2">${D_LINKS.map(pinned(box)).join('')}</div>
  <div class="mt-4">${section(null, 'From recent posts', 2)}</div><div class="space-y-2">${P_LINKS.map((r) => linkRow(...r, 'bg-white/5 border-white/5')).join('')}</div></div>`;
const LH = 640;
const pinPage = page('Links drawer · the pinned ones in their own colour',
  'Today the pinned rows are only a little lighter than the others. Proposal: a soft tint of their own, so they stand out at a glance. The rows from recent posts stay as they are.',
  [phone(linksDrawer('bg-white/[0.08] border-white/15', 'text-zinc-400'), 'Today (L1)', 'Pinned: slightly lighter grey', LH),
   phone(linksDrawer('bg-amber-400/[0.09] border-amber-300/25', 'text-amber-300'), 'C1 · Amber', 'The pin\'s colour: a warm tint and border, amber title', LH),
   phone(linksDrawer('bg-blue-500/[0.12] border-blue-400/25', 'text-blue-300'), 'C2 · Blue', 'The app\'s blue: a cool tint, blue title', LH),
   phone(linksDrawer('bg-white/[0.14] border-white/25', 'text-white'), 'C3 · Much lighter grey', 'No colour, but clearly lighter, white title', LH)]);

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  for (const [html, file] of [[gridPage, 'grid-badges.png'], [dotsPage, 'carousel-dots.png'], [spPage, 'starter-pack.png'], [pinPage, 'pinned-color.png']]) {
    const pg = await browser.newPage({ viewport: { width: 1800, height: 900 }, deviceScaleFactor: 1 });
    await pg.setContent(html, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(1200);
    const body = await pg.locator('body').boundingBox();
    await pg.screenshot({ path: path.join(__dirname, file), fullPage: true, clip: { x: 0, y: 0, width: Math.ceil(body.width), height: Math.ceil(body.height) } });
    await pg.close();
  }
  await browser.close();
})();
