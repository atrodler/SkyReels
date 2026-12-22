// Profile card, round 5 (owner 2026-12-22: likes round 4; can it be better?).
// Run: node docs/history/design/profile-card/options-5.cjs → options-5.png, options-5-facts.png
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
const cell = (v, l, c = 'text-white') => `<div class="flex-1 flex flex-col items-center justify-center h-[48px]"><span class="text-[12.5px] font-bold ${c}">${v}</span><span class="text-[8px] uppercase font-bold text-gray-500 mt-0.5">${l}</span></div>`;
const cells = (...l) => `<div class="flex divide-x divide-white/[.06]">${l.map((x) => cell(...x)).join('')}</div>`;
const N = [['Apr 2023', 'Joined'], ['5', 'Posts / week'], ['3h ago', 'Last post']];

const thumb = (sc, extra = '') => `<span class="relative w-9 h-9 rounded-[9px] overflow-hidden flex-shrink-0 border border-white/10">${scene(sc, 36, 36)}${extra}</span>`;
const heart = `<span class="w-8 h-8 rounded-lg bg-rose-500/15 flex items-center justify-center text-rose-400 flex-shrink-0">${I('Heart', 15, 2, '', { fill: 'currentColor' })}</span>`;
const thumbs = (...l) => `<span class="flex gap-1 flex-shrink-0">${l.map(([sc, e]) => thumb(sc, e)).join('')}</span>`;
const play = `<span class="absolute inset-0 flex items-center justify-center">${I('Play', 13, 2, '', { fill: '#fff' })}</span>`;
const post = (left, l, t, pics) => `<div class="flex items-center gap-3 px-3 h-[56px]">${left}<div class="flex-1 min-w-0">${small(l)}<div class="text-[12px] text-zinc-400 truncate mt-0.5">${t}</div></div>${pics}</div>`;
const following = (h) => h.replace('bg-white text-black text-[13px] font-bold flex items-center justify-center">Follow<', 'bg-white/10 border border-white/15 text-white text-[13px] font-bold flex items-center justify-center">Following<');
const top = `<span class="w-8 h-8 rounded-lg bg-white/[.06] flex items-center justify-center text-amber-300 flex-shrink-0">${I('TrendingUp', 15)}</span>`;
const Q = 'What is new against round 4: the posts are seen (small pictures, each opens its post), "Posts / week" is not mistaken for the total above, and the order changes when you already follow them.';
render(__dirname, {
  'options-5': ['Profile card: round 4, improved', Q, [
    col('1 · You don’t follow them', 'Who you know that does: helps to decide. A tap opens their followers.', card(box(known, cells(...N)))),
    col('2 · You already follow them', 'Your likes go first: who else follows them matters less now.', following(card(box(post(heart, 'You liked', `${b('3')} of their latest 20`, thumbs(['aurora', play], ['snow'], ['city'])), cells(...N))))),
    col('3 · People you follow liked a post', 'Faces open who liked it; the picture opens the post.', card(box(post(faces([P.lucia, P.mateo]), 'Post liked by', `${b('Lucía')} and ${b('Mateo')}`, thumbs(['city'])), cells(...N)))),
    col('4 · Their top recent post', 'For everyone else.', card(box(post(top, 'Top recent post', `${b('1.2K')} likes · ${b('84')} replies`, thumbs(['city'])), cells(...N)))),
  ]],
  'options-5-facts': ['The three facts can warn', 'Only a colour, and only when it matters.', [
    col('New account', 'Created less than 30 days ago: often spam or an impersonator.', card(box(cells(['5 days ago', 'Joined', 'text-amber-300'], ['2', 'Posts / week'], ['1d ago', 'Last post'])), P.tomas, ['2', '31', '1,840'], 'Crypto tips. DM me.')),
    col('Inactive', 'No posts for more than 3 months: following them brings nothing new.', card(box(known, cells(['Nov 2024', 'Joined'], ['0', 'Posts / week'], ['Feb 2025', 'Last post', 'text-amber-300'])))),
  ]],
}, { tag: 'SkyReels · round 5' });
