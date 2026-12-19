// Profile ⋯ menu, round 5 (owner 2026-12-13): no "Copy link to profile"; "Search posts", "Add to starter packs"
// and "Add to lists" really work. The two new drawers in two styles (L1 Add/Remove pills, L2 checks).
// Run: node docs/history/design/profile/round5.cjs → options-5.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const W = 320, H = 660;
// Behind: Bob's profile card, dimmed.
const behind = `<div class="absolute inset-0" style="background:linear-gradient(180deg,#1e293b,#0f172a 60%,#020617)"></div>
  <div class="absolute left-5 top-[70px] w-[72px] h-[72px] rounded-full" style="background:radial-gradient(circle at 35% 30%,#fde68a,#d97706)"></div>
  <div class="absolute left-[108px] top-[82px] text-[17px] font-black">Bob Mock</div><div class="absolute left-[108px] top-[106px] text-[12px] text-zinc-400">@bob.mock.test</div>
  <div class="absolute inset-0 bg-black/60 backdrop-blur-[2px]"></div>`;
const grab = `<div class="flex justify-center pt-3 pb-2"><span class="w-10 h-1 rounded-full bg-white/20"></span></div>`;
const drawer = (inner) => `<div class="absolute inset-x-0 bottom-0 rounded-t-[35px] border-t border-white/10 bg-[#0a0a0a]/80 backdrop-blur-3xl" style="box-shadow:0 -10px 40px rgba(0,0,0,.6)">${grab}<div class="px-4 pb-8 space-y-2">${inner}</div></div>`;
const group = (rows) => `<div class="bg-white/5 rounded-2xl overflow-hidden border border-white/5">${rows.join('')}</div>`;
const item = (icon, label, danger = false) => `<div class="flex items-center justify-between px-4 py-2.5 border-b border-white/5 last:border-0"><span class="flex items-center gap-3">${I(icon, 16, 2, danger ? 'text-red-500/70' : 'text-zinc-500')}<span class="text-[12.5px] font-bold ${danger ? 'text-red-500' : 'text-zinc-200'}">${label}</span></span>${I('ChevronRight', 12, 2, 'opacity-20')}</div>`;
const menu = drawer(group([item('Search', 'Search posts')]) + group([item('Sparkles', 'Add to starter packs'), item('ListPlus', 'Add to lists')]) + group([item('MicOff', 'Mute account'), item('UserX', 'Block account', true), item('Flag', 'Report account', true)]));

const title = (t, sub) => `<div class="flex items-center gap-3 px-1 pb-1"><span class="w-9 h-9 rounded-full flex-shrink-0" style="background:radial-gradient(circle at 35% 30%,#fde68a,#d97706)"></span><div class="min-w-0"><div class="text-[14px] font-black">${t}</div><div class="text-[11px] text-zinc-500">${sub}</div></div></div>`;
const LISTS = [
  ['#3b82f6,#7c3aed', 'Photographers', 'List · 42 people', true],
  ['#16a34a,#a3e635', 'Nature & hiking', 'List · 18 people', false],
  ['#f97316,#facc15', 'Friends', 'List · 9 people', false],
  ['#ef4444,#7f1d1d', 'Spam accounts', 'Moderation list · 120 people', false],
];
const PACKS = [
  ['#ec4899,#8b5cf6', 'Film photography', 'Starter pack · 31 people', true],
  ['#0ea5e9,#22d3ee', 'Bird watchers', 'Starter pack · 12 people', false],
];
const pic = (g, icon) => `<span class="w-10 h-10 rounded-xl flex-shrink-0 flex items-center justify-center" style="background:linear-gradient(135deg,${g})">${I(icon, 18, 2.2, 'text-white/90')}</span>`;
const pill = (on) => on
  ? `<span class="h-8 px-3.5 rounded-full bg-white/10 border border-white/15 text-[12.5px] font-bold flex items-center gap-1.5 text-zinc-200">${I('Check', 13, 3)}Added</span>`
  : `<span class="h-8 px-3.5 rounded-full bg-white text-black text-[12.5px] font-bold flex items-center gap-1">${I('Plus', 13, 3)}Add</span>`;
const check = (on) => on
  ? `<span class="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center">${I('Check', 14, 3.5)}</span>`
  : `<span class="w-6 h-6 rounded-full border-2 border-white/25"></span>`;
const row = (style, icon) => ([g, n, k, on]) => `<div class="flex items-center gap-3 px-3 py-2.5 border-b border-white/5 last:border-0">${pic(g, icon)}<div class="flex-1 min-w-0"><div class="text-[13px] font-bold truncate">${n}</div><div class="text-[11px] text-zinc-500 truncate">${k}</div></div>${style === 'pill' ? pill(on) : check(on)}</div>`;
const create = (label) => `<div class="flex items-center gap-3 px-3 py-2.5"><span class="w-10 h-10 rounded-xl border border-dashed border-white/25 flex items-center justify-center text-zinc-300">${I('Plus', 18, 2.2)}</span><span class="text-[13px] font-bold text-zinc-200">${label}</span></div>`;
const lists = (style) => drawer(title('Add to lists', '@bob.mock.test') + `<div class="bg-white/5 rounded-2xl overflow-hidden border border-white/5">${LISTS.map(row(style, 'List')).join('')}</div>` + `<div class="bg-white/5 rounded-2xl overflow-hidden border border-white/5">${create('New list')}</div>`);
const packs = (style) => drawer(title('Add to starter packs', '@bob.mock.test') + `<div class="bg-white/5 rounded-2xl overflow-hidden border border-white/5">${PACKS.map(row(style, 'Sparkles')).join('')}</div>` + `<div class="bg-white/5 rounded-2xl overflow-hidden border border-white/5">${create('New starter pack')}</div>`);
const empty = drawer(title('Add to starter packs', '@bob.mock.test') + `<div class="bg-white/5 rounded-2xl border border-white/5 px-5 py-6 text-center"><div class="mx-auto w-12 h-12 rounded-2xl flex items-center justify-center mb-3" style="background:linear-gradient(135deg,#ec4899,#8b5cf6)">${I('Sparkles', 22)}</div><div class="text-[13px] font-bold">You have no starter packs yet</div><div class="text-[11.5px] text-zinc-500 mt-1 leading-snug">A starter pack is a group of people you recommend, for new people to follow in one tap.</div><div class="mt-4 mx-auto h-8 px-4 rounded-full bg-white text-black text-[12.5px] font-bold inline-flex items-center gap-1">${I('Plus', 13, 3)}Create a starter pack</div></div>`);

const phone = (inner, label, sub) => `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[11px] text-zinc-500 mb-2 leading-tight h-[44px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;
const note = (t) => `<div class="text-[13px] text-zinc-400 max-w-[1100px] mt-1 mb-6 leading-snug">${t}</div>`;
const line = (xs) => `<div class="flex gap-6 mb-8">${xs.join('')}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1440px]"><div class="text-[26px] font-black">Profile ⋯ menu · round 5</div>
${note('The menu without “Copy link to profile”. “Search posts” opens Search with that person’s posts (from:handle; you can add words). “Add to starter packs” and “Add to lists” open a drawer with your own starter packs / lists, each saying whether the person is in it: tap to add or take them out, saved on Bluesky at once. Two styles: L1 Add / Added buttons, L2 round checks.')}
${line([phone(menu, 'The menu', 'Search · starter packs · lists · mute · block · report'), phone(lists('pill'), 'L1 · Lists', 'Your lists (normal and moderation), “Added” when the person is in it'), phone(packs('pill'), 'L1 · Starter packs', 'The same drawer for your starter packs')])}
${line([phone(lists('check'), 'L2 · Lists', 'The same, with a round check on the right'), phone(packs('check'), 'L2 · Starter packs', ''), phone(empty, 'No starter packs yet', 'Explains what it is; creates one with this person in it (you name it)')])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1480, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-5.png'), fullPage: true });
  await browser.close();
})();
