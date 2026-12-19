// Profile glow, round 9 (owner 2026-12-13): the glow mixes several colours, but they all fade out on one
// straight line. Wanted: an "aura" — each colour ends at a slightly different place, so there is no line.
// Run: node docs/history/design/profile/round9.cjs → options-9-aura.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const { chromium } = require('playwright');

const W = 300, H = 600, GLOW = 330; // the grid starts at GLOW + 8
// A sample photo's colours (already darkened like the app does).
const C = ['hsl(330 72% 40%)', 'hsl(200 78% 38%)', 'hsl(28 85% 42%)', 'hsl(265 62% 38%)', 'hsl(168 70% 36%)'];
const TILES = ['#0f766e', '#1e3a8a', '#7c2d12', '#581c87', '#164e63', '#831843', '#334155', '#14532d', '#78350f'];

const eased = 'linear-gradient(to bottom, black 20%, rgba(0,0,0,.84) 40%, rgba(0,0,0,.5) 60%, rgba(0,0,0,.16) 80%, transparent 100%)';
const now = `<div class="absolute inset-x-0 top-0" style="height:${GLOW}px;opacity:.8;-webkit-mask-image:${eased}"><div class="absolute -inset-[10%]" style="filter:blur(24px) saturate(1.25);background:
  radial-gradient(55% 60% at 50% 35%, ${C[4]}, transparent 75%), radial-gradient(70% 80% at 10% 15%, ${C[0]}, transparent 70%),
  radial-gradient(70% 80% at 90% 10%, ${C[1]}, transparent 70%), radial-gradient(80% 80% at 25% 85%, ${C[2]}, transparent 70%),
  radial-gradient(80% 80% at 85% 80%, ${C[3]}, transparent 70%)"></div></div>`;

// Each colour is its own layer: a soft blob that fades out at its own depth, its lower edge curved (an ellipse,
// not a line). `reach` = where it has faded out, as a share of the glow's height.
const blob = (color, x, y, w, h, reach, sideways = 0) => `<div class="absolute inset-0" style="-webkit-mask-image:radial-gradient(${w * 1.4}% ${reach * 100}% at ${x + sideways}% 0%, black 35%, transparent 100%)">
  <div class="absolute -inset-[12%]" style="filter:blur(26px) saturate(1.25);background:radial-gradient(${w}% ${h}% at ${x}% ${y}%, ${color}, transparent 72%)"></div></div>`;
// A last guard so the glow is always black 8 px before the grid.
const guard = 'linear-gradient(to bottom, black 92%, transparent 100%)';
const aura = (blobs) => `<div class="absolute inset-x-0 top-0" style="height:${GLOW}px;opacity:.85;-webkit-mask-image:${guard}">${blobs.join('')}</div>`;
const A = aura([
  blob(C[0], 12, 14, 75, 85, 0.48), blob(C[1], 88, 12, 75, 85, 0.98), blob(C[4], 50, 40, 55, 70, 0.72),
  blob(C[2], 20, 78, 70, 75, 1.0), blob(C[3], 78, 72, 70, 70, 0.6),
]);
// B: longer tails that lean a little, like light leaking down — more movement in the edge.
const B = aura([
  blob(C[0], 10, 12, 60, 120, 0.55, -10), blob(C[1], 90, 10, 60, 120, 1.0, 8), blob(C[4], 48, 36, 45, 120, 0.8, -6),
  blob(C[2], 24, 70, 50, 130, 1.0, 12), blob(C[3], 78, 66, 45, 130, 0.66, -12),
]);

const header = `<div class="absolute left-0 right-0 top-[70px] flex flex-col items-center z-10">
  <div class="w-[84px] h-[84px] rounded-full border-2 border-white/20" style="background:radial-gradient(circle at 35% 30%,#f9a8d4,#db2777 45%,#0e7490 80%)"></div>
  <div class="mt-3 text-[18px] font-black">Bob Rivera</div>
  <div class="mt-1 text-[11px] text-zinc-300">Street photography in Buenos Aires</div>
  <div class="mt-4 flex w-[250px] h-11 rounded-xl bg-zinc-900/70 backdrop-blur-md border border-white/15">${['412 POSTS', '8,902 FOLLOWERS', '311 FOLLOWING'].map((t, i) => `<div class="flex-1 flex flex-col items-center justify-center ${i ? 'border-l border-white/10' : ''}"><b class="text-[13px] leading-none">${t.split(' ')[0]}</b><span class="text-[7px] text-zinc-500 font-bold tracking-wider mt-1">${t.split(' ')[1]}</span></div>`).join('')}</div></div>`;
const grid = `<div class="absolute left-0 right-0 grid grid-cols-3 gap-[2px]" style="top:${GLOW + 8}px">${TILES.map((t) => `<div class="aspect-[3/4]" style="background:linear-gradient(160deg,${t},#000)"></div>`).join('')}</div>`;
const phone = (glow, label, sub) => `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300">${label}</div><div class="text-[11px] text-zinc-500 mb-2 h-[30px] leading-tight">${sub}</div>
  <div class="relative rounded-[28px] overflow-hidden bg-black border border-white/10" style="width:${W}px;height:${H}px">${glow}${header}${grid}</div></div>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1080px]"><div class="text-[24px] font-black">Profile glow · round 9 · an aura instead of a straight fade</div>
<div class="text-[13px] text-zinc-400 mt-1 mb-6 max-w-[900px]">Today every colour fades out on the same horizontal line. In A and B each colour is its own soft layer that fades out at its own depth, with a curved edge, so the end of the glow is uneven, like an aura. It is still black 8 px before the grid. Same colours in all three.</div>
<div class="flex gap-8">${phone(now, 'Today', 'All colours fade out on one line')}${phone(A, 'A · Aura', 'Each colour ends at its own depth, curved edges')}${phone(B, 'B · Aura, long tails', 'Longer, slightly leaning tails: more movement')}</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1080, height: 800 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(900);
  await pg.screenshot({ path: path.join(__dirname, 'options-9-aura.png'), fullPage: true });
  await browser.close();
})();
