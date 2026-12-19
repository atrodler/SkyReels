// Desktop layout, round 3 (owner 2026-12-18: round 1 looked too different from the app, round 2 — the phone screens
// side by side — was too "crude" a conversion). The app's own elements, drawn with its own classes and sizes (side
// menu rows and category labels, the feed pill, the actions column, the dock, the comments drawer, the profile
// header and grid), placed for a big screen: floating glass panels over the post's own glow.
// Run: node docs/history/design/desktop/round3.cjs → round3-home.png, round3-profile.png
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

const ART = [
  'radial-gradient(circle at 68% 42%,#5eead4 0 26%,transparent 27%),linear-gradient(180deg,#2f8f8a,#123d3b 70%,#071a19)',
  'radial-gradient(circle at 50% 45%,#7dd3fc 0 30%,transparent 31%),linear-gradient(180deg,#2c6e8f,#0e2c3d)',
  'radial-gradient(circle at 50% 50%,#bef264 0 30%,transparent 31%),linear-gradient(180deg,#5b7f2a,#1d2a0c)',
  'radial-gradient(circle at 40% 55%,#fda4af 0 28%,transparent 29%),linear-gradient(180deg,#8f2c4a,#2b0b16)',
  'radial-gradient(circle at 60% 40%,#fde68a 0 27%,transparent 28%),linear-gradient(180deg,#a3621c,#2e1906)',
  'radial-gradient(circle at 45% 50%,#c4b5fd 0 30%,transparent 31%),linear-gradient(180deg,#4c3a99,#150f33)',
  'radial-gradient(circle at 55% 45%,#99f6e4 0 30%,transparent 31%),linear-gradient(180deg,#1f7a70,#082925)',
  'radial-gradient(circle at 50% 55%,#fdba74 0 28%,transparent 29%),linear-gradient(180deg,#9a3f12,#2a0f04)',
];
const avatar = (s = 32, i = 1) => `<span class="inline-block rounded-full flex-shrink-0 border border-white/10" style="width:${s}px;height:${s}px;background:radial-gradient(circle at 50% 50%,#38bdf8 0 42%,#0c4a6e 44%)"></span>`;
const check = `<span class="w-[18px] h-[18px] rounded-[5px] bg-blue-600 flex items-center justify-center">${I('Check', 11, 3)}</span>`;
const handlePill = (h, cls = '') => `<span class="inline-flex items-center gap-1 h-[24px] pl-2.5 pr-[3px] rounded-full bg-black/70 border border-white/10 text-[11.5px] font-bold ${cls}">${h}${check}</span>`;

// ── The side menu, as in components/SideMenu.tsx (CategoryLabel, MenuRow), without its X: always open here.
const cat = (t) => `<div class="flex items-center px-4 pt-4 pb-2 opacity-60"><div class="w-2 h-[1px] bg-white/60 mr-3"></div><span class="text-[9px] font-black text-white/90 uppercase tracking-[0.15em] mr-3">${t}</span><div class="flex-1 h-[1px] bg-white/10"></div></div>`;
const row = (ic, t, on = false, badge = '') => `<div class="flex items-center gap-3 px-4 py-2 border-l-2 ${on ? 'border-white/70 bg-white/[.07]' : 'border-transparent'}"><div class="w-5 flex justify-center ${on ? 'text-white' : 'text-gray-400'}">${I(ic, 18)}</div><span class="text-[13px] font-medium tracking-wide ${on ? 'text-white' : 'text-gray-300'}">${t}</span>${badge ? `<span class="ml-auto text-[9px] font-bold min-w-[18px] h-[18px] flex items-center justify-center rounded-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.4)]">${badge}</span>` : ''}</div>`;
const sideMenu = (on) => `<aside class="w-[248px] flex-shrink-0 h-full rounded-[28px] bg-[#050505]/80 backdrop-blur-3xl border border-white/10 flex flex-col overflow-hidden">
  <div class="p-2"><div class="h-[50px] flex items-center gap-2.5 p-[4px] pr-3.5 rounded-full border bg-white/5 border-white/10">${avatar(40)}<div class="min-w-0 flex-1"><div class="text-[13.5px] font-bold leading-none">Alice Mock</div><div class="text-[11.5px] text-zinc-400 mt-[3px] leading-none">@alice.mock.test</div></div></div></div>
  ${cat('Personal')}${row('User', 'Profile', on === 'profile')}${row('MessageCircle', 'Messages', false, '1')}${row('LayoutGrid', 'My Feeds')}
  ${cat('Discover')}${row('Compass', 'Explore')}${row('Hash', 'Feeds')}${row('TrendingUp', 'Trends')}${row('Search', 'Search')}
  ${cat('Library')}${row('Bookmark', 'Saved')}${row('Heart', 'Likes')}${row('List', 'Lists')}${row('RotateCcwClock', 'History')}
  <div class="flex-1"></div>
  <div class="h-[52px] border-t border-white/10 flex items-center gap-3 px-5 text-[13px] text-zinc-200">${I('Settings', 17, 1.75)} Settings</div>
</aside>`;

// ── The dock (components/AppDock.tsx): the same five buttons, as a floating bar under the main area.
const dock = (on) => `<div class="h-[58px] px-3 rounded-full bg-black/80 backdrop-blur-2xl border border-white/10 flex items-center gap-3 shadow-[0_10px_40px_rgba(0,0,0,.5)]">
  ${[['House', 'home'], ['Compass', 'explore']].map(([ic, k]) => `<span class="w-[52px] h-[42px] rounded-2xl flex items-center justify-center ${on === k ? 'bg-white/10 text-white' : 'text-zinc-400'}">${I(ic, 22, on === k ? 2.4 : 2)}</span>`).join('')}
  <span class="w-[48px] h-[40px] rounded-[14px] bg-white text-black flex items-center justify-center shadow-[0_0_20px_rgba(255,255,255,.25)]">${I('Plus', 24, 2.5)}</span>
  ${[['MessageCircle', 'messages'], ['User', 'profile']].map(([ic, k]) => `<span class="w-[52px] h-[42px] rounded-2xl flex items-center justify-center ${on === k ? 'bg-white/10 text-white' : 'text-zinc-400'}">${I(ic, 22, on === k ? 2.4 : 2)}</span>`).join('')}
</div>`;
const bell = `<span class="relative w-10 h-10 rounded-full bg-black/40 border border-white/10 backdrop-blur flex items-center justify-center">${I('Bell', 19)}<span class="absolute top-[9px] right-[10px] w-2 h-2 rounded-full bg-red-500 border border-black"></span></span>`;

// ── The actions column (components/PostActions.tsx + ActionButton.tsx), here beside the post.
const glass = (ic, n) => `<div class="flex flex-col items-center gap-0.5"><span class="w-11 h-11 rounded-full bg-black/20 border border-white/20 backdrop-blur-lg flex items-center justify-center drop-shadow-[0_2px_3px_rgba(0,0,0,0.6)]">${I(ic, ic === 'Heart' ? 22 : 20)}</span>${n !== undefined ? `<span class="text-[10px] font-bold pt-0.5 drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.9)]">${n}</span>` : ''}</div>`;
const actions = `<div class="flex flex-col items-center gap-2">
  <span class="w-[34px] h-[22px] mb-1 rounded-full bg-black/20 border border-white/20 backdrop-blur-lg flex items-center justify-center">${I('Ellipsis', 18)}</span>
  ${glass('Heart', 345)}${glass('MessageCircle', 28)}${glass('Repeat', 12)}${glass('Share2')}</div>`;
const navArrows = `<div class="flex flex-col gap-2">${['ChevronUp', 'ChevronDown'].map((ic) => `<span class="w-10 h-10 rounded-full bg-black/30 border border-white/15 backdrop-blur flex items-center justify-center text-zinc-300">${I(ic, 20)}</span>`).join('')}</div>`;

// ── The comments drawer (components/CommentDrawer.tsx), as a panel that sits beside the post instead of over it.
const comment = (h, t, ago, n, author) => `<div class="flex gap-3 px-4 py-2.5">${avatar(30)}<div class="min-w-0 flex-1"><div class="flex items-center gap-2">${handlePill(h)}${author ? '<span class="px-1.5 h-[16px] rounded bg-blue-500/15 text-blue-300 text-[8.5px] font-black tracking-wider flex items-center">AUTHOR</span>' : ''}<span class="text-[11px] text-zinc-500">${ago}</span><span class="ml-auto flex items-center gap-3 text-zinc-500 text-[11px] font-bold">${n} ${I('Heart', 14)}${I('MessageCircle', 14)}${I('Ellipsis', 14)}</span></div><div class="text-[13.5px] text-zinc-200 mt-1.5 leading-snug">${t}</div></div></div>`;
const commentsPanel = `<section class="w-[400px] flex-shrink-0 h-full rounded-[28px] bg-[#141414]/90 backdrop-blur-3xl border border-white/10 flex flex-col overflow-hidden">
  <div class="h-[58px] flex items-center gap-3 px-5 border-b border-white/[.06]"><span class="text-[11px] font-black tracking-[0.2em] text-zinc-300">COMMENTS</span><span class="px-1.5 h-[18px] rounded bg-white/5 border border-white/10 text-[10px] text-zinc-500 font-bold flex items-center">28</span><span class="ml-auto w-8 h-8 rounded-full bg-white/[.06] flex items-center justify-center text-zinc-300">${I('X', 16)}</span></div>
  <div class="flex-1 min-h-0 overflow-hidden py-1">
    ${comment('bob.mock.test', 'Second roll from the same morning, the fog lifted right after this one.', '10m', 345, true)}
    ${comment('marina.bsky.social', 'Where is this? The light is unreal', '2h', 24)}
    ${comment('tomas.bsky.social', 'Saving this for my next trip', '1h', 8)}
    ${comment('photowalks.eurosky.social', 'Shot on film or digital?', '58m', 5)}
    ${comment('lucia.bsky.social', 'This is the kind of post I joined Bluesky for', '40m', 12)}
    ${comment('ivan.bsky.social', 'The colours on the left side 👌', '22m', 3)}
  </div>
  <div class="px-4 py-3 border-t border-white/[.06] flex items-center gap-3"><span class="text-blue-400">${I('ImagePlay', 20)}</span><span class="px-1 h-[18px] rounded-[5px] border-2 border-emerald-400 text-emerald-400 text-[9px] font-black flex items-center">GIF</span><span class="text-yellow-400">${I('FaceSlightlySmiling', 20)}</span><span class="flex-1 h-11 rounded-full bg-white/[.04] border border-white/10 px-4 flex items-center text-[14px] text-zinc-600">Join the discussion...</span><span class="w-10 h-10 rounded-full bg-white/[.04] border border-white/10 flex items-center justify-center text-zinc-600">${I('SendHorizontal', 18)}</span></div>
</section>`;

const head = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com/3.4.16"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;900&display=swap" rel="stylesheet"><style>body{font-family:Inter,sans-serif}</style></head>`;
const screen = (glow, body) => `${head}<body class="m-0 bg-black text-white"><div class="relative w-[1440px] h-[900px] overflow-hidden bg-black">
  <div class="absolute -inset-24 blur-[90px] opacity-50 saturate-150" style="background:${glow}"></div><div class="absolute inset-0 bg-black/40"></div>
  <div class="relative h-full flex gap-3 p-3">${body}</div></div></body></html>`;

// ── Home: menu | post (header pill on top, actions beside it, dock under it) | comments.
const home = screen(ART[0], `${sideMenu('home')}
<main class="flex-1 min-w-0 h-full flex flex-col items-center relative">
  <div class="absolute top-1 right-1">${bell}</div>
  <div class="h-[52px] flex items-center"><div class="h-10 p-1 rounded-full bg-black/40 border border-white/10 backdrop-blur-xl flex items-center gap-1 text-[13.5px] font-semibold"><span class="px-4 text-zinc-300">Following</span><span class="h-8 px-4 rounded-full bg-white text-black flex items-center gap-1.5">Mock Photos ${I('ChevronDown', 14, 2.5)}</span><span class="w-10 flex justify-center text-zinc-300">${I('Zap', 17)}</span></div></div>
  <div class="flex-1 min-h-0 flex items-end gap-4 pb-3 pt-1">
    <div class="relative h-full aspect-[9/16] rounded-[28px] overflow-hidden border border-white/10 shadow-[0_20px_60px_rgba(0,0,0,.6)]" style="background:${ART[0]}">
      <div class="absolute bottom-0 inset-x-0 h-1/3 bg-gradient-to-t from-black/80 via-black/30 to-transparent"></div>
      <div class="absolute left-4 right-4 bottom-4">
        <div class="flex items-center gap-2">${avatar(36)}${handlePill('bob.mock.test')}<span class="text-[12px] text-zinc-300">30m</span></div>
        <div class="text-[13.5px] mt-2.5 leading-snug">A portrait photo with a caption that is long enough to wrap onto a second line.</div>
        <div class="mt-2.5 inline-flex items-center gap-1.5 px-2.5 h-[24px] rounded-full bg-black/40 border border-white/10 text-[11px] font-bold">${I('Users', 12)} 2,468 followers</div>
      </div>
    </div>
    <div class="h-full flex flex-col justify-between py-2">${navArrows}${actions}</div>
  </div>
  ${dock('home')}
</main>
${commentsPanel}`);

// ── Profile: menu | the profile (glow header, name, glass stats, Edit profile, grid of 5, the tabs pill) wide.
const tile = (i) => `<div class="relative aspect-[3/4] rounded-[14px] overflow-hidden border border-white/10" style="background:${ART[i % ART.length]}"><span class="absolute bottom-2 left-2 flex items-center gap-1 text-[11px] font-bold drop-shadow">${I('Heart', 12)} 345</span>${i % 3 === 1 ? `<span class="absolute top-2 right-2 px-1.5 h-5 rounded-full bg-black/50 text-[10px] font-bold flex items-center gap-1">${I('Copy', 11)} 3</span>` : ''}</div>`;
const profile = screen(ART[1], `${sideMenu('profile')}
<main class="flex-1 min-w-0 h-full rounded-[28px] border border-white/10 bg-black/50 backdrop-blur-xl overflow-hidden relative flex flex-col">
  <div class="absolute top-3 right-3 flex gap-2"><span class="w-10 h-10 rounded-full bg-black/40 border border-white/10 flex items-center justify-center">${I('Ellipsis', 19)}</span>${bell}</div>
  <div class="px-8 pt-8 pb-5 flex items-end gap-6">
    <span class="rounded-full border-2 border-white/20 flex-shrink-0" style="width:112px;height:112px;background:radial-gradient(circle,#38bdf8 0 42%,#0c4a6e 44%)"></span>
    <div class="flex-1 min-w-0">
      <div class="flex items-center gap-3"><span class="text-[30px] font-black tracking-tight">Alice Mock</span>${handlePill('alice.mock.test')}</div>
      <div class="text-[13.5px] text-zinc-300 mt-1.5">Bio of Alice Mock. Landscapes and short videos.</div>
      <div class="flex items-center gap-3 mt-4">
        <div class="h-[52px] px-2 rounded-2xl bg-black/40 border border-white/10 backdrop-blur flex items-center">${[['78', 'POSTS'], ['1,234', 'FOLLOWERS'], ['56', 'FOLLOWING']].map(([n, l], i) => `<div class="px-5 text-center ${i ? 'border-l border-white/10' : ''}"><div class="text-[15px] font-black leading-none">${n}</div><div class="text-[8.5px] font-bold tracking-[0.15em] text-zinc-400 mt-1">${l}</div></div>`).join('')}</div>
        <span class="h-10 px-8 rounded-full bg-white/10 border border-white/10 flex items-center text-[13px] font-bold">Edit profile</span>
        <span class="w-10 h-10 rounded-full bg-white/10 border border-white/10 flex items-center justify-center">${I('Share2', 17)}</span>
      </div>
    </div>
  </div>
  <div class="flex-1 min-h-0 px-6 grid grid-cols-5 gap-2.5 content-start overflow-hidden">${[0, 1, 2, 3, 4, 5, 6, 7, 0, 1].map(tile).join('')}</div>
  <div class="absolute bottom-0 inset-x-0 h-44 bg-gradient-to-t from-black/90 via-black/60 to-transparent pointer-events-none"></div>
  <div class="absolute bottom-[86px] left-1/2 -translate-x-1/2 h-10 p-1 rounded-full bg-black/60 border border-white/10 backdrop-blur-xl flex items-center gap-1 text-zinc-300">
    <span class="h-8 px-3.5 rounded-full bg-white text-black flex items-center gap-1.5 text-[12.5px] font-bold">${I('LayoutGrid', 14)} Posts</span>${['Repeat', 'MessageCircle', 'Image', 'Film', 'Hash', 'List', 'Package'].map((ic) => `<span class="w-8 h-8 flex items-center justify-center">${I(ic, 15)}</span>`).join('')}</div>
  <div class="absolute bottom-3 left-1/2 -translate-x-1/2">${dock('profile')}</div>
</main>`);

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  for (const [name, html] of [['home', home], ['profile', profile]]) {
    await p.setContent(html, { waitUntil: 'networkidle' });
    await p.waitForTimeout(600);
    await p.screenshot({ path: path.join(__dirname, `round3-${name}.png`) });
  }
  await b.close();
})();
