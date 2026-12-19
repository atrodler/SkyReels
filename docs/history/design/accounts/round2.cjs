// Side menu → accounts, round 2 (owner 2026-12-17): option C (Accounts drawer, Switch on the other accounts), but
// one "Add another account" button that opens the existing login screen, and @handle text instead of handle pills
// in the menu card and the drawer.
// Run: node docs/history/design/accounts/round2.cjs → round2-flow.png, round2-button.png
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

const ACC = [
  { name: 'Alejandro', handle: 'alejandro.bsky.social', g: '#60a5fa,#1d4ed8' },
  { name: 'SkyReels Dev', handle: 'skyreels.bsky.social', g: '#f9a8d4,#be185d' },
  { name: 'Photo Walks', handle: 'walks.eurosky.social', g: '#fcd34d,#b45309' },
];
const av = (a, s = 36) => `<span class="inline-block rounded-full flex-shrink-0" style="width:${s}px;height:${s}px;background:radial-gradient(circle at 35% 30%,${a.g.split(',')[0]},${a.g.split(',')[1]})"></span>`;
const at = (a, cls = 'text-[11px]') => `<div class="${cls} text-zinc-400 truncate">@${a.handle}</div>`;

const cat = (t) => `<div class="flex items-center gap-2 px-4 mt-4 mb-1.5"><span class="text-[9px] font-black tracking-[.18em] text-zinc-500">${t}</span><span class="flex-1 h-px bg-white/5"></span></div>`;
const row = (ic, t) => `<div class="flex items-center gap-3 px-4 h-[38px] text-[13px] font-medium text-zinc-200">${I(ic, 17, 1.75, 'text-zinc-300')}${t}</div>`;
const rows = `${cat('PERSONAL')}${row('User', 'Profile')}${row('MessageCircle', 'Messages')}${row('Grid3x3', 'My Feeds')}
${cat('DISCOVER')}${row('Compass', 'Explore')}${row('Hash', 'Feeds')}${row('TrendingUp', 'Trends')}${row('Search', 'Search')}
${cat('LIBRARY')}${row('Bookmark', 'Saved')}${row('Heart', 'Likes')}${row('List', 'Lists')}${row('Clock', 'History')}`;
const close = `<span class="absolute left-3 top-[7px] w-10 h-10 rounded-full bg-black/50 border border-white/15 flex items-center justify-center z-30">${I('X', 18)}</span>`;
const settings = `<div class="absolute bottom-0 inset-x-0 h-[52px] border-t border-white/10 flex items-center gap-3 px-6 text-[13px] text-zinc-200">${I('Settings', 17, 1.75)} Settings</div>`;

// Menu card: photo, name, @handle (no pill), and a small "switch" mark that says it opens the accounts.
const card = (a) => `<div class="absolute left-[60px] right-3 top-[7px] h-[48px] flex items-center gap-2.5 px-1.5 pr-2 rounded-2xl bg-white/5 border border-white/10">
  ${av(a, 36)}<div class="min-w-0 flex-1"><div class="text-[13px] font-bold leading-tight truncate">${a.name}</div>${at(a, 'text-[11px] mt-0.5')}</div>
  <span class="w-6 h-6 rounded-full bg-white/5 text-zinc-400 flex items-center justify-center flex-shrink-0">${I('ChevronsUpDown', 13)}</span></div>`;
const menu = `${card(ACC[0])}<div class="absolute inset-x-0 top-[60px] bottom-[52px] overflow-hidden">${rows}</div>`;

const phone = (overlay = '') => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[28px] border border-white/10 flex-shrink-0" style="background:radial-gradient(circle at 70% 45%,#2b6f6a,#0b2a2a 60%,#041010)">
  <div class="absolute inset-0 bg-black/40"></div>
  <div class="absolute inset-y-0 left-0 w-[280px] bg-[#050505]/90 border-r border-white/10 text-white">${menu}${settings}</div>
  ${close}${overlay}</div>`;

const accRow = (a, i, dots) => `<div class="relative flex items-center gap-3 h-[64px] px-3 rounded-2xl ${i === 0 ? 'bg-white/[.07] border border-blue-500/40' : 'bg-white/[.03] border border-white/5'}">
  ${av(a, 40)}<div class="min-w-0 flex-1"><div class="text-[14px] font-bold truncate">${a.name}</div>${at(a, 'text-[12px] mt-0.5')}</div>
  ${i === 0 ? '<span class="px-2.5 h-7 rounded-full bg-blue-500/15 text-blue-300 text-[11px] font-bold flex items-center">Active</span>' : '<span class="px-3 h-7 rounded-full bg-white text-black text-[11px] font-bold flex items-center">Switch</span>'}
  <span class="w-7 h-7 -mr-1 rounded-full flex items-center justify-center ${dots ? 'bg-white/10 text-white' : 'text-zinc-500'}">${I('Ellipsis', 18)}</span></div>`;

const ADD = {
  dashed: `<div class="mx-3 mt-3 h-[56px] rounded-2xl border border-dashed border-white/20 flex items-center gap-3 px-3 text-[14px] font-bold">
    <span class="w-10 h-10 rounded-full border border-dashed border-white/30 flex items-center justify-center">${I('Plus', 18)}</span>Add another account</div>`,
  solid: `<div class="mx-3 mt-3 h-12 rounded-full bg-white text-black flex items-center justify-center gap-2 text-[14px] font-bold">${I('UserPlus', 17)} Add another account</div>`,
  glass: `<div class="mx-3 mt-3 h-12 rounded-full bg-white/[.08] border border-white/10 flex items-center justify-center gap-2 text-[14px] font-bold">${I('Plus', 17)} Add another account</div>`,
};
const dotsMenu = `<div class="absolute right-6 top-[668px] w-[200px] rounded-2xl bg-[#1c1c1f] border border-white/10 shadow-2xl p-1.5 z-[60]">
  <div class="flex items-center gap-2.5 px-3 h-10 text-[13px] font-semibold">${I('User', 15)} View profile</div>
  <div class="flex items-center gap-2.5 px-3 h-10 text-[13px] font-semibold text-red-400">${I('LogOut', 15)} Sign out</div></div>`;
const sheet = (add, dotsOn) => `<div class="absolute inset-0 bg-black/50 z-40"></div>
<div class="absolute inset-x-0 bottom-0 rounded-t-[28px] bg-[#0d0d0f] border-t border-white/10 z-50 pb-7 text-white">
  <div class="w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5"></div>
  <div class="px-5 mt-3 mb-2.5 text-[17px] font-bold">Accounts</div>
  <div class="px-3 space-y-1.5">${ACC.map((a, i) => accRow(a, i, dotsOn && i === 1)).join('')}</div>
  ${ADD[add]}</div>${dotsOn ? dotsMenu : ''}`;
const head = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com/3.4.16"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,sans-serif}</style></head>`;
const col = (label, html) => `<div><div class="text-[12px] text-zinc-400 mb-2">${label}</div>${html}</div>`;
const pageOf = (w, title, sub, cols) => `${head}<body class="bg-[#0b0b0c] text-white p-7" style="width:${w}px"><div class="text-[22px] font-bold">${title}</div>
<div class="text-[13px] text-zinc-400 mt-1 mb-5">${sub}</div><div class="flex gap-6">${cols}</div></body></html>`;

const PAGES = {
  'round2-flow': [1300, 'C2 · Accounts drawer', 'The menu card and the drawer show @handle, no pills. Switch changes account; ⋯ has View profile and Sign out. "Add another account" opens the login screen that already exists.',
    col('1 · Menu', phone()) + col('2 · Card tapped', phone(sheet('dashed', false))) + col('3 · ⋯ on another account', phone(sheet('dashed', true)))],
  'round2-button': [1300, '"Add another account": three looks', 'Same drawer, only the button changes. Each one opens the existing login screen.',
    col('a · Dashed row (like an empty account)', phone(sheet('dashed', false))) + col('b · White button', phone(sheet('solid', false))) + col('c · Glass button', phone(sheet('glass', false)))],
};

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  for (const [name, [w, t, s, c]] of Object.entries(PAGES)) {
    const p = await browser.newPage({ viewport: { width: w, height: 1000 }, deviceScaleFactor: 2 });
    await p.setContent(pageOf(w, t, s, c), { waitUntil: 'networkidle' });
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(__dirname, `${name}.png`), fullPage: true });
    await p.close();
  }
  await browser.close();
})();
