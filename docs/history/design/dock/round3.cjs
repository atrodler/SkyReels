// Dock, round 3 (owner 2026-12-08: "dejemos la forma del dock tal como está, enfoquémonos en sus íconos;
// mostrame al menos 6 variaciones"). The dock stays exactly as today (black bar, cut corners, white Create
// tile, the grey square under the page you're on); only the five icons change.
// Each option: the dock under a bright post (Home active) + its icons at 1.6×, inactive and active.
// Run: node docs/history/design/dock/round3.cjs → options-3.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const L = (n, size, sw, fill = 'none') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, fill }));

const PHOTO = `background:
  radial-gradient(40% 30% at 75% 20%, rgba(255,255,255,.95), transparent 70%),
  linear-gradient(180deg,#bfe3ff 0%,#dff1ff 38%,#7cc7e8 39%,#a9dcee 52%,#f4ead6 53%,#fbf5e8 100%)`;
const ME = 'background:radial-gradient(circle at 30% 30%,#fde68a,#f59e0b 55%,#92400e)';
const CLOUD = 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z'; // the app logo's cloud (lucide "cloud")

// Custom solid shapes where lucide's fill would hide the drawing.
const solid = {
  Compass: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="currentColor"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88" fill="#000"/></svg>`,
  House: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24"><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="currentColor"/><rect x="9.5" y="14" width="5" height="7" rx="1" fill="#000"/></svg>`,
  MessageCircle: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
  User: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24"><circle cx="12" cy="7.5" r="4.5" fill="currentColor"/><path d="M3.5 21a8.5 7 0 0 1 17 0z" fill="currentColor"/></svg>`,
  Cloud: (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24"><path d="${CLOUD}" fill="currentColor"/></svg>`,
};
const cloudLine = (s, sw) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="${CLOUD}"/></svg>`;
const avatar = (s, on) => `<div class="rounded-full" style="width:${s}px;height:${s}px;${ME};box-shadow:0 0 0 ${on ? 2 : 1.5}px ${on ? '#fff' : '#71717a'}"></div>`;

/**
 * An option: icon(key, active, size) for key in home/explore/messages/profile; plus = the Create
 * tile's plus; badge(on) = what Messages shows when there is something unread.
 */
const redDot = () => '<div class="absolute top-2.5 right-2.5 w-2 h-2 bg-red-500 rounded-full border-2 border-black"></div>';
const blueCount = () => '<span class="absolute top-[6px] right-[3px] min-w-[16px] h-4 px-1 rounded-full bg-blue-500 text-[9.5px] font-black text-white flex items-center justify-center border-2 border-black">3</span>';
const line = (name, on, s, w = [2.5, 3]) => L(name, s, on ? w[1] : w[0]);
const OPTIONS = [
  ['0', 'Today', 'House, compass, round bubble, person. Outlined; the active one thicker with a glow. Red dot always on.', {
    icon: (k, on, s) => line({ home: 'House', explore: 'Compass', messages: 'MessageCircle', profile: 'User' }[k], on, s),
    glow: true, plus: [24, 4], badge: redDot }],
  ['A', 'Solid when active', 'Same icons; the page you’re on turns solid white (Instagram / TikTok style), the rest stay outlined. Messages shows a real unread count.', {
    icon: (k, on, s) => { const n = { home: 'House', explore: 'Compass', messages: 'MessageCircle', profile: 'User' }[k]; return on ? solid[n](s) : L(n, s, 2.25); },
    plus: [24, 3.5], badge: blueCount }],
  ['B', 'Thin', 'Same icons, finer lines (like the top buttons): 1.75 inactive, 2.25 active. Lighter and more elegant; the plus thinner too.', {
    icon: (k, on, s) => line({ home: 'House', explore: 'Compass', messages: 'MessageCircle', profile: 'User' }[k], on, s, [1.75, 2.25]),
    glow: true, plus: [22, 2.75], badge: blueCount }],
  ['C', 'Your photo', 'Profile becomes your own photo (white ring when you’re on it); the others as A. The way most social apps do it.', {
    icon: (k, on, s) => k === 'profile' ? avatar(s - 2, on) : (() => { const n = { home: 'House', explore: 'Compass', messages: 'MessageCircle' }[k]; return on ? solid[n](s) : L(n, s, 2.25); })(),
    plus: [24, 3.5], badge: blueCount }],
  ['D', 'Reels', 'Icons that say what each page is here: Home = a play square (the reels), Explore = the mosaic grid, Messages = paper plane, Profile = person in a circle.', {
    icon: (k, on, s) => line({ home: 'SquarePlay', explore: 'LayoutGrid', messages: 'Send', profile: 'CircleUserRound' }[k], on, s, [2.1, 2.6]),
    glow: true, plus: [24, 3.5], badge: blueCount }],
  ['E', 'SkyReels cloud', 'Home is the app’s own cloud (from the logo), Explore sparkles, Messages a square bubble, Profile your photo. Solid when active.', {
    icon: (k, on, s) => k === 'home' ? (on ? solid.Cloud(s + 2) : cloudLine(s + 2, 2.25)) : k === 'profile' ? avatar(s - 2, on) : L({ explore: 'Sparkles', messages: 'MessageSquare' }[k], s, on ? 2.5 : 2.1, on ? 'currentColor' : 'none'),
    plus: [24, 3.5], badge: blueCount }],
  ['F', 'Rounded squares', 'All icons in the same rounded-square family as the Create tile: play square, grid, square bubble, person in a square.', {
    icon: (k, on, s) => L({ home: 'SquarePlay', explore: 'LayoutGrid', messages: 'MessageSquare', profile: 'SquareUserRound' }[k], s, on ? 2.6 : 2.1),
    glow: true, plus: [24, 3.5], badge: blueCount }],
  ['G', 'Dot under', 'Today’s icons, thinner; the active one gets a small white dot under it as well as the grey square, so it reads even at a glance.', {
    icon: (k, on, s) => line({ home: 'House', explore: 'Compass', messages: 'MessageCircle', profile: 'User' }[k], on, s, [2, 2.5]),
    dotUnder: true, plus: [24, 3.5], badge: blueCount }],
];

const btn = (o, k, on, msg) => `<div class="relative w-12 h-12 flex items-center justify-center">
  ${on ? '<div class="absolute inset-0 bg-white/10 rounded-2xl scale-110"></div>' : ''}
  <span class="relative ${on ? 'text-white' : 'text-zinc-500'} flex items-center justify-center" style="${on && o.glow ? 'filter:drop-shadow(0 0 8px rgba(255,255,255,.5))' : ''}">${o.icon(k, on, 24)}</span>
  ${on && o.dotUnder ? '<span class="absolute bottom-[3px] w-1 h-1 rounded-full bg-white"></span>' : ''}
  ${msg && !on ? o.badge() : ''}</div>`;
const create = (o) => `<div class="relative w-12 h-10"><div class="absolute inset-0 bg-blue-600 rounded-[14px] rotate-3 blur-[2px] opacity-40"></div><div class="absolute inset-0 bg-white rounded-[14px] flex items-center justify-center text-black">${L('Plus', o.plus[0], o.plus[1])}</div></div>`;
const dock = (o, active = 'home') => `<div class="flex justify-between items-center px-6 h-full">${btn(o, 'home', active === 'home')}${btn(o, 'explore', active === 'explore')}${create(o)}${btn(o, 'messages', active === 'messages', true)}${btn(o, 'profile', active === 'profile')}</div>`;
const corner = (side) => `<div class="absolute ${side}-0 -top-8 w-8 h-8 bg-black" style="-webkit-mask-image:radial-gradient(circle at ${side === 'left' ? '100%' : '0%'} 0%, transparent 32px, black 32.5px)"></div>`;

const phone = ([id, title, note, o]) => `<div class="w-[390px]">
  <div class="text-[18px] font-black text-white">${id} · ${title}</div>
  <div class="text-[12.5px] text-zinc-400 mt-1 leading-snug h-[52px]">${note}</div>
  <div class="relative mt-2 rounded-b-[34px] overflow-hidden border border-white/10 border-t-0" style="height:170px">
    <div class="absolute inset-x-0 top-0" style="bottom:56px;border-radius:0 0 32px 32px;overflow:hidden;${PHOTO}"></div>
    <div class="absolute bottom-0 inset-x-0 h-[56px] bg-black">${corner('left')}${corner('right')}${dock(o)}</div>
  </div>
  <div class="mt-3 rounded-2xl bg-black border border-white/10 px-3 py-3 flex flex-col gap-1" style="zoom:1.45">
    ${[false, true].map(on => `<div class="flex justify-between items-center">${['home', 'explore', 'messages', 'profile'].map(k => btn(o, k, on, k === 'messages')).join('')}<span class="w-[40px] text-[8px] font-bold uppercase tracking-wider text-zinc-600 text-right">${on ? 'active' : 'other'}</span></div>`).join('')}
  </div></div>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d}</style></head>
<body class="p-8"><div class="text-[26px] font-black text-white">Dock · round 3 — icons only</div>
<div class="text-[14px] text-zinc-400 mt-1 mb-6 max-w-[1700px]">The dock as it is today in every option; only the icons change. Top: Home active, over a bright post. Below, bigger: the four page icons as they look when you’re elsewhere, then when you’re on that page.</div>
<div class="grid grid-cols-4 gap-x-10 gap-y-10">${OPTIONS.map(phone).join('')}</div></body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const p = await browser.newPage({ viewport: { width: 1800, height: 900 }, deviceScaleFactor: 1.4 });
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  await p.screenshot({ path: path.join(__dirname, 'options-3.png'), fullPage: true });
  await browser.close();
})();
