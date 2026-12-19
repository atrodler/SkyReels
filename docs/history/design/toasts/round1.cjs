// Text notices (owner 2026-12-13): "Saved to your library" and the like bounce in the middle like the like
// heart. Wanted: small, top right just under the app's top bar, like a desktop notification; a quick fade in,
// a slower fade out, no sideways movement; still white pills with black text, the white more glassy.
// (The like heart and "Show more / less like this" keep their own animations.)
// Run: node docs/history/design/toasts/round1.cjs → options-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 14, sw = 2.5, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const W = 300, H = 600;
const glassBtn = (icon) => `<div class="w-10 h-10 rounded-full bg-black/40 backdrop-blur-xl border border-white/15 flex items-center justify-center text-white">${I(icon, 18, 2)}</div>`;
const feed = `<div class="absolute inset-0" style="background:radial-gradient(60% 45% at 70% 40%,#5eead4,transparent 70%),linear-gradient(170deg,#134e4a,#0f766e 45%,#042f2e)"></div>
  <div class="absolute inset-x-0 top-0 h-[54px] flex items-center justify-between px-3 z-10">${glassBtn('Menu')}
  <div class="h-9 px-1 rounded-full bg-black/40 backdrop-blur-xl border border-white/10 flex items-center gap-1 text-[12px] font-bold"><span class="px-2.5 text-white/70">Following</span><span class="px-3 h-7 rounded-full bg-white text-black flex items-center">Mock Photos</span></div>${glassBtn('Bell')}</div>
  <div class="absolute left-3 bottom-[80px] right-16 text-[12px] text-white"><b>bob.rivera.dev</b><div class="mt-1 text-white/90">Night trams in Almagro, shot on film.</div></div>
  <div class="absolute bottom-0 inset-x-0 h-[58px] bg-black border-t border-white/5"></div>`;
// The notice: a glass white pill, black text.
const toast = (text, icon, opacity = 1, extra = '') => `<div class="h-8 pl-${icon ? '2.5' : '3.5'} pr-3.5 rounded-full bg-white/70 backdrop-blur-xl backdrop-saturate-150 border border-white/60 shadow-[0_6px_24px_rgba(0,0,0,0.35)] text-black text-[12px] font-bold flex items-center gap-1.5 whitespace-nowrap ${extra}" style="opacity:${opacity}">${icon ? I(icon, 13, 2.75) : ''}${text}</div>`;
const stack = (items) => `<div class="absolute right-3 top-[62px] z-20 flex flex-col items-end gap-1.5">${items.join('')}</div>`;
const phone = (over, label, sub) => `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300">${label}</div><div class="text-[11px] text-zinc-500 mb-2 h-[30px] leading-tight">${sub}</div>
  <div class="relative rounded-[28px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${feed}${over}</div></div>`;

const timeline = `<div class="mt-8 w-[960px]"><div class="text-[15px] font-black">How it moves (all options)</div>
  <div class="text-[12px] text-zinc-400 mt-1 mb-4">No bounce, no sliding: it only fades. Quick in, a little slower out.</div>
  <div class="flex items-end gap-0 h-[90px] relative">
    ${[['0 s', 0.0], ['0.15 s', 1], ['1 s', 1], ['2 s', 1], ['2.3 s', 0.5], ['2.6 s', 0]].map(([t, o]) => `<div class="flex-1 flex flex-col items-center gap-2">${toast('Saved', 'BookmarkCheck', o)}<span class="text-[11px] text-zinc-500">${t}</span></div>`).join('')}
  </div>
  <div class="flex text-[11px] text-zinc-400 mt-3"><div class="w-[16%]">fade in 0.15 s</div><div class="w-[50%] text-center">stays about 2 s</div><div class="w-[34%] text-right">fade out 0.6 s</div></div></div>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1080px]"><div class="text-[24px] font-black">Text notices · round 1 · like a desktop notification</div>
<div class="text-[13px] text-zinc-400 mt-1 mb-6 max-w-[900px]">Small glass pills at the top right, just under the top buttons so they never cover them. Used for every text notice (Saved, Copied, Muted, Reported…); the like heart and "Show more / less like this" keep their own animations.</div>
<div class="flex gap-8">
${phone(stack([toast('Saved to your library', null)]), 'N1 · Text only', 'The simplest pill')}
${phone(stack([toast('Saved to your library', 'BookmarkCheck')]), 'N2 · With a small icon (recommended)', 'The icon says what happened at a glance')}
${phone(stack([toast('Link copied', 'Link'), toast('Saved to your library', 'BookmarkCheck', 0.55)]), 'N2 · Two at once', 'The newest on top; each fades out on its own')}
</div>${timeline}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1080, height: 800 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(900);
  await pg.screenshot({ path: path.join(__dirname, 'options-1.png'), fullPage: true });
  await browser.close();
})();
