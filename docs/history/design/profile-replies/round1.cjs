// Profile → Replies tab, round 1 (owner 2026-12-08): the post being answered first (its text on the
// left, a thumbnail of its photo/video on the right when it has one), the profile's reply under it.
// Minimal but with the right information. Four options with the same five real cases, plus what a tap
// does (the original post + the comments drawer at that reply's level, the reply highlighted).
// Run: node docs/history/design/profile-replies/round1.cjs → options-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const AV = {
  bob: 'radial-gradient(circle at 35% 30%,#fde68a,#f59e0b 55%,#9a3412)',
  lucia: 'radial-gradient(circle at 35% 30%,#fecaca,#ef4444)',
  mateo: 'radial-gradient(circle at 35% 30%,#bbf7d0,#16a34a)',
  sky: 'radial-gradient(circle at 35% 30%,#bae6fd,#0284c7)',
  sofi: 'radial-gradient(circle at 35% 30%,#ddd6fe,#7c3aed)',
};
const THUMB = {
  port: 'linear-gradient(160deg,#7c2d12,#fb923c 55%,#fde68a)',
  storm: 'linear-gradient(160deg,#0f172a,#334155 50%,#94a3b8)',
};
// The five cases (Bob's replies, newest first).
const CASES = [
  { parent: { who: 'Lucía Paz', handle: 'lucia.bsky.social', av: AV.lucia, time: '3h', text: 'Golden hour at the port today. The cranes looked like giraffes against the sky 🦒', thumb: THUMB.port, count: 3 },
    reply: { text: 'This is wonderful — what lens did you use? The colours are unreal.', time: '2h', replies: 3, likes: 12 } },
  { parent: { who: 'Mateo Ruiz', handle: 'mateo.ar', av: AV.mateo, time: '6h', text: 'Hot take: film photography is more about patience than gear. Change my mind.' },
    reply: { text: 'Agree 100%. My best roll came from a $20 camera I found at a flea market.', time: '5h', replies: 1, likes: 48 } },
  { parent: { who: 'Sky Watch', handle: 'skywatch.bsky.social', av: AV.sky, time: '1d', text: 'Timelapse of the storm rolling over the river last night ⛈️', thumb: THUMB.storm, video: true },
    reply: { text: 'The light at 0:12 😮', time: '1d', replies: 0, likes: 7 } },
  { parent: { who: 'Sofía Gil', handle: 'sofi.bsky.social', av: AV.sofi, time: '2d', text: '@bob.rivera.dev which film stock was this? Looks like Portra', thread: 'Lucía Paz' },
    reply: { text: 'Portra 400, pushed one stop. Developed it myself 🙂', time: '2d', replies: 2, likes: 21 } },
  { parent: null,
    reply: { text: 'Thanks for organising this, see you all on Saturday!', time: '4d', replies: 0, likes: 3 } },
];

const thumb = (p, s) => p.thumb ? `<div class="relative flex-shrink-0 rounded-lg overflow-hidden" style="width:${s}px;height:${s}px;background:${p.thumb}">
  ${p.video ? `<span class="absolute inset-0 flex items-center justify-center"><span class="w-5 h-5 rounded-full bg-black/50 backdrop-blur flex items-center justify-center">${I('Play', 10, 3, 'fill-white')}</span></span>` : ''}
  ${p.count ? `<span class="absolute top-1 right-1 text-[8px] font-black bg-black/55 rounded px-1">1/${p.count}</span>` : ''}</div>` : '';
const face = (av, s) => `<span class="inline-block rounded-full flex-shrink-0" style="width:${s}px;height:${s}px;background:${av}"></span>`;
const clamp = (n) => `display:-webkit-box;-webkit-line-clamp:${n};-webkit-box-orient:vertical;overflow:hidden`;
const meta = (r, cls = '') => `<div class="flex items-center gap-4 text-zinc-500 text-[10.5px] font-bold ${cls}"><span>${r.time}</span><span class="flex items-center gap-1">${I('MessageCircle', 12)}${r.replies}</span><span class="flex items-center gap-1">${I('Heart', 12)}${r.likes}</span></div>`;
const gone = (cls = '') => `<div class="flex items-center gap-2 text-[11.5px] text-zinc-500 italic ${cls}">${I('EyeOff', 13)}Post deleted or not available</div>`;

// A · Context card: the parent in a small glass card; the reply under it, without avatar (on a profile
// every reply is that person's).
const rowA = ({ parent: p, reply: r }) => `<div class="px-3 py-3 border-b border-white/5">
  ${p ? `<div class="rounded-xl bg-white/5 border border-white/5 p-2.5 flex gap-2.5">
    <div class="flex-1 min-w-0"><div class="flex items-center gap-1.5 text-[11px]">${face(p.av, 16)}<b class="text-zinc-200 truncate">${p.who}</b><span class="text-zinc-600">· ${p.time}</span></div>
    ${p.thread ? `<div class="text-[9.5px] text-zinc-500 mt-0.5">in ${p.thread}’s thread</div>` : ''}
    <div class="text-[12px] text-zinc-400 leading-snug mt-1" style="${clamp(2)}">${p.text}</div></div>${thumb(p, 52)}</div>` : `<div class="rounded-xl bg-white/5 border border-white/5 p-2.5">${gone()}</div>`}
  <div class="mt-2 pl-1"><div class="text-[13.5px] text-white leading-snug">${r.text}</div>${meta(r, 'mt-1.5')}</div></div>`;

// B · Thread: like Bluesky/Twitter — the parent with its author, a line down to the reply with its avatar.
const rowB = ({ parent: p, reply: r }) => `<div class="px-3 pt-3 pb-3 border-b border-white/5">
  ${p ? `<div class="flex gap-2.5"><div class="flex flex-col items-center"><span>${face(p.av, 26)}</span><span class="w-px flex-1 bg-white/15 mt-1"></span></div>
    <div class="flex-1 min-w-0 pb-2.5 flex gap-2.5"><div class="flex-1 min-w-0"><div class="text-[11.5px]"><b class="text-zinc-300">${p.who}</b> <span class="text-zinc-600">· ${p.time}</span></div>
    ${p.thread ? `<div class="text-[9.5px] text-zinc-500">in ${p.thread}’s thread</div>` : ''}
    <div class="text-[12px] text-zinc-500 leading-snug mt-0.5" style="${clamp(2)}">${p.text}</div></div>${thumb(p, 46)}</div></div>`
    : `<div class="flex gap-2.5"><div class="flex flex-col items-center"><span class="w-[26px] h-[26px] rounded-full bg-white/5 flex items-center justify-center text-zinc-600">${I('EyeOff', 12)}</span><span class="w-px flex-1 bg-white/15 mt-1"></span></div><div class="pb-2.5 pt-1">${gone('not-italic')}</div></div>`}
  <div class="flex gap-2.5"><span>${face(AV.bob, 26)}</span><div class="flex-1 min-w-0"><div class="text-[11.5px]"><b class="text-white">Bob Rivera</b> <span class="text-zinc-600">· ${r.time}</span></div>
    <div class="text-[13.5px] text-white leading-snug mt-0.5">${r.text}</div>${meta({ ...r, time: '' }, 'mt-1.5 [&>span:first-child]:hidden')}</div></div></div>`;

// C · Quote line: one small "replying to" line, the parent's text in grey with a thin bar on its left
// (like a quote) and its thumbnail; the reply in white below. No cards, no avatars beyond a 14 px face.
const rowC = ({ parent: p, reply: r }) => `<div class="px-4 py-3 border-b border-white/5">
  ${p ? `<div class="flex items-center gap-1.5 text-[10.5px] text-zinc-500">${I('CornerDownRight', 12)}<span>Replying to</span>${face(p.av, 14)}<b class="text-zinc-300">${p.who}</b>${p.thread ? `<span>· in ${p.thread}’s thread</span>` : ''}</div>
    <div class="mt-1.5 flex gap-2.5 items-start"><div class="flex-1 min-w-0 border-l-2 border-white/15 pl-2.5 text-[12px] text-zinc-500 leading-snug" style="${clamp(2)}">${p.text}</div>${thumb(p, 40)}</div>`
    : `<div class="flex items-center gap-1.5 text-[10.5px] text-zinc-500">${I('CornerDownRight', 12)}<span>Replying to a post that is no longer available</span></div>`}
  <div class="text-[13.5px] text-white leading-snug mt-2">${r.text}</div>${meta(r, 'mt-1.5')}</div>`;

// D · One card each: the parent (dim) on top, a hairline, the reply (bright) below; cards 8 px apart.
const rowD = ({ parent: p, reply: r }) => `<div class="mx-3 mb-2 rounded-2xl bg-white/[0.04] border border-white/5 overflow-hidden">
  ${p ? `<div class="p-3 pb-2.5 flex gap-2.5"><div class="flex-1 min-w-0"><div class="flex items-center gap-1.5 text-[10.5px] text-zinc-500">${face(p.av, 14)}<b class="text-zinc-400">${p.who}</b><span>· ${p.time}</span>${p.thread ? `<span>· in ${p.thread}’s thread</span>` : ''}</div>
    <div class="text-[12px] text-zinc-500 leading-snug mt-1" style="${clamp(2)}">${p.text}</div></div>${thumb(p, 44)}</div>` : `<div class="p-3 pb-2.5">${gone()}</div>`}
  <div class="h-px bg-white/5 mx-3"></div>
  <div class="p-3 pt-2.5"><div class="text-[13.5px] text-white leading-snug">${r.text}</div>${meta(r, 'mt-1.5')}</div></div>`;

// The profile, scrolled: the top bar with the name and the tabs joined (Replies active), the dock.
const glassBtn = (icon) => `<div class="w-10 h-10 rounded-full bg-black/40 backdrop-blur-xl border border-white/15 flex items-center justify-center text-white">${I(icon, 18)}</div>`;
const TABS = [['Grid3x3', 'Posts'], ['MessageCircle', 'Replies'], ['Image', 'Media'], ['Hash', 'Feeds'], ['List', 'Lists']];
const top = () => `<div class="absolute top-0 inset-x-0 z-20 bg-[#0a0a0a]/90 backdrop-blur-xl border-b border-white/5">
  <div class="relative h-[52px]"><div class="absolute left-3 top-[7px]">${glassBtn('Menu')}</div><div class="absolute left-[60px] top-[7px]">${glassBtn('ChevronLeft')}</div>
  <div class="absolute inset-x-[110px] top-[16px] text-center text-[16px] font-black truncate">Bob Rivera</div>
  <div class="absolute right-[60px] top-[7px]">${glassBtn('Ellipsis')}</div><div class="absolute right-3 top-[7px]">${glassBtn('Bell')}</div></div>
  <div class="flex items-center gap-1 px-2 py-1.5">${TABS.map(([ic, t], i) => i === 1 ? `<div class="h-8 px-3.5 rounded-full bg-white text-black flex items-center gap-1.5 text-[13px] font-bold">${I(ic, 16, 2.5)}${t}</div>` : `<div class="flex-1 h-8 flex items-center justify-center text-zinc-500">${I(ic, 16)}</div>`).join('')}</div></div>`;
const dock = () => { const thin = (n) => `<span class="text-zinc-500">${I(n, 22, 1.75)}</span>`;
  return `<div class="absolute bottom-0 inset-x-0 h-[52px] bg-black z-30"><div class="flex justify-between items-center px-5 h-full">${thin('House')}${thin('Compass')}<div class="w-11 h-9 bg-white rounded-[13px] flex items-center justify-center text-black">${I('Plus', 20, 2.75)}</div>${thin('MessageCircle')}<div class="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center text-white">${I('User', 22, 2.5)}</div></div></div>`; };
const phone = (inner, label, h = 720) => `<div><div class="text-[10px] font-black uppercase tracking-widest text-zinc-500 mb-1.5">${label}</div>
  <div class="relative w-[330px] rounded-[34px] overflow-hidden bg-black border border-white/10 text-white" style="height:${h}px">${inner}${dock()}</div></div>`;
const list = (row, gapTop = 0) => `${top()}<div class="absolute inset-x-0 top-[96px] bottom-[52px] overflow-hidden" style="padding-top:${gapTop}px">${CASES.map(row).join('')}</div>`;

// What a tap does: the original post behind (Profile page viewer), the comments drawer in front at the
// reply's level — Lucía's post → Sofía's question → Bob's answer highlighted; the ‹ goes up one level.
const tap = () => `<div class="absolute inset-0" style="background:${THUMB.port}"></div><div class="absolute inset-0 bg-black/45"></div>
  <div class="absolute left-[60px] top-[7px]">${glassBtn('ArrowLeft')}</div>
  <div class="absolute left-4 right-16 top-[300px] text-[12px] leading-snug"><b>Lucía Paz</b><div class="text-white/85 mt-0.5">Golden hour at the port today. The cranes looked like giraffes against the sky 🦒</div></div>
  <div class="absolute inset-x-0 bottom-0 top-[360px] rounded-t-[35px] bg-[#121212] border-t border-white/10 z-40">
    <div class="bg-[#1a1a1a] border-b border-white/5 pt-3 pb-1 rounded-t-[35px]"><div class="w-10 h-1 bg-white/20 rounded-full mb-3 mx-auto"></div>
      <div class="px-5 h-8 flex items-center justify-between"><div class="flex items-center gap-3"><span class="text-zinc-400">${I('ChevronLeft', 20)}</span><span class="text-[10px] font-black text-white/50 uppercase tracking-[0.2em]">Replies</span>
      <span class="flex items-center gap-1 bg-zinc-800 border border-white/5 px-2 py-0.5 rounded-full">${I('Layers', 8, 3, 'text-zinc-500')}<span class="flex gap-[1px] px-0.5"><span class="w-[1.5px] h-[7px] bg-blue-500 rounded-full"></span></span></span></div>
      <div class="flex gap-2"><span class="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-zinc-400">${I('ChevronUp', 18)}</span><span class="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-zinc-400">${I('X', 15, 3)}</span></div></div></div>
    <div class="px-4 pt-3 flex flex-col gap-3">
      <div class="flex gap-2">${face(AV.sofi, 28)}<div><div class="text-[11.5px]"><b>Sofía Gil</b> <span class="text-zinc-600">· 2d</span></div><div class="text-[13px] text-zinc-200">@bob.rivera.dev which film stock was this? Looks like Portra</div></div></div>
      <div class="relative flex gap-2 pl-6"><div class="absolute -inset-x-2 -inset-y-1.5 rounded-xl bg-blue-500/10 ring-1 ring-blue-400/30"></div>${face(AV.bob, 24)}<div class="relative"><div class="text-[11.5px]"><b>Bob Rivera</b> <span class="text-zinc-600">· 2d</span></div><div class="text-[13px] text-white">Portra 400, pushed one stop. Developed it myself 🙂</div></div></div>
      <div class="flex gap-2 pl-6 opacity-80">${face(AV.lucia, 24)}<div><div class="text-[11.5px]"><b>Lucía Paz</b> <span class="text-zinc-600">· 2d</span></div><div class="text-[13px] text-zinc-300">Of course you did 😂</div></div></div>
    </div></div>`;

const OPTIONS = [
  ['A', 'Context card', 'The post being answered in a small glass card: author, 2 lines of its text, its thumbnail on the right. The reply below it, big and white, with time · replies · likes. No avatar on the reply: on a profile every reply is that person’s.', rowA],
  ['B', 'Thread', 'Closest to Bluesky: the author of the post with a thin line down to the reply, both with their photo. The post’s text in grey, its thumbnail on the right.', rowB],
  ['C', 'Quote line', 'The most minimal: one small line “↳ Replying to Lucía”, the post’s text in grey with a thin bar on its left (like a quote) and a small thumbnail; the reply in white below. No cards.', rowC],
  ['D', 'One card each', 'Each reply is its own rounded card: the post answered on top (dim), a hairline, the reply below (bright). Cards 8 px apart.', rowD],
];
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8"><div class="text-[26px] font-black">Profile · Replies tab · round 1</div>
<div class="text-[14px] text-zinc-400 mt-1 mb-7 max-w-[1150px]">Each option shows the same five replies by Bob: to a post with photos, to a text post, to a video, a reply inside someone else’s thread (the post answered is itself a reply: “in Lucía’s thread”), and to a post that was deleted. The post answered always comes first, the reply under it. A thumbnail appears only when that post has a photo or video (▶ on videos, 1/3 when there are several photos).</div>
<div class="flex gap-[26px] flex-wrap w-[1440px]">${OPTIONS.map(([id, t, note, row]) => `<div class="w-[330px]">${phone(list(row, id === 'D' ? 8 : 0), `${id} · ${t}`, 1010)}<div class="text-[11.5px] text-zinc-400 mt-2 leading-snug">${note}</div></div>`).join('')}</div>
<div class="mt-12 text-[19px] font-black">Tapping a reply (any option)</div>
<div class="text-[12.5px] text-zinc-400 mt-1 mb-3 max-w-[1100px]">Opens the original post (Lucía’s photo) and, in front, the comments drawer at the level of the reply: here Bob answered Sofía, who had answered Lucía, so the drawer shows Sofía’s comment and, under it, Bob’s reply highlighted in blue. The ‹ (and back) go up one level at a time: Sofía’s level → all the comments → the drawer closes → the post closes → back to the Replies tab where you were. Tapping the post’s thumbnail or its text opens the post with no drawer.</div>
<div class="flex gap-[26px]">${phone(tap(), 'After the tap')}</div></body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1510, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-1.png'), fullPage: true });
  await browser.close();
})();
