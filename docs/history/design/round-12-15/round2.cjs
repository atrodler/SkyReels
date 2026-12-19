// Owner's list of 2026-12-15, second part. Four mockups:
//  empty-tabs.png     — a profile tab with nothing in it: icon, a big white title, a short grey line
//  sound-pill.png     — what to do with the "Original Sound" pill (Bluesky has no music)
//  explore-people.png — where suggested accounts and starter packs could live
//  threads.png        — a thread shown as a carousel of its posts
// Run: node docs/history/design/round-12-15/round2.cjs
const path = require('path');
const { chromium } = require('playwright');
const { W, H, PH, LUCIA, ME, BOB, svg, I, round, handlePill, dock, phone, page, note } = require('./parts.cjs');

Object.assign(I, {
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
  grid: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  trend: '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  thread: '<path d="M4 6h10"/><path d="M4 12h16"/><path d="M4 18h12"/><circle cx="19" cy="6" r="1.5" fill="currentColor"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/>',
  video: '<path d="M10.66 6H14a2 2 0 0 1 2 2v2.5l5.25-3.06A.5.5 0 0 1 22 7.87v8.26a.5.5 0 0 1-.75.43L16 13.5V16a2 2 0 0 1-2 2H8"/><path d="m2 2 20 20"/>',
  list: '<path d="M3 12h.01M3 18h.01M3 6h.01M8 12h13M8 18h13M8 6h13"/>',
  reply: '<polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/>',
  rss: '<path d="M4 11a9 9 0 0 1 9 9"/><path d="M4 4a16 16 0 0 1 16 16"/><circle cx="5" cy="19" r="1"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  alt: '<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M7 15V9h2.5a1.5 1.5 0 0 1 0 3H7M14 9v6h3M19 9v6"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
  userplus: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
});
const av = (bg, s = 26, extra = '') => `<div class="rounded-full shrink-0 ${extra}" style="width:${s}px;height:${s}px;background:${bg}"></div>`;
const sideActions = (bottom = 96) => `<div class="absolute z-20 right-3 flex flex-col items-center gap-3 text-white" style="bottom:${bottom}px">${svg(I.more, 20)}${[['heart', '345'], ['msg', '3'], ['repeat', '12'], ['share', '']].map(([i, n]) => `<div class="flex flex-col items-center gap-1"><div class="w-11 h-11 rounded-full bg-black/40 border border-white/15 flex items-center justify-center">${svg(I[i], 19)}</div>${n ? `<span class="text-[10px] font-bold">${n}</span>` : ''}</div>`).join('')}</div>`;
const shade = `<div class="absolute inset-x-0 bottom-0 h-[50%] bg-gradient-to-t from-black/85 to-transparent"></div>`;
const homeTop = (extra = '') => `${round(svg(I.menu, 18), 12)}
  <div class="absolute z-20 top-[7px] left-[64px] right-[64px] h-10 rounded-full bg-black/40 backdrop-blur-xl border border-white/15 flex items-center p-1 gap-1 text-[13px] font-bold"><span class="px-3 text-white/70">Following</span><span class="h-full px-3 rounded-full bg-white text-black flex items-center gap-1">Mock Photos ${svg(I.down, 10)}</span><span class="ml-auto px-2.5 text-white/70">${svg(I.zap, 16)}</span></div>
  ${round(svg(I.bell, 18), W - 52)}${extra}`;

// ── 1 · Empty profile tabs ───────────────────────────────────────────────────────────────────────────────────
const EMPTY = [
  ['Posts', 'grid', 'No posts yet', 'Hasn\'t shared anything yet.', 'Share your first photo or video.'],
  ['Reposts', 'repeat', 'No reposts yet', 'Hasn\'t reposted anything yet.', 'Posts you repost show up here.'],
  ['Replies', 'msg', 'No replies yet', 'Hasn\'t replied to anyone yet.', 'Your replies show up here.'],
  ['Media', 'image', 'No photos yet', 'Hasn\'t posted photos or videos yet.', 'Your photos and videos show up here.'],
  ['Videos', 'video', 'No videos yet', 'Hasn\'t posted videos yet.', 'Your videos show up here.'],
  ['Feeds', 'hash', 'No feeds yet', 'Hasn\'t made any feeds.', 'Feeds you make show up here.'],
  ['Lists', 'list', 'No lists yet', 'Hasn\'t made any lists.', 'Lists you make show up here.'],
  ['Starter packs', 'package', 'No starter packs yet', 'Hasn\'t made any starter packs.', 'Starter packs you make show up here.'],
];
const miniProfile = (inner) => `<div class="absolute inset-x-0 top-0 h-[300px] opacity-70" style="filter:blur(40px);background:radial-gradient(40% 40% at 20% 15%, #db2777, transparent), radial-gradient(40% 40% at 80% 20%, #0e7490, transparent)"></div>
  ${round(svg(I.menu, 18), 12)}${round(svg(I.back, 20), 60)}<div class="absolute z-20 top-[16px] left-1/2 -translate-x-1/2">${handlePill('bob.rivera.photo')}</div>${round(svg(I.more, 20), W - 100)}${round(svg(I.bell, 18), W - 52)}
  <div class="absolute inset-x-0 top-[60px] px-[25px] z-10"><div class="flex gap-4"><div class="flex-1"><h2 class="text-[22px] font-black leading-6">Bob Rivera</h2>
    <div class="mt-2 flex h-12 rounded-xl bg-zinc-900/70 border border-white/15">${[['0', 'POSTS'], ['8,902', 'FOLLOWERS'], ['311', 'FOLLOWING']].map(([n, l], i) => `<div class="flex-1 flex flex-col items-center justify-center ${i < 2 ? 'border-r border-white/10' : ''}"><b class="text-[14px]">${n}</b><span class="text-[8px] font-bold text-gray-500">${l}</span></div>`).join('')}</div></div>
    <div class="w-20 h-20 rounded-full" style="background:${BOB}"></div></div>
    <div class="mt-2.5 h-8 rounded-xl bg-white text-black font-bold text-[12px] flex items-center justify-center">Follow</div>
    <p class="mt-2.5 text-[11.5px] text-gray-300">Street photography in Buenos Aires.</p></div>
  <div class="absolute inset-x-0 top-[232px] z-10">${inner}</div>
  <div class="absolute left-1/2 -translate-x-1/2 bottom-[70px] z-20 h-10 px-1 rounded-full bg-black/70 border border-white/15 flex items-center gap-1 text-white/80">${['grid', 'repeat', 'msg', 'image', 'video', 'hash', 'list', 'package'].map((k, i) => i === 2 ? `<span class="h-8 px-3 rounded-full bg-white text-black text-[12px] font-bold flex items-center gap-1.5">${svg(I[k], 14)}Replies</span>` : `<span class="w-7 h-8 flex items-center justify-center">${svg(I[k], 14)}</span>`).join('')}</div>${dock(4)}`;
const emptyToday = `<div class="flex flex-col items-center pt-14 px-10 text-center"><div class="w-16 h-16 rounded-full bg-blue-500/10 flex items-center justify-center mb-6 text-blue-400 shadow-[0_0_30px_rgba(59,130,246,0.15)]">${svg(I.msg, 28)}</div>
  <h3 class="text-xl font-black mb-2">No Replies Yet</h3><p class="text-gray-400 text-[13px] max-w-[240px] leading-relaxed">This user hasn't replied to anything yet.</p></div>`;
const [_, icon, title, other] = EMPTY[2];
const emptyE1 = `<div class="flex flex-col items-center pt-16 text-center"><div class="w-14 h-14 rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center mb-4 text-white/80">${svg(I[icon], 24)}</div>
  <h3 class="text-[18px] font-extrabold text-white leading-tight">${title}</h3><p class="text-[12px] text-zinc-500 mt-1">Bob ${other.charAt(0).toLowerCase() + other.slice(1)}</p></div>`;
const emptyE2 = `<div class="px-6 pt-16"><div class="flex items-center gap-3.5"><div class="w-12 h-12 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-white/80 shrink-0">${svg(I[icon], 22)}</div>
  <div class="min-w-0"><h3 class="text-[17px] font-extrabold text-white leading-tight">${title}</h3><p class="text-[12px] text-zinc-500 mt-0.5">Bob ${other.charAt(0).toLowerCase() + other.slice(1)}</p></div></div></div>`;
const emptyE3 = `<div class="px-4 pt-12"><div class="rounded-[22px] bg-white/[0.05] border border-white/10 px-5 py-6 flex flex-col items-center text-center">
  <div class="relative mb-3"><div class="absolute inset-0 rounded-full blur-xl bg-pink-500/40"></div><div class="relative w-12 h-12 rounded-full bg-black/40 border border-white/15 flex items-center justify-center text-white">${svg(I[icon], 22)}</div></div>
  <h3 class="text-[18px] font-extrabold text-white leading-tight">${title}</h3><p class="text-[12px] text-zinc-500 mt-1">Bob ${other.charAt(0).toLowerCase() + other.slice(1)}</p></div></div>`;
const textsPanel = `<div style="width:${W}px"><div class="text-[12px] font-black uppercase tracking-widest text-zinc-200">The texts (every tab)</div><div class="text-[12px] text-zinc-500 mb-2 leading-tight min-h-[46px]">Title (white, big) + one short grey line. Someone else's profile starts with their first name; mine speaks to me</div>
  <div class="rounded-[22px] bg-white/[0.03] border border-white/10 p-4 flex flex-col gap-3">${EMPTY.map(([tab, ic, t, o, m]) => `<div class="flex gap-3 items-start"><div class="w-8 h-8 rounded-lg bg-white/[0.06] flex items-center justify-center text-white/80 shrink-0">${svg(I[ic], 15)}</div>
  <div class="min-w-0"><div class="text-[13px] font-extrabold text-white">${t}</div><div class="text-[11px] text-zinc-500 leading-snug">Others: Bob ${o.charAt(0).toLowerCase() + o.slice(1)}</div><div class="text-[11px] text-zinc-500 leading-snug">Mine: ${m}</div></div></div>`).join('')}</div></div>`;
const emptyPage = page('Profile · a tab with nothing in it',
  'Today: a blue circle, "No Replies Yet" in capitals, a long grey sentence over three lines, and on my own profile a big white "Discover content" button. Proposal: the tab\'s own icon, the title bigger and white, then one short grey line — all the text in two lines. (The Discover button goes away: it only sent you to Explore.)',
  [phone(miniProfile(emptyToday), 'Today', 'Long text, title in capitals, blue circle'),
   phone(miniProfile(emptyE1), 'E1 · Centred', 'Icon in a soft square, title 18 px white, grey line 12 px, all centred'),
   phone(miniProfile(emptyE2), 'E2 · Side by side', 'Icon on the left, the two lines beside it: lighter, more like a list row'),
   phone(miniProfile(emptyE3), 'E3 · Card with glow', 'Centred inside a glass card; the icon glows in the profile\'s colour'),
   textsPanel]);

// ── 2 · The "Original Sound" pill ─────────────────────────────────────────────────────────────────────────────
const SH = 560; // only the bottom of the post
const pill = (ic, text, extra = '') => `<div class="mt-2 inline-flex items-center gap-1.5 h-[22px] px-2.5 rounded-full bg-white/5 backdrop-blur-md border border-white/5 text-[10px] font-medium text-white ${extra}">${svg(I[ic], 10)}<span class="truncate max-w-[200px]">${text}</span></div>`;
const caption = (text, pillHtml, { low = false } = {}) => `<div class="absolute z-20 left-3 right-16 bottom-[70px]">
  <div class="flex items-center gap-2">${av(BOB, 34)}${handlePill('bob.mock.test')}<span class="text-[11px] text-zinc-300">3h</span></div>
  ${text ? `<div class="text-[12.5px] mt-2">${text}</div>` : ''}${pillHtml}</div>`;
const postBg = (bg) => `<div class="absolute inset-0" style="background:${bg}"></div>${shade}`;
const soundPhone = (bg, text, pillHtml, label, sub, extra = '') => phone(`${postBg(bg)}${sideActions(84)}${caption(text, pillHtml)}${extra}${dock(0)}`, label, sub, SH);
const SOUND = pill('music', 'Original Sound • Bob Rivera');
const soundPage = page('Posts · the "Original Sound" pill',
  'Bluesky has no music, so the pill always says the same thing. Two ways out: S0 remove it (the name and photo then sit lower on posts without text, as on TikTok; a small gap could be kept), or S1 keep the same pill but show something real about the post, picked in this order: a thread → a link in the post → the photo\'s description (ALT) → the feed it came from. A tap does what it says. When there is nothing to show, no pill.',
  [soundPhone(PH.sea, 'Golden hour at the old harbour', SOUND, 'Today', 'Always "Original Sound" + the author: not real'),
   soundPhone(PH.sea, '', '', 'S0 · Removed (no text)', 'Without text or pill the name sits at the bottom, like TikTok / Reels'),
   soundPhone(PH.sunset, 'Last night\'s show, what a set', pill('rss', 'From Mock Photos'), 'S1 · The feed it came from', 'Tap → the feed\'s details (save / pin it). In Following: nothing'),
   soundPhone(PH.night, 'New piece about the city at night', pill('globe', 'lanacion.com.ar'), 'S1 · A link in the post', 'Tap → opens the link (the post\'s link card, today hidden behind the photo)'),
   soundPhone(PH.forest, '', pill('alt', 'A forest path after the rain, mist between the trees'), 'S1 · Photo description (ALT)', 'Tap → the full description over the photo (Bluesky\'s ALT text, useful and real)'),
   soundPhone(PH.desert, 'Day 1 of the road trip', pill('thread', 'Thread · 4 posts'), 'S1 · A thread', 'With threads as carousels (mockup 4): tap → the next post')]);

// ── 3 · Explore: accounts and starter packs ──────────────────────────────────────────────────────────────────
const exploreHeader = (active, withPeople) => `${round(svg(I.menu, 18), 12)}
  <div class="absolute z-20 top-[7px] left-1/2 -translate-x-1/2 h-10 rounded-full bg-black/50 backdrop-blur-xl border border-white/15 flex items-center p-1 gap-1 text-white/70">
  ${[['compass', 'Explore'], ['grid', 'Feeds'], ['trend', 'Trends'], ...(withPeople ? [['users', 'People']] : [])].map(([ic, l]) => ic === active ? `<span class="h-8 px-3 rounded-full bg-white text-black text-[13px] font-bold flex items-center gap-1.5">${svg(I[ic], 15)}${l}</span>` : `<span class="w-9 h-8 flex items-center justify-center ${ic === 'users' ? 'text-white' : ''}">${svg(I[ic], 16)}</span>`).join('')}
  <span class="w-px h-5 bg-white/15 mx-0.5"></span><span class="w-9 h-8 flex items-center justify-center">${svg(I.search, 16)}</span></div>${round(svg(I.bell, 18), W - 52)}`;
const PEOPLE = [['Lucía Fernández', 'lucia.photo', 'Film photos · Buenos Aires', LUCIA], ['Kenji Mori', 'kenji.art', 'Ink drawings every day', ME], ['Ana Costa', 'anacosta.bsky.social', 'Birds and wild places', BOB], ['Tom Field', 'tomfield.dev', 'Space pictures, explained', LUCIA]];
const personRow = ([n, h, d, bg]) => `<div class="flex items-center gap-3 px-3 py-2.5">${av(bg, 42)}<div class="flex-1 min-w-0"><div class="text-[13px] font-bold truncate">${n}</div><div class="text-[11px] text-zinc-500 truncate">@${h}</div><div class="text-[11.5px] text-zinc-300 truncate mt-0.5">${d}</div></div><span class="h-8 px-3.5 rounded-full bg-white text-black text-[12px] font-bold flex items-center">Follow</span></div>`;
const PACKS = [['Photographers to follow', 'by Lucía · 48 people', LUCIA], ['Science on Bluesky', 'by Tom · 120 people', ME], ['Illustrators', 'by Kenji · 63 people', BOB]];
const packCard = ([t, by, bg]) => `<div class="w-[180px] shrink-0 rounded-2xl bg-white/[0.05] border border-white/10 p-3"><div class="flex -space-x-2 mb-2.5">${[bg, LUCIA, ME, BOB].map((b) => av(b, 28, 'border-2 border-[#111]')).join('')}</div><div class="text-[13px] font-bold leading-tight">${t}</div><div class="text-[10.5px] text-zinc-500 mt-0.5">${by}</div><div class="mt-2.5 h-7 rounded-full bg-white/10 text-[11px] font-bold flex items-center justify-center gap-1">${svg(I.package, 12)}Open</div></div>`;
const sectionTitle = (t, more = 'See all') => `<div class="flex items-center justify-between px-4 mt-4 mb-1"><span class="text-[11px] font-black uppercase tracking-widest text-zinc-400">${t}</span><span class="text-[11px] font-bold text-blue-400">${more}</span></div>`;
const mosaic = (tiles) => `<div class="grid grid-cols-3 gap-1.5 px-1.5">${tiles.map((t) => `<div class="aspect-[3/4] rounded-xl" style="background:${t}"></div>`).join('')}</div>`;
const peopleSection = `${exploreHeader('users', true)}<div class="absolute inset-x-0 top-[56px] bottom-[56px] overflow-hidden">
  ${sectionTitle('Suggested accounts')}<div class="mx-3 rounded-2xl bg-white/[0.04] border border-white/10 divide-y divide-white/5">${PEOPLE.map(personRow).join('')}</div>
  ${sectionTitle('Starter packs')}<div class="flex gap-2.5 px-3 overflow-hidden">${PACKS.map(packCard).join('')}</div></div>${dock(1)}`;
const exploreToday = `${exploreHeader('compass', false)}<div class="absolute inset-x-0 top-[56px]">${mosaic([PH.sea, PH.sunset, PH.forest, PH.night, PH.flowers, PH.desert, PH.sea, PH.forest, PH.sunset])}</div>${dock(1)}`;
const exploreStrip = `${exploreHeader('compass', false)}<div class="absolute inset-x-0 top-[56px] bottom-[56px] overflow-hidden">${mosaic([PH.sea, PH.sunset, PH.forest, PH.night, PH.flowers, PH.desert])}
  ${sectionTitle('Accounts to follow')}<div class="flex gap-2.5 px-3 overflow-hidden">${PEOPLE.map(([n, h, d, bg]) => `<div class="w-[132px] shrink-0 rounded-2xl bg-white/[0.05] border border-white/10 p-3 flex flex-col items-center text-center">${av(bg, 52)}<div class="text-[12px] font-bold mt-2 truncate w-full">${n}</div><div class="text-[10px] text-zinc-500 truncate w-full">@${h}</div><span class="mt-2 h-7 w-full rounded-full bg-white text-black text-[11px] font-bold flex items-center justify-center">Follow</span></div>`).join('')}</div>
  <div class="mt-3">${mosaic([PH.night, PH.sea, PH.desert])}</div></div>${note('every ~24 photos: a row of accounts, later one of starter packs', 'top:330px;left:14px;right:14px') }${dock(1)}`;
const searchStart = `${round(svg(I.menu, 18), 12)}<div class="absolute z-20 top-[7px] left-[60px] right-[60px] h-10 rounded-full bg-white/10 border border-white/15 flex items-center gap-2 px-3 text-zinc-400 text-[13px]">${svg(I.search, 15)}Search</div>${round(svg(I.bell, 18), W - 52)}
  <div class="absolute inset-x-0 top-[56px] bottom-[56px] overflow-hidden"><div class="px-4 mt-3 text-[11px] font-black uppercase tracking-widest text-zinc-400">Recent</div>
  <div class="px-4 mt-2 flex flex-wrap gap-2">${['landscape', '#filmphotography', '@lucia.photo'].map((t) => `<span class="h-7 px-3 rounded-full bg-white/[0.06] border border-white/10 text-[12px] flex items-center">${t}</span>`).join('')}</div>
  ${sectionTitle('Suggested accounts')}<div class="mx-3 rounded-2xl bg-white/[0.04] border border-white/10 divide-y divide-white/5">${PEOPLE.slice(0, 3).map(personRow).join('')}</div>
  ${sectionTitle('Starter packs')}<div class="flex gap-2.5 px-3 overflow-hidden">${PACKS.map(packCard).join('')}</div></div>${dock(1)}`;
const explorePage = page('Explore · suggested accounts and starter packs',
  'Bluesky\'s app suggests accounts and starter packs on its Explore page (Bluesky gives both: app.bsky.unspecced.getSuggestedUsers and getSuggestedStarterPacks, also by interest). Three places they could go in SkyReels. A starter pack opens its list of people (the drawer the profile\'s Starter packs tab already uses), with "Follow all".',
  [phone(exploreToday, 'Today', 'Explore: only photos and videos; Feeds; Trends; Search'),
   phone(peopleSection, 'X1 · A "People" section', 'A 4th icon in the top pill: suggested accounts, then starter packs. Swiping sideways reaches it like the others'),
   phone(exploreStrip, 'X2 · Rows inside Explore', 'The photos go on; every so often a sideways row of accounts (or starter packs) to follow'),
   phone(searchStart, 'X3 · When opening Search', 'Under the recent searches, before typing: suggested accounts and starter packs')]);

// ── 4 · Threads as carousels ─────────────────────────────────────────────────────────────────────────────────
const threadPill = (n, of, extra = '', top = 56) => `<div class="absolute z-20 left-1/2 -translate-x-1/2 h-7 px-2.5 rounded-full bg-black/45 backdrop-blur-xl border border-white/15 flex items-center gap-2 text-[11px] font-bold whitespace-nowrap" style="top:${top}px">${svg(I.thread, 12)}${n} / ${of}<span class="flex gap-1">${Array.from({ length: of }, (_, k) => `<span class="w-[5px] h-[5px] rounded-full ${k === n - 1 ? 'bg-white' : 'bg-white/40'}"></span>`).join('')}</span>${extra}</div>`;
const TCAP = ['Day 1 of the road trip: leaving Mendoza at sunrise', 'The road climbs for hours and then this. No filter, I promise.', 'Lunch stop: the best empanadas of the whole trip 🥟', 'And the night sky at the campsite. Worth every kilometre.'];
const threadPost = (n, bg, counts, extra = '') => `${bg.startsWith('text:') ? `<div class="absolute inset-0 bg-[#0d0d10] flex items-center px-8"><div class="absolute inset-0 opacity-60" style="background:radial-gradient(60% 40% at 20% 30%, #7c3aed55, transparent), radial-gradient(60% 40% at 80% 70%, #0e749055, transparent)"></div><p class="relative text-[22px] font-extrabold leading-snug">${bg.slice(5)}</p></div>` : `<div class="absolute inset-0" style="background:${bg}"></div>`}${shade}${homeTop(threadPill(n, 4))}
  <div class="absolute z-20 right-3 bottom-[96px] flex flex-col items-center gap-3">${svg(I.more, 20)}${[['heart', counts[0]], ['msg', counts[1]], ['repeat', counts[2]], ['share', '']].map(([i, c]) => `<div class="flex flex-col items-center gap-1"><div class="w-11 h-11 rounded-full bg-black/40 border border-white/15 flex items-center justify-center">${svg(I[i], 19)}</div>${c !== '' ? `<span class="text-[10px] font-bold">${c}</span>` : ''}</div>`).join('')}</div>
  <div class="absolute z-20 left-3 right-16 bottom-[70px]"><div class="flex items-center gap-2">${av(BOB, 34)}${handlePill('bob.mock.test')}<span class="text-[11px] text-zinc-300">3h</span></div><div class="text-[12.5px] mt-2">${bg.startsWith('text:') ? '' : TCAP[n - 1]}</div></div>${extra}${dock(0)}`;
const swipeHint = note('← swipe: the next post of the thread', 'top:420px;left:120px');
const gridWithThread = `${round(svg(I.menu, 18), 12)}${round(svg(I.back, 20), 60)}${round(svg(I.bell, 18), W - 52)}<div class="absolute inset-x-0 top-[60px] grid grid-cols-3 gap-1 px-1.5">${[PH.desert, PH.sea, PH.forest, PH.night, PH.flowers, PH.sunset].map((t, i) => `<div class="relative aspect-[3/4] rounded-[12px] overflow-hidden" style="background:${t}">${i === 0 ? `<span class="absolute top-1.5 right-1.5 flex items-center gap-1 h-[18px] px-1.5 rounded-full bg-black/55 backdrop-blur text-[9px] font-black text-white">${svg(I.thread, 10)} 4</span>` : ''}${i === 2 ? `<span class="absolute top-1.5 right-1.5 flex items-center gap-1 h-[18px] px-1.5 rounded-full bg-black/55 backdrop-blur text-[9px] font-black text-white">${svg(I.layers, 10)} 3</span>` : ''}</div>`).join('')}</div>
  ${note('🧵 4 = a thread of 4 posts (▣ 3 = a carousel of 3 photos, as today)', 'top:430px;left:14px;right:14px')}${dock(4)}`;
// The comments drawer opened on post 2: its own replies, one level down from the thread.
const drawerOn2 = `${threadPost(2, PH.sea, ['1.2k', '24', '40'])}<div class="absolute inset-0 z-30 bg-black/40"></div>
  <div class="absolute z-40 inset-x-0 bottom-0 h-[62%] rounded-t-[28px] bg-[#161616] border-t border-white/10">
  <div class="w-9 h-1 rounded-full bg-white/25 mx-auto mt-2.5"></div><div class="flex items-center justify-between px-4 mt-3"><span class="text-[11px] font-black tracking-widest text-zinc-300">COMMENTS <span class="ml-1 px-1.5 rounded bg-white/10">24</span></span><span class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">${svg(I.close, 14)}</span></div>
  <div class="mx-3 mt-3 rounded-xl bg-white/[0.05] border border-white/10 p-2.5"><div class="flex items-center gap-1.5 text-[10px] text-zinc-400 font-bold">${svg(I.thread, 11)}Post 2 of 4 in Bob's thread</div><div class="text-[12px] text-zinc-300 mt-1 line-clamp-1">${TCAP[1]}</div></div>
  <div class="px-4 mt-3 flex flex-col gap-4">${[[LUCIA, 'lucia.mock.test', 'Where is this?? 😍'], [ME, 'alice.mock.test', 'Paso de Agua Negra?'], [BOB, 'bob.mock.test', 'Yes! Right before the border.']].map(([b, h, t]) => `<div class="flex gap-2">${av(b, 26)}<div class="flex-1"><div class="flex items-center gap-2">${handlePill(h, 10)}<span class="text-[9px] text-zinc-600 font-bold">2h</span><span class="ml-auto text-zinc-600 flex gap-3">${svg(I.heart, 13)}${svg(I.msg, 13)}${svg(I.more, 13)}</span></div><div class="text-[12.5px] text-zinc-300 mt-1">${t}</div></div></div>`).join('')}</div></div>`;
const mixed = threadPost(3, PH.flowers, ['880', '9', '12'], '').replace(threadPill(3, 4), threadPill(3, 4, `<span class="w-px h-3 bg-white/25"></span>${svg(I.layers, 11)}1 / 3`));
const threadsPage = page('Threads · a thread as a carousel of its posts',
  'A thread (one person answering their own post, one after another) shows as one item: its tile says how many posts it has; opened, the top pill says which post you\'re on (like the carousel pill); swiping sideways goes to the next post — its text, likes, replies and reposts change with it, and its comments drawer opens on that post\'s own replies (one level inside the thread). A thread post with several photos: the photos first, then the next post.',
  [phone(gridWithThread, 'In a grid', 'The thread\'s tile shows 🧵 and how many posts (here 4)'),
   phone(threadPost(1, PH.desert, ['2.1k', '58', '96'], swipeHint), 'Opened · post 1 of 4', 'The thread pill under the header; the first post\'s counts'),
   phone(threadPost(2, PH.sea, ['1.2k', '24', '40']), 'Swiped · post 2 of 4', 'Text, likes (1.2k), replies (24), reposts (40) are now post 2\'s'),
   phone(drawerOn2, 'Comments on post 2', 'The drawer shows post 2\'s replies; a line on top says where in the thread you are'),
   phone(mixed, 'Post 3 has 3 photos', 'One pill says both: post 3 of 4 · photo 1 of 3. Swipe: photos 2, 3, then post 4')]);

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  for (const [html, file] of [[emptyPage, 'empty-tabs.png'], [soundPage, 'sound-pill.png'], [explorePage, 'explore-people.png'], [threadsPage, 'threads.png']]) {
    const pg = await browser.newPage({ viewport: { width: 1800, height: 900 }, deviceScaleFactor: 1 });
    await pg.setContent(html, { waitUntil: 'networkidle' });
    await pg.waitForTimeout(1200);
    const body = await pg.locator('body').boundingBox();
    await pg.screenshot({ path: path.join(__dirname, file), fullPage: true, clip: { x: 0, y: 0, width: Math.ceil(body.width), height: Math.ceil(body.height) } });
    await pg.close();
  }
  await browser.close();
})();
