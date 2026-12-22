// Profile card, round 3 (owner 2026-12-22: "B5 · no hashtags" liked): the first row when nobody I follow follows them.
// Run: node docs/history/design/profile-card/options-3.cjs → options-3.png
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
const cell = (v, l) => `<div class="flex-1 flex flex-col items-center justify-center h-[48px]"><span class="text-[12.5px] font-bold text-white">${v}</span><span class="text-[8px] uppercase font-bold text-gray-500 mt-0.5">${l}</span></div>`;
const cells = (...l) => `<div class="flex divide-x divide-white/[.06]">${l.map(([v, t]) => cell(v, t)).join('')}</div>`;
const N = [['Apr 2023', 'Joined'], ['5 a week', 'Posts'], ['3h ago', 'Last post']];

const first = (icon, l, t, tap = true) => `<div class="flex items-center gap-3 px-3 h-[56px]">${icon}<div class="flex-1 min-w-0">${small(l)}<div class="text-[12px] text-zinc-400 truncate mt-0.5">${t}</div></div>${tap ? chev : ''}</div>`;
const sq = (ic) => `<span class="w-8 h-8 rounded-lg bg-white/[.06] flex items-center justify-center text-zinc-300 flex-shrink-0">${I(ic, 15)}</span>`;
const N2 = [['Nov 2024', 'Joined'], ['3 a week', 'Posts'], ['1d ago', 'Last post']];
render(__dirname, {
  'options-3': ['Profile card: the first row when nobody you follow follows them', 'Like the social pill: the first one that is true is shown, in this order. The three facts are always there.', [
    col('1 · People you follow', 'A tap opens their followers.', card(box(known, cells(...N)))),
    col('2 · What they made', 'Their own feeds, starter packs or lists. A tap opens that tab of the profile.', card(box(first(sq('Package'), 'Made by Kai', `${b('2 feeds')} and ${b('3 starter packs')}`), cells(...N)))),
    col('3 · How they arrived', 'The starter pack they joined Bluesky with. A tap opens it.', card(box(first(sq('Sparkles'), 'Joined with a starter pack', `${b('Night photographers')} by Nora`), cells(...N2)))),
    col('4 · What they post', 'From their latest posts. If they have none, this row is not shown.', card(box(first(sq('Image'), 'Posts', `Mostly ${b('photos')}, some ${b('videos')}`, false), cells(...N2)))),
  ]],
}, { tag: 'SkyReels · round 3' });
