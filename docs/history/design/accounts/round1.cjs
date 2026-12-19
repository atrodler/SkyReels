// Side menu → accounts (owner 2026-12-17): redesign the switch / add account part; its place (top of the menu, next
// to the X) is liked, other ideas welcome. Three options, each at rest and in use.
// Run: node docs/history/design/accounts/round1.cjs → option-A.png, option-B.png, option-C.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 18, sw = 2, cls = '') => {
  if (!icons[n]) throw new Error('icon ' + n);
  return S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));
};

// Real-looking accounts (photos stand in as gradients). No invented numbers: nothing shows unread counts per account.
const ACC = [
  { name: 'Alejandro', user: 'alejandro', server: 'bsky.social', g: '#60a5fa,#1d4ed8' },
  { name: 'SkyReels Dev', user: 'skyreels', server: 'bsky.social', g: '#f9a8d4,#be185d' },
  { name: 'Photo Walks', user: 'walks', server: 'eurosky.social', g: '#fcd34d,#b45309' },
];
const av = (a, s = 36, ring = '') => `<span class="inline-block rounded-full flex-shrink-0 ${ring}" style="width:${s}px;height:${s}px;background:radial-gradient(circle at 35% 30%,${a.g.split(',')[0]},${a.g.split(',')[1]})"></span>`;
// The app's handle pill: name | server in green.
const pill = (a, sm = false) => `<span class="inline-flex items-center ${sm ? 'h-[18px]' : 'h-5'} rounded-full border border-white/10 bg-black/40 overflow-hidden"><span class="px-1.5 text-[10px] font-bold text-white">${a.user}</span><span class="w-px h-full bg-white/10"></span><span class="px-1.5 text-[10px] font-bold text-emerald-400">${a.server}</span></span>`;

const cat = (t) => `<div class="flex items-center gap-2 px-4 mt-4 mb-1.5"><span class="text-[9px] font-black tracking-[.18em] text-zinc-500">${t}</span><span class="flex-1 h-px bg-white/5"></span></div>`;
const row = (ic, t) => `<div class="flex items-center gap-3 px-4 h-[38px] text-[13px] font-medium text-zinc-200">${I(ic, 17, 1.75, 'text-zinc-300')}${t}</div>`;
const rows = `${cat('PERSONAL')}${row('User', 'Profile')}${row('MessageCircle', 'Messages')}${row('Grid3x3', 'My Feeds')}
${cat('DISCOVER')}${row('Compass', 'Explore')}${row('Hash', 'Feeds')}${row('TrendingUp', 'Trends')}${row('Search', 'Search')}
${cat('LIBRARY')}${row('Bookmark', 'Saved')}${row('Heart', 'Likes')}${row('List', 'Lists')}${row('Clock', 'History')}`;
const close = `<span class="absolute left-3 top-[7px] w-10 h-10 rounded-full bg-black/50 border border-white/15 flex items-center justify-center z-40">${I('X', 18)}</span>`;
const settings = `<div class="absolute bottom-0 inset-x-0 h-[52px] border-t border-white/10 flex items-center gap-3 px-6 text-[13px] text-zinc-200">${I('Settings', 17, 1.75)} Settings</div>`;
const BUTTERFLY = `<svg width="16" height="14" viewBox="0 0 600 530"><path fill="currentColor" d="m135.72 44.03c66.496 49.921 138.02 151.14 164.28 205.46 26.262-54.316 97.782-155.54 164.28-205.46 47.98-36.021 125.72-63.892 125.72 24.795 0 17.712-10.155 148.79-16.111 170.07-20.703 73.984-96.144 92.854-163.25 81.433 117.3 19.964 147.14 86.092 82.697 152.22-122.39 125.59-175.91-31.511-189.63-71.766-2.514-7.3797-3.6904-10.832-3.7077-7.8964-0.0174-2.9357-1.1937 0.51669-3.7077 7.8964-13.714 40.255-67.233 197.36-189.63 71.766-64.444-66.128-34.605-132.26 82.697-152.22-67.108 11.421-142.55-7.4491-163.25-81.433-5.9562-21.282-16.111-152.36-16.111-170.07 0-88.687 77.742-60.816 125.72-24.795z"/></svg>`;

const phone = (menu, overlay = '') => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 flex-shrink-0" style="background:radial-gradient(circle at 70% 45%,#2b6f6a,#0b2a2a 60%,#041010)">
  <div class="absolute inset-0 bg-black/40"></div>
  <div class="absolute inset-y-0 left-0 w-[280px] bg-[#050505]/90 border-r border-white/10 text-white">${menu}${settings}</div>
  ${close}${overlay}</div>`;

// ── Option A: the card stays; the other accounts are a row of photos under it, always in sight — one tap switches.
const cardA = (a) => `<div class="absolute left-[60px] right-3 top-[7px] h-[48px] flex items-center gap-2.5 px-1.5 rounded-2xl bg-white/5 border border-white/10">
  ${av(a, 36, 'ring-2 ring-blue-500 ring-offset-2 ring-offset-[#050505]')}<div class="min-w-0"><div class="text-[13px] font-bold leading-tight">${a.name}</div><div class="mt-1">${pill(a, true)}</div></div></div>`;
const avatarsRow = (others, held) => `<div class="absolute left-[60px] right-3 top-[64px] flex items-center gap-2.5 px-1">
  ${others.map((o, i) => `<span class="relative flex">${av(o, 30, held === i ? 'ring-2 ring-white/70' : 'opacity-90')}</span>`).join('')}
  <span class="w-[30px] h-[30px] rounded-full border border-dashed border-white/30 flex items-center justify-center text-zinc-300">${I('Plus', 15)}</span>
  <span class="text-[10px] text-zinc-500 ml-0.5">Tap to switch</span></div>`;
const menuA = (held) => `${cardA(ACC[0])}${avatarsRow(ACC.slice(1), held)}<div class="absolute inset-x-0 top-[100px] bottom-[52px] overflow-hidden">${rows}</div>`;
const holdA = `<div class="absolute left-[62px] top-[100px] w-[210px] rounded-2xl bg-[#1a1a1a] border border-white/10 shadow-2xl p-1.5 z-50">
  <div class="flex items-center gap-2.5 p-2">${av(ACC[1], 30)}<div class="min-w-0"><div class="text-[12px] font-bold">${ACC[1].name}</div><div class="mt-1">${pill(ACC[1], true)}</div></div></div>
  <div class="h-px bg-white/5 my-1 mx-2"></div>
  <div class="flex items-center gap-2.5 px-3 h-9 text-[12px] font-semibold text-white">${I('ArrowLeftRight', 15)} Switch to this account</div>
  <div class="flex items-center gap-2.5 px-3 h-9 text-[12px] font-semibold text-red-400">${I('LogOut', 15)} Sign out of it</div></div>`;

// ── Option B: tapping the card opens the list inside the menu (it pushes the rows down, no floating box). Every
//    account shows its full name and server, and its own visible sign-out button.
const cardB = (a, open) => `<div class="absolute left-[60px] right-3 top-[7px] h-[48px] flex items-center gap-2.5 px-1.5 pr-2 rounded-2xl ${open ? 'bg-white/10 border-white/20' : 'bg-white/5 border-white/10'} border">
  ${av(a, 36)}<div class="min-w-0 flex-1"><div class="text-[13px] font-bold leading-tight">${a.name}</div><div class="mt-1">${pill(a, true)}</div></div>
  <span class="w-6 h-6 rounded-full ${open ? 'bg-white/20 rotate-180' : 'bg-white/5 text-zinc-400'} flex items-center justify-center">${I('ChevronDown', 14)}</span></div>`;
const accRowB = (a, active) => `<div class="flex items-center gap-2.5 h-[52px] px-2 rounded-xl ${active ? 'bg-white/[.07]' : ''}">
  ${av(a, 32, active ? 'ring-2 ring-blue-500 ring-offset-2 ring-offset-[#121212]' : '')}
  <div class="min-w-0 flex-1"><div class="text-[12px] font-bold">${a.name}${active ? ' <span class="ml-1 text-[9px] font-black tracking-wider text-blue-400">ACTIVE</span>' : ''}</div><div class="mt-1">${pill(a, true)}</div></div>
  <span class="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-400" title="Sign out">${I('LogOut', 14)}</span></div>`;
const listB = `<div class="absolute left-3 right-3 top-[64px] rounded-2xl bg-[#121212] border border-white/10 p-1.5">
  ${ACC.map((a, i) => accRowB(a, i === 0)).join('')}
  <div class="flex items-center gap-2.5 h-[48px] px-2 text-[12px] font-bold text-zinc-200"><span class="w-8 h-8 rounded-full border border-dashed border-white/30 flex items-center justify-center">${I('Plus', 15)}</span>Add another account</div>
  <div class="h-px bg-white/5 mx-2 my-1"></div>
  <div class="px-2.5 h-8 flex items-center text-[11px] font-semibold text-zinc-500">Sign out of all accounts</div></div>`;
const menuB = (open) => `${cardB(ACC[0], open)}<div class="absolute inset-x-0 ${open ? 'top-[318px]' : 'top-[60px]'} bottom-[52px] overflow-hidden">${rows}</div>${open ? listB : ''}`;

// ── Option C: the card opens an "Accounts" drawer from the bottom, like the app's other drawers: big rows, a Switch
//    button on each, Sign out under ⋯, and both ways to add one (app password or Sign in with Bluesky).
const cardC = cardB;
const sheetC = `<div class="absolute inset-0 bg-black/50 z-40"></div>
<div class="absolute inset-x-0 bottom-0 rounded-t-[28px] bg-[#0d0d0f] border-t border-white/10 z-50 pb-6">
  <div class="w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5"></div>
  <div class="flex items-center justify-between px-5 mt-3 mb-2"><span class="text-[17px] font-bold">Accounts</span><span class="text-[11px] text-zinc-500">${ACC.length} on this device</span></div>
  <div class="px-3 space-y-1.5">
  ${ACC.map((a, i) => `<div class="flex items-center gap-3 h-[64px] px-3 rounded-2xl ${i === 0 ? 'bg-white/[.07] border border-blue-500/40' : 'bg-white/[.03] border border-white/5'}">
    ${av(a, 40)}<div class="min-w-0 flex-1"><div class="text-[14px] font-bold">${a.name}</div><div class="mt-1">${pill(a)}</div></div>
    ${i === 0 ? '<span class="px-2.5 h-7 rounded-full bg-blue-500/15 text-blue-300 text-[11px] font-bold flex items-center">Active</span>' : '<span class="px-3 h-7 rounded-full bg-white text-black text-[11px] font-bold flex items-center">Switch</span>'}
    <span class="text-zinc-500">${I('Ellipsis', 18)}</span></div>`).join('')}
  </div>
  <div class="px-3 mt-3 grid grid-cols-2 gap-2">
    <div class="h-11 rounded-2xl bg-white/[.06] border border-white/10 flex items-center justify-center gap-2 text-[12px] font-bold">${I('KeyRound', 15)} App password</div>
    <div class="h-11 rounded-2xl bg-[#1185fe] flex items-center justify-center gap-2 text-[12px] font-bold">${BUTTERFLY} Sign in with Bluesky</div>
  </div>
  <div class="text-center text-[11px] text-zinc-500 mt-2.5">Add another account</div></div>`;
const menuC = () => `${cardC(ACC[0], false)}<div class="absolute inset-x-0 top-[60px] bottom-[52px] overflow-hidden">${rows}</div>`;

const page = (title, sub, a, b, la, lb) => `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com/3.4.16"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,sans-serif}</style></head>
<body class="bg-[#0b0b0c] text-white p-7 w-[880px]"><div class="text-[22px] font-bold">${title}</div><div class="text-[13px] text-zinc-400 mt-1 mb-5 max-w-[820px]">${sub}</div>
<div class="flex gap-6"><div><div class="text-[12px] text-zinc-400 mb-2">${la}</div>${a}</div><div><div class="text-[12px] text-zinc-400 mb-2">${lb}</div>${b}</div></div></body></html>`;

const PAGES = {
  'option-A': page('A · Photos row', 'The card stays where it is. Under it, the photos of your other accounts and a "+": one tap switches, no list to open. Holding a photo shows its name, Switch and Sign out.',
    phone(menuA()), phone(menuA(0), holdA), 'At rest: always in sight', 'Holding a photo'),
  'option-B': page('B · List inside the menu', 'Same card. Tapping it opens the list inside the menu (the rows move down) instead of a floating box. Each account shows its full name and server and its own Sign out button (today it only shows with a mouse). "Add another account" and "Sign out of all" at the end.',
    phone(menuB(false)), phone(menuB(true)), 'At rest', 'Card tapped'),
  'option-C': page('C · Accounts drawer', 'Same card. Tapping it opens an "Accounts" drawer from the bottom, like the app’s other drawers: big rows, a Switch button on each, Sign out under ⋯, and both ways to add an account (app password or Sign in with Bluesky).',
    phone(menuC()), phone(menuC(), sheetC), 'At rest', 'Card tapped'),
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const p = await browser.newPage({ viewport: { width: 880, height: 1000 }, deviceScaleFactor: 2 });
  for (const [name, html] of Object.entries(PAGES)) {
    await p.setContent(html, { waitUntil: 'networkidle' });
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(__dirname, `${name}.png`), fullPage: true });
  }
  await browser.close();
})();
