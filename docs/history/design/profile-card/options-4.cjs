// Profile card, round 4 (owner 2026-12-22: round 3's rows 2-4 rejected; closer to the social pill, about the person's
// posts, without more load). Run: node docs/history/design/profile-card/options-4.cjs → options-4.png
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
const thumb = (sc, extra = '') => `<span class="relative w-9 h-9 rounded-[9px] overflow-hidden flex-shrink-0 border border-white/10">${scene(sc, 36, 36)}${extra}</span>`;
const heart = `<span class="w-8 h-8 rounded-lg bg-rose-500/15 flex items-center justify-center text-rose-400 flex-shrink-0">${I('Heart', 15, 2, '', { fill: 'currentColor' })}</span>`;
render(__dirname, {
  'options-4': ['Profile card: the first row, closer to the social pill', 'The first one that is true is shown, in this order. It uses the 20 latest posts the card already loads; only case 3 asks Bluesky for one more thing.', [
    col('1 · People you follow', 'Nothing extra to load. A tap opens their followers.', card(box(known, cells(...N)))),
    col('2 · Your own likes', 'Nothing extra to load. A tap opens the last one you liked.', card(box(first(heart, 'You liked', `${b('3 posts')} of their latest 20`), cells(...N)))),
    col('3 · People you follow who liked a post', 'One request, only when 1 and 2 are not true. A tap opens who liked it.', card(box(first(faces([P.lucia, P.mateo]), 'Top post liked by', `${b('Lucía')} and ${b('Mateo')}, who you follow`), cells(...N)))),
    col('4 · Their top recent post', 'Nothing extra to load; almost everyone has one. A tap opens that post.', card(box(first(thumb('city'), 'Top recent post', `${b('1.2K')} likes · ${b('84')} replies · 2d ago`), cells(...N)))),
  ]],
}, { tag: 'SkyReels · round 4' });
