// Owner 2026-12-15, round 5: a post's top pill when it is a thread, a carousel, or both — today you can't tell which
// dots are which. Proposals with numbers in both, colour, shape, small icons, or two pills.
//  thread-pill.png
// Run: node docs/history/design/round-12-15/round5.cjs
const path = require('path');
const { chromium } = require('playwright');
const { W, PH, BOB, svg, I, handlePill, page } = require('./parts.cjs');

Object.assign(I, {
  spool: '<path d="M17 13.44 4.442 17.082A2 2 0 0 0 4.982 21H19a2 2 0 0 0 .558-3.921l-1.115-.32A2 2 0 0 1 17 14.837V7.66"/><path d="m7 10.56 12.558-3.642A2 2 0 0 0 19.018 3H5a2 2 0 0 0-.558 3.921l1.115.32A2 2 0 0 1 7 9.163v7.178"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
});

const PILL = 'h-6 px-2.5 rounded-full bg-black/45 backdrop-blur-xl border border-white/15 flex items-center gap-1.5 text-white';
const pill = (inner, extra = '') => `<div class="${PILL} ${extra}">${inner}</div>`;
const sep = '<span class="w-px h-3 bg-white/25 mx-0.5"></span>';
const dot = (c = 'bg-white/40') => `<span class="w-[5px] h-[5px] rounded-full ${c}"></span>`;
const numPill = (n, c = 'bg-white text-black') => `<span class="h-[14px] min-w-[18px] px-1 rounded-full ${c} text-[9px] font-black flex items-center justify-center">${n}</span>`;
const dots = (i, n, active, idle = () => dot()) => Array.from({ length: n }, (_, k) => (k === i ? active(k + 1) : idle())).join('');

// Today: thread dots without numbers, photos with the number.
const today = {
  thread: pill(dots(1, 3, () => dot('bg-white w-[6px] h-[6px]'), () => dot('bg-white/40 w-[6px] h-[6px]'))),
  photos: pill(dots(0, 3, (n) => numPill(n))),
  both: pill(dots(1, 3, () => dot('bg-white w-[6px] h-[6px]'), () => dot('bg-white/40 w-[6px] h-[6px]')) + sep + dots(0, 3, (n) => numPill(n))),
};
// A · Numbers in both, told apart by colour: the thread's number in the app's blue, the photo's in white.
const blue = 'bg-blue-500 text-white';
const A = {
  thread: pill(dots(1, 3, (n) => numPill(n, blue))),
  photos: pill(dots(0, 3, (n) => numPill(n))),
  both: pill(dots(1, 3, (n) => numPill(n, blue)) + sep + dots(0, 3, (n) => numPill(n))),
};
// B · Numbers in both, told apart by shape: the thread is a row of short bars (posts one after another), the photos dots.
const bar = (c = 'bg-white/40') => `<span class="w-[9px] h-[3px] rounded-full ${c}"></span>`;
const barNum = (n) => `<span class="h-[14px] min-w-[20px] px-1 rounded-[5px] bg-white text-black text-[9px] font-black flex items-center justify-center">${n}</span>`;
const B = {
  thread: pill(dots(1, 3, barNum, () => bar())),
  photos: pill(dots(0, 3, (n) => numPill(n))),
  both: pill(dots(1, 3, barNum, () => bar()) + sep + dots(0, 3, (n) => numPill(n))),
};
// C · A tiny icon leads each part (the spool of the grid for the thread, ▣ for the photos), numbers in both.
const ic = (d) => `<span class="text-white/80">${svg(d, 11)}</span>`;
const C = {
  thread: pill(ic(I.spool) + dots(1, 3, (n) => numPill(n))),
  photos: pill(ic(I.copy) + dots(0, 3, (n) => numPill(n))),
  both: pill(ic(I.spool) + dots(1, 3, (n) => numPill(n)) + sep + ic(I.copy) + dots(0, 3, (n) => numPill(n))),
};
// D · Two pills, one under the other: the thread's on top (spool + dots), the photos' just below (dots). Each says one thing.
const D = {
  thread: pill(ic(I.spool) + dots(1, 3, (n) => numPill(n))),
  photos: pill(dots(0, 3, (n) => numPill(n))),
  both: `<div class="flex flex-col items-center gap-1.5">${pill(ic(I.spool) + dots(1, 3, (n) => numPill(n)))}${pill(dots(0, 3, (n) => numPill(n)), 'scale-90')}</div>`,
};
// E · The thread's number as "2/3" text (it is a count of posts), the photos keep their dots.
const E = {
  thread: pill(`${ic(I.spool)}<span class="text-[10px] font-black tabular-nums">2/3</span>`),
  photos: pill(dots(0, 3, (n) => numPill(n))),
  both: pill(`${ic(I.spool)}<span class="text-[10px] font-black tabular-nums">2/3</span>` + sep + dots(0, 3, (n) => numPill(n))),
};

const H = 300;
const shot = (bg, p, caption) => `<div class="relative rounded-[22px] overflow-hidden bg-black border border-white/10" style="width:${W}px;height:${H}px">
  <div class="absolute inset-0" style="background:${bg}"></div><div class="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent"></div>
  <div class="absolute top-[7px] left-3 w-10 h-10 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-white">${svg(I.menu, 18)}</div>
  <div class="absolute top-[7px] left-1/2 -translate-x-1/2 h-10 px-1 rounded-full bg-black/60 border border-white/20 flex items-center text-white"><span class="px-3 text-[12px] font-bold">Following</span><span class="h-8 px-3 rounded-full bg-white text-black text-[12px] font-bold flex items-center">Mock Photos</span></div>
  <div class="absolute top-[7px] right-3 w-10 h-10 rounded-full bg-black/60 border border-white/20 flex items-center justify-center text-white">${svg(I.bell, 18)}</div>
  <div class="absolute z-20 top-[58px] left-1/2 -translate-x-1/2">${p}</div>
  <div class="absolute left-3 bottom-3 right-3 text-white"><div class="flex items-center gap-2"><div class="w-8 h-8 rounded-full" style="background:${BOB}"></div>${handlePill('bob.mock.test')}</div><div class="text-[11px] text-zinc-300 mt-1.5">${caption}</div></div></div>`;
const column = (label, sub, set) => `<div style="width:${W}px"><div class="text-[12px] font-black uppercase tracking-widest text-zinc-200">${label}</div><div class="text-[12px] text-zinc-500 mb-2 leading-tight min-h-[46px]">${sub}</div>
  <div class="flex flex-col gap-3">${shot(PH.night, set.thread, 'A thread: post 2 of 3 (one photo)')}${shot(PH.sunset, set.photos, 'A carousel: photo 1 of 3 (not a thread)')}${shot(PH.forest, set.both, 'Both: post 2 of 3 of a thread, its photo 1 of 3')}</div></div>`;

const html = page('A post\'s top pill · thread, carousel, or both',
  'Today both are dots in one pill and, while scrolling, you can\'t tell a thread from a carousel. Each column shows the same three posts: a thread (2nd of 3 posts), a carousel (1st of 3 photos), and a thread post that is also a carousel. A–B add no icons; C–E add the grid\'s spool (thread) and ▣ (photos) where it helps.',
  [column('Today', 'Thread: dots only. Photos: dots, the active one with its number', today),
   column('A · Number in both, blue for the thread', 'No icons. The thread\'s position in the app\'s blue, the photo\'s in white', A),
   column('B · Number in both, bars for the thread', 'No icons. The thread is a row of short bars (posts one after another), photos stay round dots', B),
   column('C · A tiny icon before each part', 'Spool before the thread\'s dots, ▣ before the photos\'; numbers in both', C),
   column('D · Two pills', 'The thread\'s pill (spool + dots) and, just under it, the photos\' (dots). Each pill says one thing', D),
   column('E · "2/3" for the thread', 'The thread as spool + "2/3" (it is a count of posts); the photos keep their dots', E)]);

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 2600, height: 900 }, deviceScaleFactor: 1 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1200);
  const body = await pg.locator('body').boundingBox();
  await pg.screenshot({ path: path.join(__dirname, 'thread-pill.png'), fullPage: true, clip: { x: 0, y: 0, width: Math.ceil(body.width), height: Math.ceil(body.height) } });
  await browser.close();
})();
