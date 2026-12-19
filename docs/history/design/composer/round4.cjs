// Post composer, round 4 (owner 2026-12-13): the header's three buttons share the "Post" button's shape
// (a 32 px pill, 14 px bold); only colour / texture changes. "Cancel" becomes a red button.
// Run: node docs/history/design/composer/round4.cjs → options-4.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const W = 330, H = 360;
const behind = `<div class="absolute inset-0" style="background:linear-gradient(180deg,#134e4a,#0f766e 40%,#042f2e)"></div><div class="absolute w-[260px] h-[260px] rounded-full right-[-60px] top-[40px]" style="background:#5eead4;opacity:.7"></div><div class="absolute inset-0 backdrop-blur-[2px] bg-black/30"></div>`;
const PILL = 'h-8 px-4 rounded-full text-[14px] font-bold flex items-center gap-1.5 whitespace-nowrap';
const POST = (icon) => `<span class="${PILL} bg-white text-black shadow-[0_0_15px_rgba(255,255,255,0.3)]">${icon ? I('Send', 14, 2.5) : ''}Post</span>`;
const header = (cancel, drafts, icon = false) => `<div class="relative flex items-center justify-between px-4 py-4 border-b border-white/10">
  <span class="absolute top-0 left-1/2 -translate-x-1/2 pt-1.5"><span class="block w-9 h-1 rounded-full bg-white/25"></span></span>
  ${cancel}<div class="flex items-center gap-2">${drafts}${POST(icon)}</div></div>`;
const me = `<span class="rounded-full flex-shrink-0 border-2 border-white/10" style="width:36px;height:36px;background:radial-gradient(circle at 35% 30%,#bae6fd,#0284c7)"></span>`;
const body = `<div class="flex gap-2.5 px-5 pt-4"><div class="flex flex-col items-center">${me}</div><div class="text-[15px] leading-[21px] text-white pt-1.5">Morning fog over the harbour, shot on the way to work <span class="text-blue-400">#photography</span><span class="inline-block w-[1.5px] h-[16px] bg-blue-400 align-middle"></span></div></div>`;
const sheet = (h) => `<div class="absolute inset-x-0 bottom-0 top-[40px] rounded-t-[30px] border-t border-white/15 bg-[#0c1514]/85 backdrop-blur-3xl overflow-hidden flex flex-col" style="box-shadow:0 -10px 40px rgba(0,0,0,.5)">${h}${body}</div>`;
const phone = (inner, label, sub) => `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[11px] text-zinc-500 mb-2 leading-tight h-[44px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;

const now = header(`<span class="text-white/70 text-[15px] font-medium">Cancel</span>`, `<span class="h-[30px] px-3 rounded-full bg-white/10 border border-white/10 text-white text-[13px] font-bold flex items-center gap-1.5">${I('FileText', 14)}Drafts</span>`);
const a = header(`<span class="${PILL} bg-red-500 text-white shadow-[0_0_15px_rgba(239,68,68,0.35)]">Cancel</span>`, `<span class="${PILL} bg-white/10 border border-white/15 text-white">${I('FileText', 14)}Drafts</span>`);
const b = header(`<span class="${PILL} bg-red-500/15 border border-red-400/40 text-red-300">Cancel</span>`, `<span class="${PILL} bg-white/10 border border-white/15 text-white">${I('FileText', 14)}Drafts</span>`);
const c = header(`<span class="${PILL} border border-red-500/70 text-red-400">Cancel</span>`, `<span class="${PILL} border border-white/30 text-white">${I('FileText', 14)}Drafts</span>`);
const d = header(`<span class="${PILL} bg-red-500/15 border border-red-400/40 text-red-300">${I('X', 14, 2.5)}Cancel</span>`, `<span class="${PILL} bg-white/10 border border-white/15 text-white">${I('FileText', 14)}Drafts</span>`, true);

const note = (t) => `<div class="text-[13px] text-zinc-400 max-w-[1000px] mt-1 mb-6 leading-snug">${t}</div>`;
const row = (xs) => `<div class="flex gap-6 mb-8">${xs.join('')}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1460px]"><div class="text-[26px] font-black">New post · round 4 · header buttons</div>
${note('The three buttons take the “Post” button’s shape: the same height (32 px), fully rounded ends, the same bold 14 px text. Only their colour changes. “Cancel” becomes a red button.')}
${row([phone(sheet(now), 'Today', 'Cancel is plain text, Drafts a smaller pill, Post the big white pill'), phone(sheet(a), 'A · Solid red', 'Cancel solid red with a soft glow, like Post’s white glow; Drafts glass')])}
${row([phone(sheet(b), 'B · Tinted red', 'Cancel a see-through red with a red edge (like the Labels chip); Drafts glass'), phone(sheet(c), 'C · Outline', 'Cancel and Drafts only an outline, transparent inside; Post stays solid white'), phone(sheet(d), 'D · Tinted + icons', 'Like B, each button with its icon: ✕ Cancel, Drafts, ➤ Post')])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-4.png'), fullPage: true });
  await browser.close();
})();
