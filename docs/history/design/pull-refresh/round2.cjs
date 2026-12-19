// Pull to refresh, round 2 (owner 2026-12-10): room in Messages/Profile, a shadow under the gap, an icon-only
// pill that comes out from under the content. Run: node docs/history/design/pull-refresh/round2.cjs → options-2.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '', style = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls })).replace('<svg', `<svg style="${style}"`);

const DOTS = 'background-color:#18181b;background-image:radial-gradient(circle at center, rgba(0,0,0,0.8) 1.5px, transparent 2px);background-size:12px 12px;';
const W = 300, H = 600;
const btn = (n, x) => `<span class="absolute top-[8px] w-9 h-9 rounded-full bg-black/60 border border-white/20 flex items-center justify-center z-30" style="left:${x}px">${I(n, 16)}</span>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[54px] z-40 bg-black border-t border-white/5 flex items-center justify-around px-3 text-zinc-400">${I('House', 18)}${I('Compass', 18)}<span class="w-10 h-8 rounded-xl bg-white text-black flex items-center justify-center">${I('Plus', 18, 2.5)}</span>${I('MessageCircle', 18)}${I('User', 18)}</div>`;

// Profile content (the part that moves).
const profile = `<div class="px-3 pt-3"><div class="flex items-center gap-3"><div class="flex-1"><span class="inline-flex h-5 items-center rounded-full bg-[#1a1a1a] border border-white/10 overflow-hidden text-[10px] font-bold"><span class="px-2">alice.mock.test</span><span class="h-full px-1.5 bg-blue-600 flex items-center">${I('Check', 10, 4)}</span></span>
<div class="mt-2 grid grid-cols-3 rounded-xl border border-white/10 bg-white/[0.03] text-center py-1.5"><div><b class="text-[12px]">78</b><div class="text-[7px] text-zinc-500">POSTS</div></div><div><b class="text-[12px]">1,234</b><div class="text-[7px] text-zinc-500">FOLLOWERS</div></div><div><b class="text-[12px]">56</b><div class="text-[7px] text-zinc-500">FOLLOWING</div></div></div></div>
<span class="w-[70px] h-[70px] rounded-full border-2 border-white/20" style="background:radial-gradient(circle at 35% 30%,#bae6fd,#0284c7)"></span></div>
<div class="mt-2 h-7 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-bold flex items-center justify-center">Edit profile</div>
<div class="mt-2 text-[10px] text-zinc-300">Bio of Alice Mock. Landscapes and short videos.</div></div>
<div class="grid grid-cols-3 gap-px mt-3">${['#0d9488', '#0369a1', '#65a30d', '#0e7490', '#7c3aed', '#b45309'].map((c) => `<span class="aspect-[3/4]" style="background:linear-gradient(160deg,${c},#000)"></span>`).join('')}</div>`;
const messages = `<div class="px-3 pt-3 space-y-2">${[['Lucía Photo', 'See you tomorrow!', '#f59e0b'], ['Mateo', 'Haha yes 😂', '#ef4444'], ['Sky Watch', 'Sent a photo', '#0284c7'], ['Sofía Ruiz', 'Thanks for the tip', '#16a34a'], ['Analog Club', 'New roll is in', '#7c3aed']].map(([n, t, c]) => `<div class="flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.04] border border-white/5"><span class="w-9 h-9 rounded-full" style="background:${c}"></span><div><div class="text-[11px] font-bold">${n}</div><div class="text-[10px] text-zinc-500">${t}</div></div></div>`).join('')}</div>`;

// The pill: icon only, one per state.
const PILL = {
  A: { pull: ['ArrowDown', ''], release: ['ArrowUp', ''], busy: ['LoaderCircle', 'animate-spin text-blue-400'] },
  B: { pull: ['ArrowDown', ''], release: ['RefreshCw', 'text-blue-400'], busy: ['LoaderCircle', 'text-blue-400'] },
  C: { pull: ['ring', ''], release: ['RefreshCw', 'text-white'], busy: ['LoaderCircle', 'text-blue-400'] },
};
const ring = (p) => `<svg width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="8.5" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="2.5"/><circle cx="11" cy="11" r="8.5" fill="none" stroke="#60a5fa" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="${53.4 * p} 60" transform="rotate(-90 11 11)"/></svg>`;
const pill = (kind, state, p = 0.6) => {
  const [n, cls] = PILL[kind][state];
  const icon = n === 'ring' ? ring(p) : I(n, 16, 2.5, cls);
  const on = state !== 'pull';
  return `<span class="w-[38px] h-[38px] rounded-full ${on && kind !== 'A' ? 'bg-white/10 border-blue-400/40' : 'bg-black/70 border-white/10'} border backdrop-blur-md flex items-center justify-center shadow-lg">${icon}</span>`;
};

// One phone mid-pull. header: 'cut' (today: a solid band hides the dots), 'clear' (the band lets the dots show).
// shadow: 0 none, 1 soft, 2 soft + a light rim. pillY: where the pill's centre is, measured from the gap's top.
const phone = ({ page = 'profile', pull = 90, header = 'clear', shadow = 1, kind = 'B', state = 'release', p = 1, pillUnder = true, label = '', sub = '', w = W }) => {
  const band = 52;
  const gapTop = header === 'cut' ? band : 0;
  const contentTop = band + pull;
  const sh = shadow === 0 ? '' : shadow === 1 ? 'box-shadow:0 -10px 24px -4px rgba(0,0,0,.85);' : 'box-shadow:0 -10px 24px -4px rgba(0,0,0,.85), inset 0 1px 0 rgba(255,255,255,.12);';
  const hsh = shadow === 0 ? '' : 'box-shadow:0 10px 22px -6px rgba(0,0,0,.8);';
  // The pill: in the middle of what shows of the gap, drawn UNDER the content (z-10 < content z-20).
  const visTop = header === 'cut' ? band : 52;
  const pillC = Math.max(visTop + (contentTop - visTop) / 2, contentTop - 10);
  const pillHtml = `<div class="absolute inset-x-0 flex justify-center ${pillUnder ? 'z-10' : 'z-30'}" style="top:${pillC - 19}px">${pill(kind, state, p)}</div>`;
  const content = page === 'profile' ? profile : messages;
  const top = page === 'profile' ? `${btn('Menu', 10)}${btn('Ellipsis', w - 92)}${btn('Bell', w - 46)}` : `${btn('Menu', 10)}<span class="absolute top-[8px] left-[52px] h-9 px-1 rounded-full bg-black/60 border border-white/20 flex items-center gap-1 z-30">${['Inbox', 'MailOpen', 'UserPlus'].map((n, i) => `<span class="w-8 h-7 rounded-full flex items-center justify-center ${i ? 'text-zinc-400' : 'bg-white text-black'}">${I(n, 14)}</span>`).join('')}</span>${btn('Bell', w - 46)}`;
  return `<div style="width:${w}px"><div class="text-[10.5px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[10.5px] text-zinc-500 mb-2 leading-tight h-[28px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${w}px;height:${H}px">
    <div class="absolute inset-x-0 top-0" style="${DOTS}height:${contentTop + 30}px"></div>
    ${header === 'cut' ? `<div class="absolute inset-x-0 top-0 bg-black z-20" style="height:${band}px"></div>` : `<div class="absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/70 to-transparent" style="height:${band}px;"></div>`}
    ${header === 'cut' ? `<div class="absolute inset-x-0 z-20" style="top:${band}px;height:0;${hsh}"></div>` : ''}
    ${pillHtml}
    <div class="absolute inset-x-0 bottom-0 z-20 bg-black rounded-t-[22px] overflow-hidden" style="top:${contentTop}px;${sh}">${content}</div>
    ${top}${dock}
  </div></div>`;
};

const note = (t) => `<div class="text-[12.5px] text-zinc-400 leading-relaxed max-w-[1250px]">${t}</div>`;
const h2 = (t) => `<div class="mt-12 text-[20px] font-black mb-1">${t}</div>`;
const row = (xs) => `<div class="flex gap-6 mt-4 items-start">${xs.join('')}</div>`;
// The pill states up close, on dots.
const states = (kind, title, lines) => `<div class="flex items-center gap-6"><div class="w-[60px] text-[18px] font-black">${kind}</div>${['pull', 'release', 'busy'].map((s, i) => `<div class="flex flex-col items-center gap-2"><div class="w-[120px] h-[80px] rounded-2xl flex items-center justify-center" style="${DOTS}">${pill(kind, s, 0.6)}</div><div class="text-[10.5px] text-zinc-400">${['Pulling', 'Let go to refresh', 'Refreshing'][i]}</div></div>`).join('')}<div class="ml-4 text-[12px] text-zinc-400 leading-relaxed max-w-[460px]"><b class="text-zinc-100">${title}</b><br>${lines}</div></div>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1400px]"><div class="text-[26px] font-black">Pull to refresh · round 2</div>
${note('Four things: (1) Messages and Profile get the same room as Home and Explore: today a solid black band at the top hides the first 52 px of the dotted gap, so it looks cut short. (2) A soft shadow along the edge of the content, so it reads as a layer lifted off the dotted background. (3) The pill is just an icon, one per state, and it sits <b>under</b> the content: it comes out from below the content’s edge as you pull. (4) Smoother: today every pixel of the pull redraws the whole screen; the pull will move the content directly, without redrawing (not visible in a picture).')}
${h2('1 · Room in Profile and Messages')}
${note('Left: today (the black band cuts the gap). Right: the band lets the dots run up to the top, behind the buttons, like Home — the same pull shows 52 px more.')}
${row([phone({ page: 'profile', header: 'cut', shadow: 0, kind: 'A', state: 'release', pillUnder: false, label: 'Profile · today', sub: 'Pulled 90 px: only the part under the band shows' }), phone({ page: 'profile', header: 'clear', label: 'Profile · new', sub: 'The same 90 px pull: the dots start at the top' }), phone({ page: 'messages', header: 'cut', shadow: 0, kind: 'A', state: 'release', pillUnder: false, label: 'Messages · today' }), phone({ page: 'messages', header: 'clear', label: 'Messages · new' })])}
${h2('2 · The shadow')}
${note('The content’s top edge casts a shadow up onto the dots (like a card lifted off the page). 1: shadow only. 2: shadow + a thin light line on the edge, a bit more “glass”.')}
${row([phone({ page: 'profile', shadow: 0, label: 'No shadow (today)' }), phone({ page: 'profile', shadow: 1, label: 'Shadow 1 · soft' }), phone({ page: 'profile', shadow: 2, label: 'Shadow 2 · soft + light edge' })])}
${h2('3 · The pill: an icon per state, under the content')}
${note('Three ideas for the icons. In all of them the pill is drawn below the content layer: at the start of the pull it is still hidden under the content’s edge and comes out as the gap opens.')}
<div class="space-y-5 mt-4">
${states('A', 'Arrow that turns', '↓ while pulling, it turns to ↑ when letting go would refresh, then a spinning circle. The most common on phones.')}
${states('B', 'Arrow → refresh sign', '↓ while pulling, the refresh sign in blue (and a blue edge) when letting go would refresh, then a blue spinner.')}
${states('C', 'Filling ring', 'A ring that fills in blue as you pull (how far to go), the refresh sign once it’s full, then a spinner. Shows the progress best.')}
</div>
<div class="mt-8 text-[14px] font-black">Coming out from under the content (B)</div>
${row([phone({ page: 'messages', pull: 24, state: 'pull', label: 'Start of the pull', sub: 'Still mostly hidden under the edge' }), phone({ page: 'messages', pull: 60, state: 'pull', label: 'Pulling', sub: 'Out, ↓' }), phone({ page: 'messages', pull: 100, state: 'release', label: 'Let go to refresh', sub: 'Blue refresh sign' }), phone({ page: 'messages', pull: 70, state: 'busy', label: 'Refreshing', sub: 'Spinner, the gap stays open' })])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1460, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-2.png'), fullPage: true });
  await browser.close();
})();
