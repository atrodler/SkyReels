// Final design: side menu, notifications panel, accounts, sign in (docs/specs/navigation.md).
// Run: node docs/design/navigation/final.cjs
const K = require('../kit.cjs');
const { I, P, av, scene, topBar, homePill, dock, page, phone, col, render } = K;

const behind = page(`${scene('ocean')}${topBar(homePill('Photos'))}`) + dock(0);
const dim = '<div class="absolute inset-0 bg-black/40 backdrop-blur-[2px] z-40"></div>';

// ── Side menu ───────────────────────────────────────────────────────────────
const sec = (t) => `<div class="flex items-center gap-3 px-4 pt-4 pb-1.5"><span class="w-3 h-px bg-white/15"></span><span class="text-[9.5px] font-black tracking-[.18em] text-zinc-500">${t}</span><span class="flex-1 h-px bg-white/[.08]"></span></div>`;
const item = (ic, t) => `<div class="flex items-center gap-3.5 px-5 h-[38px] text-[14px] font-semibold text-zinc-200">${I(ic, 19, 1.75, 'text-zinc-300')}${t}</div>`;
const menuPanel = (extra = '') => `<div class="absolute inset-y-0 left-0 w-[280px] bg-[#050909]/90 backdrop-blur-3xl border-r border-white/10 z-50 flex flex-col">
  <div class="flex items-center gap-2 px-3 pt-2 h-[52px]"><span class="w-[40px] h-[40px] rounded-full bg-white/10 border border-white/15 flex items-center justify-center">${I('X', 20)}</span>
    <div class="flex-1 h-[48px] rounded-full bg-white/[.06] border border-white/10 flex items-center gap-2.5 pl-1.5 pr-3">${av(P.me, 38)}<div class="min-w-0"><div class="text-[14px] font-bold leading-tight">${P.me.name}</div><div class="text-[11px] text-zinc-400 truncate">@${P.me.handle}</div></div></div></div>
  ${sec('PERSONAL')}${item('User', 'Profile')}${item('MessageCircle', 'Messages')}${item('Grid3x3', 'My Feeds')}
  ${sec('DISCOVER')}${item('Compass', 'Explore')}${item('Hash', 'Feeds')}${item('TrendingUp', 'Trends')}${item('Users', 'People')}${item('Search', 'Search')}
  ${sec('LIBRARY')}${item('Bookmark', 'Saved')}${item('Heart', 'Likes')}${item('List', 'Lists')}${item('History', 'History')}
  <div class="mt-auto border-t border-white/10 h-[52px] flex items-center gap-3.5 px-6 text-[14px] font-semibold text-zinc-200">${I('Settings', 18, 1.75, 'text-zinc-300')}Settings</div></div>${extra}`;
const menu = phone(behind + dim + menuPanel());

// ── Accounts drawer (tap the account card) ──────────────────────────────────
const acc = (p, active) => `<div class="flex items-center gap-3 px-3 h-[64px] rounded-[18px] ${active ? 'bg-white/[.06] border border-blue-500/40' : 'bg-white/[.03] border border-white/10'}">${av(p, 40)}
  <div class="flex-1 min-w-0"><div class="text-[14px] font-bold">${p.name}</div><div class="text-[12px] text-zinc-400 truncate">@${p.handle}</div></div>
  ${active ? '<span class="h-[26px] px-3 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[11px] font-bold flex items-center">Active</span>' : ''}${I('Ellipsis', 18, 2, 'text-zinc-500')}</div>`;
const accounts = phone(behind + dim + menuPanel(`<div class="absolute inset-0 bg-black/60 backdrop-blur-md z-[55]"></div>
  <div class="absolute inset-x-0 bottom-0 rounded-t-[28px] bg-[#0f0f10]/95 border-t border-white/10 z-[60] px-3 pb-6">
  <div class="w-10 h-1 rounded-full bg-white/25 mx-auto mt-2.5"></div><div class="text-[18px] font-black px-2 pt-4 pb-3">Accounts</div>
  <div class="flex flex-col gap-2">${acc(P.me, true)}${acc(P.nora, false)}</div>
  <div class="mt-3 h-[48px] rounded-full bg-white/[.06] border border-white/10 flex items-center justify-center gap-2 text-[14px] font-bold">${I('Plus', 17)}Add another account</div></div>`));

// ── Notifications panel ─────────────────────────────────────────────────────
const KIND = { like: ['Heart', 'bg-red-500'], comment: ['MessageCircle', 'bg-green-500'], repost: ['Repeat2', 'bg-purple-500'], quote: ['Quote', 'bg-yellow-500'], mention: ['AtSign', 'bg-sky-500'], follow: ['UserPlus', 'bg-blue-500'] };
const tile = (kind, sc) => `<span class="relative flex-shrink-0"><span class="w-[50px] h-[50px] rounded-[12px] overflow-hidden bg-white/[.06] border border-white/10 flex items-center justify-center text-zinc-300 relative">${sc ? K.scene(sc, 100, 100) : I(kind === 'follow' ? 'Users' : 'AlignLeft', 20)}</span>
  <span class="absolute -bottom-0.5 -right-0.5 w-[18px] h-[18px] rounded-full ${KIND[kind][1]} border-2 border-[#050505] flex items-center justify-center">${I(KIND[kind][0], 9, 2.5)}</span></span>`;
const faces = (ps) => `<span class="flex">${ps.map((p, i) => `<span class="rounded-full border-[3px] border-[#0b0b0b] relative" style="margin-left:${i ? -20 : 0}px;z-index:${3 - i}">${av(p, 40)}</span>`).join('')}</span>`;
const nrow = (kind, sc, head, ctx, ps, time, unread = false) => `<div class="relative flex items-center gap-3 px-3 py-3 ${unread ? 'bg-blue-500/[.07]' : ''}">
  <div class="absolute inset-x-0 top-0 -translate-y-1/2 flex items-center gap-1"><span class="flex-1 h-px bg-white/[.09]"></span><span class="text-[9px] text-zinc-500">${time}</span><span class="w-3 h-px bg-white/[.09]"></span></div>
  ${tile(kind, sc)}<div class="flex-1 min-w-0"><div class="text-[12px] leading-[16px]">${head}</div>${ctx ? `<div class="flex items-center gap-0.5 text-[11px] text-zinc-500 mt-[2px] truncate">${I('CornerDownRight', 12, 2, 'text-zinc-600 flex-shrink-0')}<span class="truncate">${ctx}</span></div>` : ''}</div>${faces(ps)}</div>`;
const b = (t) => `<b class="font-semibold text-white">${t}</b>`;
const g = (t) => `<span class="text-zinc-500">${t}</span>`;
const title = (t) => `<div class="px-4 pt-2.5 pb-2 text-[9.5px] font-black uppercase tracking-[.15em] text-zinc-500">${t}</div>`;
const filters = `<div class="absolute inset-x-0 bottom-0 h-[90px] bg-gradient-to-t from-black/80 to-transparent"></div><div class="absolute inset-x-0 bottom-3 flex justify-center">
  <div class="h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center px-1 gap-0.5"><span class="h-[32px] px-3 rounded-full bg-white text-black text-[12px] font-bold flex items-center gap-1.5">${I('Layers', 15)}All</span>
  ${['Heart', 'MessageCircle', 'Repeat2', 'Quote', 'AtSign', 'UserPlus'].map((ic) => `<span class="w-[34px] h-[32px] flex items-center justify-center text-zinc-300">${I(ic, 15)}</span>`).join('')}</div></div>`;
const notifs = phone(behind + dim + `<div class="absolute inset-y-0 right-0 w-[380px] bg-[#050505]/85 backdrop-blur-3xl border-l border-white/10 z-50">
  <div class="flex items-center justify-between px-4 pt-[14px] pb-2"><div class="flex items-center gap-2.5"><span class="text-[18px] font-black tracking-tight">Notifications</span><span class="bg-red-500 text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none">3</span></div>
  <span class="w-[40px] h-[40px] rounded-full bg-white/10 border border-white/15 flex items-center justify-center">${I('X', 20)}</span></div>
  ${title('New')}${nrow('like', 'sunset', `${b('Lucía Fernández')} ${g('and 2 others liked your post')}`, 'Last light over the hills', [P.lucia, P.mateo, P.kai], '4m', true)}
  ${nrow('comment', 'sunset', `${b('Mateo Ruiz')} ${g('replied')}`, 'Where was this? Looks unreal', [P.mateo], '12m', true)}
  ${nrow('follow', '', `${b('Nora Walks')} ${g('followed you')}`, '', [P.nora], '20m', true)}
  ${title('Earlier')}${nrow('repost', 'aurora', `${b('Kai Mendes')} ${g('reposted your post')}`, 'Northern lights, finally', [P.kai], '2h')}
  ${nrow('quote', 'forest', `${b('Ana · ilustración')} ${g('quoted your post')}`, 'This palette is everything', [P.ana], '5h')}
  ${nrow('mention', '', `${b('Tomás Ibarra')} ${g('mentioned you')}`, '@lena.bsky.social you have to see this', [P.tomas], '1d')}
  ${nrow('follow', '', `${b('Sofi R.')} ${g('and 4 others followed you')}`, '', [P.sofi, P.diego, P.galeria], '2d')}
  ${filters}</div>`);

// ── Sign in ─────────────────────────────────────────────────────────────────
const field = (lab, ic, ph, info = false) => `<div class="flex items-center justify-between px-4 text-[10px] font-black tracking-[.18em] text-zinc-500">${lab}${info ? I('Info', 13) : ''}</div>
  <div class="mt-2 h-[56px] rounded-[16px] bg-white/[.04] border border-white/10 flex items-center gap-3 px-4 text-[15px] text-zinc-500">${I(ic, 17)}${ph}</div>`;
const login = phone(`<div class="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_25%,#1e1b4b_0%,#05050a_55%,#000_100%)]"></div>
  <div class="absolute inset-x-8 top-[156px] flex flex-col items-center">
  <span class="w-[80px] h-[80px] rounded-[22px] bg-gradient-to-br from-blue-500 to-violet-600 flex items-center justify-center shadow-[0_10px_50px_rgba(99,102,241,.45)]">${I('Cloud', 38, 2)}</span>
  <div class="text-[34px] font-black tracking-tight mt-5">SkyReels</div><div class="text-[10px] tracking-[.12em] text-zinc-400 mt-1">VERTICAL VIDEO FOR BLUESKY</div></div>
  <div class="absolute inset-x-8 top-[370px]">${field('PROTOCOL HANDLE', 'AtSign', 'alice.bsky.social')}<div class="h-5"></div>${field('APP PASSWORD', 'Lock', '<span class="tracking-[.3em]">•••• •••• •••• ••••</span>', true)}
  <div class="mt-4 flex gap-2.5"><span class="flex-1 h-[56px] rounded-[16px] bg-white text-black text-[15px] font-black flex items-center justify-center">Sign In</span>
  <span class="w-[56px] h-[56px] rounded-[16px] bg-[#1185fe] flex items-center justify-center shadow-[0_6px_30px_rgba(17,133,254,.5)]"><svg width="26" height="23" viewBox="0 0 600 530"><path fill="#fff" d="m135.72 44.03c66.496 49.921 138.02 151.14 164.28 205.46 26.262-54.316 97.782-155.54 164.28-205.46 47.98-36.021 125.72-63.892 125.72 24.795 0 17.712-10.155 148.79-16.111 170.07-20.703 73.984-96.144 92.854-163.25 81.433 117.3 19.964 147.14 86.092 82.697 152.22-122.39 125.59-175.91-31.511-189.63-71.766-2.514-7.3797-3.6904-10.832-3.7077-7.8964-0.0174-2.9357-1.1937 0.51669-3.7077 7.8964-13.714 40.255-67.233 197.36-189.63 71.766-64.444-66.128-34.605-132.26 82.697-152.22-67.108 11.421-142.55-7.4491-163.25-81.433-5.9562-21.282-16.111-152.36-16.111-170.07 0-88.687 77.742-60.816 125.72-24.795z"/></svg></span></div>
  <div class="text-center text-[9px] font-black tracking-[.2em] text-zinc-600 mt-8">POWERED BY AT PROTOCOL</div></div>`);

render(__dirname, {
  navigation: ['Menu, notifications, accounts and sign in', 'The menu button opens the side menu from the left; the bell opens the notifications panel from the right. Both slide over the page, which dims behind them; the X closes them (back and a swipe too).', [
    col('Side menu', 'Your account card on top (tap: Accounts), three groups, Settings at the bottom.', menu),
    col('Accounts', 'Every signed-in account; the active one marked; ⋯ to sign out of one.', accounts),
    col('Notifications', 'New and Earlier; a picture with the kind\'s badge, who and what, their faces. Filters at the bottom.', notifs),
    col('Sign in', 'Without an account (and Add another account): handle and app password, or Sign in with Bluesky (the butterfly).', login),
  ]],
});
