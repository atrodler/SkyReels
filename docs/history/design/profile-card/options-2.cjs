// Profile card, round 2 (owner 2026-12-22): variations of B, what else can go in its box. The Network Identity drawer is
// not touched. Run: node docs/history/design/profile-card/options-2.cjs → options-2.png, options-2-mix.png
const K = require('../../../design/kit.cjs');
const { I, P, av, scene, topBar, page, sheet, dock, col, render, verified } = K;

const H = 560;
const phone = (inner) => `<div class="relative w-[390px] h-[${H}px] overflow-hidden rounded-[30px] border border-white/10 bg-black text-white flex-shrink-0 shadow-2xl">${inner}</div>`;
const round = (ic) => `<span class="w-[32px] h-[32px] rounded-full bg-white/10 border border-white/15 flex items-center justify-center flex-shrink-0">${I(ic, 15)}</span>`;
const stat = (n, l) => `<div class="flex-1 flex flex-col items-center justify-center border-r border-white/10 last:border-0"><span class="text-[14px] font-black leading-tight">${n}</span><span class="text-[8px] uppercase font-bold text-gray-500">${l}</span></div>`;
const summary = (p, n, bio) => `<div class="flex items-stretch gap-4"><div class="flex-1 min-w-0 flex flex-col gap-2"><div class="text-[22px] font-black leading-6 tracking-tight truncate">${p.name}</div>
  <div class="flex items-stretch bg-zinc-900/70 rounded-xl border border-white/15 h-12">${stat(n[0], 'Posts')}${stat(n[1], 'Followers')}${stat(n[2], 'Following')}</div></div>
  <div class="w-[80px] h-[80px] rounded-full p-[2px] bg-gradient-to-tr from-white/20 to-white/5 border border-white/10 self-end">${av(p, 74)}</div></div>
  <div class="flex items-center gap-2 mt-2.5">${round('MessageCircle')}<span class="flex-1 h-[32px] rounded-full bg-white text-black text-[13px] font-bold flex items-center justify-center">Follow</span>${round('Share2')}${round('Ellipsis')}</div>
  <div class="text-[12px] text-zinc-300 mt-2.5 leading-[17px]">${bio}</div>`;
const card = (bottom, p = P.kai, n = ['412', '18.2K', '380'], bio = 'Night skies, long exposures. Prints in my links.') =>
  phone(page(`${scene('aurora')}${topBar('<span></span>')}${sheet(`<div class="px-[25px] pt-4 pb-5">${summary(p, n, bio)}${bottom}</div>`, { cls: 'bg-[#0a0a0a]' })}`) + dock(0));

// ── Pieces
const box = (...rows) => `<div class="-mx-[13px] mt-3 rounded-2xl bg-white/[.03] border border-white/[.08] divide-y divide-white/[.06] overflow-hidden">${rows.join('')}</div>`;
const small = (t) => `<div class="text-[9px] font-bold text-gray-500 uppercase tracking-wide">${t}</div>`;
const faces = (l, s = 28) => `<span class="flex flex-shrink-0">${l.map((p, i) => `<span class="rounded-full ring-2 ring-[#0f0f10] flex" style="${i ? 'margin-left:-8px' : ''}">${av(p, s)}</span>`).join('')}</span>`;
const b = (t) => `<b class="text-white font-bold">${t}</b>`;
const chev = `<span class="text-zinc-600">${I('ChevronRight', 15)}</span>`;
const known = `<div class="flex items-center gap-3 px-3 h-[56px]">${faces([P.lucia, P.mateo, P.sofi])}<div class="flex-1 min-w-0">${small('Followed by')}<div class="text-[12px] text-zinc-400 truncate mt-0.5">${b('Lucía')}, ${b('Mateo')} and 12 more you follow</div></div>${chev}</div>`;
const line = (ic, l, t) => `<div class="flex items-center gap-3 px-3 h-[54px]"><span class="w-8 h-8 rounded-lg bg-white/[.06] flex items-center justify-center text-zinc-300 flex-shrink-0">${I(ic, 15)}</span><div class="flex-1 min-w-0">${small(l)}<div class="text-[12px] text-zinc-400 truncate mt-0.5">${t}</div></div></div>`;
const fact = (ic, t) => `<span class="flex items-center gap-1.5">${I(ic, 13, 2, 'text-zinc-500')}${t}</span>`;
const facts = (...l) => `<div class="flex items-center gap-4 px-3 h-[42px] text-[11.5px] text-zinc-400 font-medium">${l.join('')}</div>`;
const JOINED = fact('CalendarDays', 'Joined April 2023'), LAST = fact('Clock', 'Last post 3h ago');
const chip = (t, ic) => `<span class="h-[26px] px-2.5 rounded-full bg-white/[.07] border border-white/10 text-[11.5px] font-bold flex items-center gap-1.5 flex-shrink-0 ${ic ? 'text-zinc-200' : 'text-sky-300'}">${ic ? I(ic, 12, 2, 'text-zinc-400') : ''}${t}</span>`;
const chips = (title, l) => `<div class="px-3 pt-2.5 pb-3">${small(title)}<div class="flex gap-1.5 mt-1.5 overflow-hidden">${l.join('')}</div></div>`;
const tags = (...l) => chips('Posts about', l.map((t) => chip('#' + t)));
const cell = (v, l) => `<div class="flex-1 flex flex-col items-center justify-center h-[48px]"><span class="text-[12.5px] font-bold text-white">${v}</span><span class="text-[8px] uppercase font-bold text-gray-500 mt-0.5">${l}</span></div>`;
const cells = (...l) => `<div class="flex divide-x divide-white/[.06]">${l.map(([v, t]) => cell(v, t)).join('')}</div>`;
const N = [['Apr 2023', 'Joined'], ['5 a week', 'Posts'], ['3h ago', 'Last post']];

const B5 = box(known, tags('astrophotography', 'nightsky', 'aurora'), cells(...N));
const TAG = { tag: 'SkyReels · round 2' };
render(__dirname, {
  'options-2': ['Profile card: variations of B', 'What else can go in the box. Everything comes from the profile or its latest posts; the Network Identity drawer stays as it is.', [
    col('B1 · Activity', 'How often they post, what kind of posts, and when the last one was.', card(box(known, line('Activity', 'Activity', `About ${b('5 posts a week')}, mostly ${b('photos')}`), facts(JOINED, LAST)))),
    col('B2 · Topics', 'The hashtags they use the most lately. A tap on one opens it.', card(box(known, tags('astrophotography', 'nightsky', 'aurora'), facts(JOINED, LAST)))),
    col('B3 · Numbers', 'The facts in three columns, like the numbers box above.', card(box(known, cells(...N)))),
    col('B4 · What they made', 'Their own feeds, starter packs and lists. A tap opens that tab of the profile.', card(box(known, chips('Made by Kai', [chip('2 feeds', 'Hash'), chip('3 starter packs', 'Package'), chip('4 lists', 'List')]), facts(JOINED, LAST)))),
  ]],
  'options-2-mix': ['B5 · B2 + B3 (recommended)', 'Who you know, what they post about, and three facts. A row with nothing to say is not shown.', [
    col('Everything available', 'The full box.', card(B5)),
    col('Nobody in common', 'The first row goes away.', card(box(tags('astrophotography', 'nightsky', 'aurora'), cells(...N)))),
    col('No hashtags', 'Many people don’t use them: that row goes away.', card(box(known, cells(...N)))),
    col('New account', 'Only the facts; useful to spot accounts created days ago.', card(box(cells(['Dec 2026', 'Joined'], ['1 a week', 'Posts'], ['5d ago', 'Last post'])), P.tomas, ['2', '31', '84'], 'Aprendiendo de a poco.')),
  ]],
}, TAG);
