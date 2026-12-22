// Profile card: what goes at its bottom instead of "PDS Host" / "DID" (owner 2026-12-22).
// Run: node docs/history/design/profile-card/options-1.cjs → options-1.png, details-1.png
const K = require('../../../design/kit.cjs');
const { I, P, av, scene, topBar, page, sheet, dock, col, render, verified } = K;

const H = 640;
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
const box = (rows) => `<div class="-mx-[13px] mt-3 rounded-2xl bg-white/[.03] border border-white/[.08] divide-y divide-white/[.06] overflow-hidden">${rows}</div>`;
const tech = (ic, l, v, copy) => `<div class="flex items-center gap-3 px-3 h-[54px]"><span class="w-8 h-8 rounded-lg bg-white/[.06] flex items-center justify-center text-zinc-400">${I(ic, 14)}</span><div class="flex-1"><div class="text-[9px] font-bold text-gray-500 uppercase">${l}</div><div class="text-[12px] text-gray-300" style="font-family:monospace">${v}</div></div>${copy ? `<span class="text-zinc-600">${I('Copy', 14)}</span>` : ''}</div>`;
const tile = (sc, extra = '') => `<div class="relative flex-1 h-[116px] rounded-[12px] overflow-hidden">${scene(sc, 90, 116)}${extra}</div>`;
const badge = (ic, t = '') => `<span class="absolute top-1.5 right-1.5 h-[17px] px-1 rounded-full bg-black/55 text-[9px] font-bold flex items-center gap-0.5">${I(ic, 9, 2.5)}${t}</span>`;
const strip = `<div class="-mx-[13px] mt-3 flex gap-[4px]">${tile('aurora', badge('Play'))}${tile('city')}${tile('snow', badge('Copy', '3'))}${tile('desert')}</div>`;
const faces = (l, s = 24) => `<span class="flex flex-shrink-0">${l.map((p, i) => `<span class="rounded-full ring-2 ring-[#0a0a0a] flex" style="${i ? 'margin-left:-8px' : ''}">${av(p, s)}</span>`).join('')}</span>`;
const F3 = [P.lucia, P.mateo, P.sofi];
const known = `<b class="text-white font-bold">Lucía</b>, <b class="text-white font-bold">Mateo</b> and 12 more you follow`;
const fact = (ic, t) => `<span class="flex items-center gap-1.5">${I(ic, 13, 2, 'text-zinc-500')}${t}</span>`;
const facts = (list, cls = '') => `<div class="flex items-center gap-4 text-[11.5px] text-zinc-400 font-medium ${cls}">${list.join('')}<span class="ml-auto text-zinc-600">${I('ChevronRight', 14)}</span></div>`;
const JOINED = fact('CalendarDays', 'Joined April 2023'), LAST = fact('Clock', 'Last post 3h ago');

const today = box(tech('Server', 'PDS Host', 'kai.photo') + tech('Hash', 'DID (Identity)', 'did:plc:7kq3mw...x2vd', true));
const A = strip + facts([JOINED, LAST], 'mt-3');
const B = box(`<div class="flex items-center gap-3 px-3 h-[56px]">${faces(F3, 28)}<div class="flex-1 min-w-0"><div class="text-[9px] font-bold text-gray-500 uppercase">Followed by</div><div class="text-[12px] text-zinc-400 truncate">${known}</div></div><span class="text-zinc-600">${I('ChevronRight', 15)}</span></div>
  <div class="px-3 h-[42px] flex items-center"><div class="flex-1">${facts([JOINED, LAST])}</div></div>`);
const C = `<div class="flex items-center gap-2.5 mt-3 text-[12px] text-zinc-400">${faces(F3, 22)}<span class="truncate">Followed by ${known.replace(" you follow", "")}</span></div>${strip}${facts([JOINED, LAST], 'mt-3')}`;

// ── Second sheet: the other cases, and where the technical data goes.
const bare = card(facts([fact('CalendarDays', 'Joined November 2026'), fact('Clock', 'Last post 5d ago')], 'mt-3 pt-3 border-t border-white/[.07]'), P.tomas, ['9', '31', '84'], 'Aprendiendo de a poco.');
const row = (ic, l, v, sub, right = '') => `<div class="flex items-center gap-3 px-3.5 py-3"><span class="w-9 h-9 rounded-xl bg-white/[.06] flex items-center justify-center text-zinc-300 flex-shrink-0">${I(ic, 16)}</span><div class="flex-1 min-w-0"><div class="text-[13.5px] font-bold">${l}</div><div class="text-[12px] text-zinc-300 truncate mt-0.5">${v}</div><div class="text-[11px] text-zinc-500 leading-[14px] mt-0.5">${sub}</div></div>${right ? `<span class="text-zinc-500">${I(right, 15)}</span>` : ''}</div>`;
const about = phone(page(`${scene('aurora')}${topBar('<span></span>')}${sheet(`<div class="px-4 pt-4 pb-5"><div class="flex items-center gap-3 mb-3">${av(P.kai, 38)}<div class="flex-1"><div class="text-[17px] font-black leading-tight">About this account</div><div class="text-[12px] text-zinc-400">@${P.kai.handle}</div></div><span class="h-[30px] px-3.5 rounded-full bg-white text-black text-[12px] font-black flex items-center">DONE</span></div>
  <div class="rounded-[18px] bg-white/[.04] border border-white/10 divide-y divide-white/[.06]">
  ${row('CalendarDays', 'Joined', 'April 14, 2023', 'When the account was created')}
  ${row('BadgeCheck', 'Own domain', 'kai.photo', 'This person controls that web domain')}
  ${row('Server', 'Server', 'morel.us-east.host.bsky.network', 'Where the posts are kept (PDS)')}
  ${row('Fingerprint', 'Permanent ID', 'did:plc:7kq3mw5fhz2…x2vd', 'Never changes, even with a new @handle (DID)', 'Copy')}</div></div>`, { cls: 'bg-[#0f0f10]' })}`) + dock(0));

render(__dirname, {
  'options-1': ['Profile card: the bottom part', 'What to show where "PDS Host" and "DID" are today. Every piece is data Bluesky already sends with the profile or its posts.', [
    col('Today', 'Technical, and "PDS Host" is a guess: with an own domain it repeats the @handle.', card(today)),
    col('A · Latest posts', 'Their last four photos or videos; a tap opens that post. One small line of facts.', card(A)),
    col('B · People you know', 'Who you follow that follows them, and the facts. The shortest one.', card(B)),
    col('C · Both (recommended)', 'Who you know in one line, then the latest posts and the facts.', card(C)),
  ]],
  'details-1': ['Profile card: the rest', 'The same for A, B and C.', [
    col('Nothing to show', 'No photos and nobody in common: only the line of facts stays, never an empty box.', bare),
    col('A tap on the facts line', 'The technical data moves here, in plain words and with the real values.', about),
  ]],
}, { tag: 'SkyReels · round 1' });
