// Post composer, round 7 (owner 2026-12-15): today's composer stays as it is. Before it, a new first screen (like 1B):
// Cancel top left, Drafts top right, upload / record video / take picture, and a "Skip to text" button bottom right.
// Picking media goes to today's composer with it already in; a video shows its length at its bottom right.
// Run: node docs/history/design/composer/round7.cjs → video-3.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => {
  if (!icons[n]) throw new Error('icon ' + n);
  return S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));
};

const W = 290, H = 600;
const behind = `<div class="absolute inset-0" style="background:linear-gradient(180deg,#1e293b,#334155 45%,#0f172a)"></div><div class="absolute w-[240px] h-[240px] rounded-full left-[-40px] top-[60px]" style="background:#f59e0b;opacity:.45;filter:blur(30px)"></div><div class="absolute inset-0 bg-black/40"></div>`;
const PILL = 'h-8 px-4 rounded-full text-[14px] font-bold flex items-center gap-1.5 whitespace-nowrap';
const CANCEL = `<span class="${PILL} bg-red-500/15 border border-red-400/60 text-red-300">Cancel</span>`;
const DRAFTS = `<span class="${PILL} bg-white/10 border border-white/30 text-white">Drafts</span>`;
const POST = (on = true) => `<span class="${PILL} bg-white text-black ${on ? '' : 'opacity-40'}">Post</span>`;
const grab = `<span class="absolute top-0 left-1/2 -translate-x-1/2 pt-1.5"><span class="block w-9 h-1 rounded-full bg-white/25"></span></span>`;
const header = (right) => `<div class="relative flex items-center justify-between px-4 pt-4 pb-3">${grab}${CANCEL}<div class="flex items-center gap-2">${right}</div></div>`;
const me = (s = 36) => `<span class="rounded-full flex-shrink-0 border-2 border-white/10" style="width:${s}px;height:${s}px;background:radial-gradient(circle at 35% 30%,#bae6fd,#0284c7)"></span>`;
const sheet = (inner, top = 52) => `<div class="absolute inset-x-0 bottom-0 rounded-t-[30px] border-t border-white/15 bg-[#0d0d0f]/90 backdrop-blur-3xl overflow-hidden flex flex-col" style="top:${top}px;box-shadow:0 -10px 40px rgba(0,0,0,.5)">${inner}</div>`;
const phone = (inner, label, sub, isNew = false) => `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest ${isNew ? 'text-blue-300' : 'text-zinc-300'} mb-0.5">${label}</div><div class="text-[11px] text-zinc-500 mb-2 leading-tight h-[30px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;

// ── ① The new first screen ──────────────────────────────────────────────────
const BLUE = 'bg-gradient-to-br from-blue-500 to-indigo-600';
const GREY = 'bg-white/[0.07] border border-white/10';
const half = (icon, title) => `<div class="flex-1 rounded-[22px] ${GREY} h-[130px] flex flex-col items-center justify-center gap-2.5"><span class="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">${I(icon, 24, 2)}</span><div class="text-[14px] font-bold">${title}</div></div>`;
const first = sheet(`<div class="relative flex items-center justify-between px-4 pt-4 pb-3">${grab}${CANCEL}${DRAFTS}</div>
  <div class="mx-4 mt-3 rounded-[24px] ${BLUE} h-[200px] flex flex-col items-center justify-center gap-3"><span class="w-16 h-16 rounded-[20px] bg-white/15 flex items-center justify-center">${I('Upload', 32, 2)}</span><div class="text-[18px] font-bold">Upload video or photos</div><div class="text-[12px] text-white/70 -mt-2">From your gallery</div></div>
  <div class="flex gap-2.5 mx-4 mt-2.5">${half('Video', 'Record video')}${half('Camera', 'Take picture')}</div>
  <div class="mt-auto px-4 pb-5 flex justify-end"><span class="h-10 px-4 rounded-full bg-white/10 border border-white/20 text-[14px] font-bold flex items-center gap-2">${I('TextAlignStart', 16)}Skip to text${I('ChevronRight', 16)}</span></div>`);

// ── Today's composer (unchanged) ────────────────────────────────────────────
const ring = (left) => `<span class="flex items-center gap-1.5 text-[12px] text-zinc-500">${left}<svg width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="2.5"/>${left < 300 ? `<circle cx="10" cy="10" r="8" fill="none" stroke="#3b82f6" stroke-width="2.5" stroke-dasharray="50.3" stroke-dashoffset="${50.3 * left / 300}" transform="rotate(-90 10 10)"/>` : ''}</svg></span>`;
const tools = (left = 300) => `<div class="mt-auto border-t border-white/10 px-4 py-2.5 flex items-center gap-4"><span class="text-blue-400">${I('Image', 21)}</span><span class="text-blue-400">${I('ImagePlay', 21)}</span><span class="text-blue-400">${I('FaceSlightlySmiling', 21)}</span><span class="h-6 px-2 rounded-full bg-white/5 border border-white/10 text-[11px] text-zinc-300 flex items-center gap-1">${I('Languages', 12)}English</span><span class="ml-auto">${ring(left)}</span></div>`;
const bottom = (labels) => `<div class="border-t border-white/10 px-4 py-2.5 pb-4 flex items-center justify-between text-[12px]"><span class="flex items-center gap-1.5 text-blue-400 font-semibold">${I('Globe', 14)}Anyone can interact</span>${labels ? `<span class="flex items-center gap-1 text-zinc-300">${I('ShieldExclamationPoint', 14)}Labels</span>` : ''}</div>`;
const placeholder = `<div class="text-[16px] leading-[1.5] text-white/30 pt-2">What's happening?<span class="inline-block w-[1.5px] h-[17px] bg-white align-middle ml-px"></span></div>`;
const chip = 'h-7 rounded-full bg-black/55 backdrop-blur flex items-center justify-center';
const SCENES = ['linear-gradient(180deg,#fb923c 0%,#f472b6 38%,#7c3aed 62%,#1e1b4b 100%)', 'linear-gradient(160deg,#34d399,#0ea5e9 60%,#1e3a8a)', 'linear-gradient(200deg,#fde68a,#f59e0b 50%,#78350f)'];
const sun = `<div class="absolute left-1/2 -translate-x-1/2 rounded-full" style="top:22%;width:26%;aspect-ratio:1;background:#fde68a;opacity:.85"></div><div class="absolute inset-x-0 bottom-0 h-[38%]" style="background:linear-gradient(180deg,#312e81,#0f172a)"></div>`;
// The media tile exactly as today (full width, 200 px; two pictures: two columns, 130 px), + ALT top left, crop / ✕ top right.
const tile = (scene, h, { video = false, highlight = false } = {}) => `<div class="relative rounded-2xl overflow-hidden border border-white/10" style="height:${h}px;background:${SCENES[scene]}">${scene === 0 ? sun : ''}
  <span class="absolute top-1.5 left-1.5 ${chip} px-2 gap-1 text-[10.5px] font-black">${I('Plus', 11, 3)}ALT</span>
  <span class="absolute top-1.5 right-1.5 flex gap-1">${video ? '' : `<span class="${chip} w-7">${I('Crop', 13)}</span>`}<span class="${chip} w-7">${I('X', 13, 2.5)}</span></span>
  ${video ? `<span class="absolute bottom-1.5 right-1.5 h-6 px-2 rounded-md bg-black/60 backdrop-blur text-[11px] font-bold tabular-nums flex items-center gap-1 ${highlight ? 'ring-2 ring-amber-300 ring-offset-2 ring-offset-transparent' : ''}">${I('Play', 10, 2.5, 'fill-white')}0:42</span>` : ''}</div>`;
const composer = (mediaHtml, labels) => sheet(`${header(DRAFTS + POST(!!mediaHtml))}<div class="flex gap-2.5 px-5 pt-2">${me()}<div class="flex-1 min-w-0">${placeholder}${mediaHtml ? `<div class="mt-2">${mediaHtml}</div>` : ''}</div></div>${tools()}${bottom(labels)}`);
const text = composer('', false);
const withVideo = composer(tile(0, 200, { video: true, highlight: true }), true);
const withPhotos = composer(tile(1, 200), true);

// The length badge, large.
const zoom = `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-blue-300 mb-0.5">The only change, up close</div><div class="text-[11px] text-zinc-500 mb-2 leading-tight h-[30px]">Bottom right of the video: how long it is (minutes:seconds)</div>
  <div class="relative rounded-[24px] overflow-hidden border border-white/10" style="height:240px;background:${SCENES[0]}">${sun}
  <span class="absolute bottom-3 right-3 h-9 px-3 rounded-lg bg-black/60 backdrop-blur text-[16px] font-bold tabular-nums flex items-center gap-1.5 text-white">${I('Play', 14, 2.5, 'fill-white')}0:42</span></div>
  <div class="text-[12px] text-zinc-400 mt-3 leading-snug">Longer videos: <b class="text-white">2:57</b>. Suggestion: over Bluesky’s 3 minutes the badge turns red and a notice says the video is too long.</div>
  <div class="flex gap-2 mt-2"><span class="h-7 px-2.5 rounded-md bg-black/60 border border-white/10 text-[12px] font-bold tabular-nums flex items-center gap-1">${I('Play', 10, 2.5, 'fill-white')}2:57</span><span class="h-7 px-2.5 rounded-md bg-red-500/80 text-[12px] font-bold tabular-nums flex items-center gap-1">${I('Play', 10, 2.5, 'fill-white')}3:24</span></div></div>`;

const arrow = (t) => `<div class="flex flex-col items-center justify-center text-zinc-500 text-[11px] font-bold gap-1 w-[70px] text-center leading-tight self-center">${I('ArrowRight', 22)}${t}</div>`;
const note = (t) => `<div class="text-[13px] text-zinc-400 max-w-[1200px] mt-1 mb-4 leading-snug">${t}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1290px]"><div class="text-[26px] font-black">New post · round 7 · a first screen, then today’s composer</div>
${note('Today’s composer stays exactly as it is. The “+” now opens a first screen; from there each choice lands in today’s composer. The only change inside it: a video shows its length at its bottom right (circled in yellow here, not in the app). Blue titles = new; white = as today.')}
<div class="flex gap-3 items-start mb-8">${phone(first, '① New first screen', 'Cancel · Drafts on top; upload, record video, take picture; Skip to text bottom right', true)}
  ${arrow('Skip to text')}${phone(text, 'Today’s composer', 'Exactly as today, nothing in it yet')}
  ${arrow('Upload or record a video')}${phone(withVideo, 'Today’s composer + the video', 'The video already in; its length at the bottom right (the only new thing)')}</div>
<div class="flex gap-3 items-start"><div style="width:${W}px"></div>${arrow('Upload or take a photo')}${phone(withPhotos, 'Today’s composer + a photo', 'The photo already in; exactly as today (no length on pictures)')}<div class="w-[70px]"></div>${zoom}</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'video-3.png'), fullPage: true });
  await browser.close();
})();
