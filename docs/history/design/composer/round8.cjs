// Post composer, round 8 (owner 2026-12-15): (1) the tools' picture button should also say "video";
// (2) "Save this post as a draft?" as a small dialog like Repost's, centred inside the composer, see-through, with a red warning.
// Run: node docs/history/design/composer/round8.cjs → draft-dialog.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '', extra = {}) => {
  if (!icons[n]) throw new Error('icon ' + n);
  return S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls, ...extra }));
};

const W = 300, H = 720;
const behind = `<div class="absolute inset-0" style="background:linear-gradient(180deg,#134e4a,#0f766e 40%,#042f2e)"></div><div class="absolute w-[260px] h-[260px] rounded-full right-[-60px] top-[60px]" style="background:#5eead4;opacity:.6"></div><div class="absolute inset-0 bg-black/25"></div>`;
const PILL = 'h-8 px-4 rounded-full text-[14px] font-bold flex items-center gap-1.5 whitespace-nowrap';
const header = `<div class="relative flex items-center justify-between px-4 py-4 border-b border-white/10"><span class="absolute top-0 left-1/2 -translate-x-1/2 pt-1.5"><span class="block w-9 h-1 rounded-full bg-white/25"></span></span>
  <span class="${PILL} bg-red-500/15 border border-red-400/60 text-red-300">Cancel</span><div class="flex items-center gap-2"><span class="${PILL} bg-white/10 border border-white/30 text-white">Drafts</span><span class="${PILL} bg-white text-black">Post</span></div></div>`;
const me = `<span class="w-10 h-10 rounded-full flex-shrink-0 border border-white/20" style="background:radial-gradient(circle at 35% 30%,#bae6fd,#0284c7)"></span>`;
const ring = `<span class="flex items-center gap-1.5"><span class="text-[12px] font-bold text-zinc-400">265</span><svg width="24" height="24" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.5" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="2.5"/><circle cx="12" cy="12" r="9.5" fill="none" stroke="#60a5fa" stroke-width="2.5" stroke-dasharray="7 60" transform="rotate(-90 12 12)" stroke-linecap="round"/></svg></span>`;
const GIF = `<span class="h-9 px-1.5 flex items-center"><span class="text-[10.5px] font-black border-2 border-emerald-400 text-emerald-400 rounded-[5px] px-[3px] leading-[14px]">GIF</span></span>`;
const SMILE = `<span class="w-9 h-9 flex items-center justify-center text-yellow-400">${I('FaceSlightlySmiling', 22)}</span>`;
const LANG = `<span class="h-7 px-2.5 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-bold text-zinc-300 flex items-center gap-1">${I('Languages', 13)}English</span>`;
const tools = (media) => `<div class="flex items-center gap-1 px-4 h-[50px] border-t border-white/10">${media}${GIF}${SMILE}<span class="flex-1"></span>${LANG}<span class="ml-2">${ring}</span></div>`;
const bottom = `<div class="flex items-center justify-between px-4 h-[50px] border-t border-white/5 bg-black/20"><span class="h-8 px-3 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-[12px] font-bold flex items-center gap-1.5">${I('Globe', 14)}Anyone can interact${I('ChevronRight', 13)}</span></div>`;
const body = `<div class="flex-1 px-5 pt-4 flex gap-3"><div class="flex flex-col items-center">${me}<div class="w-[2px] flex-1 bg-white/10 my-2"></div><span class="w-10 h-10 rounded-full bg-white/10 border border-white/20 flex items-center justify-center mb-3">${I('Plus', 20, 2.5)}</span></div><div class="pt-2 text-[16px] leading-[1.5] text-white">Morning fog over the harbour, shot on the way to work</div></div>`;
const sheet = (media, overlay = '') => `<div class="absolute inset-x-0 bottom-0 h-[50%] min-h-[360px] rounded-t-[35px] border-t border-white/20 bg-zinc-900/50 backdrop-blur-3xl overflow-hidden flex flex-col" style="box-shadow:0 -10px 40px rgba(0,0,0,.5)">${header}${body}${tools(media)}${bottom}${overlay}</div>`;
const phone = (inner, label, sub) => `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[11px] text-zinc-500 mb-2 leading-tight h-[44px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;

// ── 1 · The media button ─────────────────────────────────────────────────────
const btn = (inner, w = 'w-9') => `<span class="${w} h-9 rounded-xl flex items-center justify-center text-blue-400">${inner}</span>`;
const MEDIA = {
  today: btn(I('Image', 22)),
  m1: btn(I('ImagePlay', 22)),
  m2: btn(`<span class="flex items-center gap-[3px]">${I('Image', 19)}${I('Video', 20)}</span>`, 'w-[52px]'),
  m3: btn(`<span class="relative">${I('Image', 22)}<span class="absolute -right-1.5 -bottom-1 w-[15px] h-[15px] rounded-full bg-blue-500 text-white flex items-center justify-center ring-2 ring-zinc-900">${I('Play', 8, 3, 'fill-white ml-px')}</span></span>`),
  m4: btn(`<span class="flex items-center gap-1 h-7 px-2 rounded-full bg-blue-500/15 border border-blue-400/30 text-[11px] font-black">${I('Plus', 13, 3)}${I('Image', 14)}${I('Video', 15)}</span>`, 'w-auto px-0.5'),
};
const iconCard = (key, label, sub) => `<div class="w-[232px]"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[11px] text-zinc-500 mb-2 leading-tight h-[30px]">${sub}</div>
  <div class="rounded-2xl bg-zinc-900 border border-white/10 h-[90px] flex items-center justify-center"><div class="scale-[1.4] flex items-center gap-1">${MEDIA[key]}${GIF}${SMILE}</div></div></div>`;

// ── 2 · The draft dialog ────────────────────────────────────────────────────
const scrim = (card) => `<div class="absolute inset-0 bg-black/45 backdrop-blur-[2px] flex items-center justify-center">${card}</div>`;
const buttons = (layout = 'stack') => layout === 'stack'
  ? `<div class="flex flex-col gap-2"><button class="w-full py-3 rounded-xl bg-white text-black font-bold text-xs flex items-center justify-center gap-2">${I('FileText', 15)}Save draft</button>
     <button class="w-full py-3 rounded-xl bg-red-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(239,68,68,0.35)]">${I('Trash', 15)}Discard</button>
     <button class="w-full py-3 rounded-xl bg-white/5 text-white font-bold text-xs mt-1">Keep editing</button></div>`
  : `<div class="flex gap-2"><button class="flex-1 py-3 rounded-xl bg-red-500/90 text-white font-bold text-xs flex items-center justify-center gap-1.5">${I('Trash', 14)}Discard</button><button class="flex-1 py-3 rounded-xl bg-white text-black font-bold text-xs flex items-center justify-center gap-1.5">${I('FileText', 14)}Save draft</button></div>
     <button class="w-full py-2.5 mt-2 rounded-xl text-zinc-300 font-bold text-xs">Keep editing</button>`;
// A · Repost's dialog, in red.
const dA = scrim(`<div class="bg-zinc-900/70 backdrop-blur-3xl border border-white/10 rounded-3xl p-5 w-[250px] shadow-2xl">
  <div class="flex items-center gap-3.5 mb-4"><div class="w-12 h-12 rounded-full bg-red-500/20 flex items-center justify-center text-red-400 border border-red-500/30 shadow-[0_0_15px_rgba(239,68,68,0.25)] flex-shrink-0">${I('TriangleExclamationPoint', 22)}</div>
  <div><h3 class="text-[15px] font-bold leading-tight">Save as a draft?</h3><p class="text-gray-400 text-xs leading-snug mt-0.5">Otherwise this post will be lost</p></div></div>${buttons()}</div>`);
// B · Icon on top, centred text, two buttons side by side.
const dB = scrim(`<div class="bg-zinc-900/60 backdrop-blur-3xl border border-red-400/25 rounded-3xl p-5 w-[250px] shadow-[0_20px_50px_rgba(0,0,0,.5),0_0_30px_rgba(239,68,68,0.12)] text-center">
  <div class="mx-auto w-12 h-12 rounded-full bg-red-500/20 flex items-center justify-center text-red-400 border border-red-500/30 mb-3">${I('TriangleExclamationPoint', 22)}</div>
  <h3 class="text-[15px] font-bold">Save this post as a draft?</h3><p class="text-gray-400 text-xs leading-snug mt-1 mb-4">You can finish it later from Drafts. Discard deletes it.</p>${buttons('row')}</div>`);
// C · A red band at the top of the card.
const dC = scrim(`<div class="bg-zinc-900/65 backdrop-blur-3xl border border-white/10 rounded-3xl w-[250px] shadow-2xl overflow-hidden">
  <div class="bg-red-500/20 border-b border-red-400/30 px-4 py-2.5 flex items-center gap-2 text-red-300 text-[11px] font-black uppercase tracking-wider">${I('CircleExclamationPoint', 15, 2.5)}Unsaved post</div>
  <div class="p-5 pt-4"><h3 class="text-[15px] font-bold leading-tight">Save this post as a draft?</h3><p class="text-gray-400 text-xs leading-snug mt-1 mb-4">You can finish it later from Drafts.</p>${buttons()}</div></div>`);
const today = `<div class="absolute inset-0 bg-black/30"></div><div class="absolute inset-x-0 bottom-0 rounded-t-[35px] bg-[#0a0a0a]/60 backdrop-blur-xl border-t border-white/10 pb-4">
  <div class="flex justify-center pt-2.5 pb-3"><span class="w-9 h-1 rounded-full bg-white/25"></span></div><div class="px-4 text-[15px] font-bold">Save this post as a draft?</div><p class="px-4 pb-3 pt-1 text-[12.5px] text-zinc-400">You can finish it later from Drafts.</p>
  <div class="px-3 flex flex-col gap-1.5"><span class="w-full h-12 rounded-xl bg-white text-black text-[14px] font-bold flex items-center justify-center">Save draft</span><span class="w-full h-12 rounded-xl bg-red-500/15 text-red-400 text-[14px] font-bold flex items-center justify-center">Discard</span><span class="w-full h-12 rounded-xl bg-white/5 border border-white/5 text-[14px] font-bold flex items-center justify-center">Keep editing</span></div></div>`;

const note = (t) => `<div class="text-[13px] text-zinc-400 max-w-[1250px] mt-1 mb-4 leading-snug">${t}</div>`;
const title = (t) => `<div class="text-[19px] font-black mt-6">${t}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1300px]"><div class="text-[26px] font-black">New post · round 8 · media button and the draft question</div>
${note('Only these two things change in the composer; everything else stays as it is.')}
${title('1 · The media button says “photos or video”')}
${note('Shown 1.4× larger with the GIF and emoji buttons next to it, as in the tools line.')}
<div class="flex gap-5">${iconCard('today', 'Today', 'Only a picture')}${iconCard('m1', 'M1 · Picture with play', 'One icon: a picture with a play triangle')}${iconCard('m2', 'M2 · Picture + camera', 'Two small icons in one button')}${iconCard('m3', 'M3 · Picture + play badge', 'The picture, with a small blue play dot')}${iconCard('m4', 'M4 · A small pill', '+ picture + camera in a blue pill')}</div>
${title('2 · “Save this post as a draft?” — a small dialog in the middle of the composer')}
${note('Like the Repost dialog: a small see-through card, centred inside the composer (the composer dims behind it), with a red warning. Save draft · Discard · Keep editing do what they do today; tapping outside = Keep editing.')}
<div class="flex gap-5">${phone(sheet(MEDIA.today, today), 'Today', 'A sheet that rises from the bottom')}${phone(sheet(MEDIA.m1, dA), 'A · Like Repost, in red', 'Warning icon left, title and a short line; three stacked buttons, Discard in red')}${phone(sheet(MEDIA.m1, dB), 'B · Icon on top', 'Centred; a faint red edge and glow; Discard and Save draft side by side')}${phone(sheet(MEDIA.m1, dC), 'C · Red band', 'A red “Unsaved post” band at the top of the card; stacked buttons')}</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'draft-dialog.png'), fullPage: true });
  await browser.close();
})();
