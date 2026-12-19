// Post composer, round 6 (owner 2026-12-15): a first screen that asks for media, then Next → the composer, then Preview.
// Run: node docs/history/design/composer/round6.cjs → video-2.png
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
const WHITE = (t, on = true, icon = '') => `<span class="${PILL} bg-white text-black ${on ? '' : 'opacity-40'}">${icon}${t}</span>`;
const GLASS = (t, icon = '') => `<span class="${PILL} bg-white/10 border border-white/30 text-white">${icon}${t}</span>`;
const grab = `<span class="absolute top-0 left-1/2 -translate-x-1/2 pt-1.5"><span class="block w-9 h-1 rounded-full bg-white/25"></span></span>`;
const header = (right) => `<div class="relative flex items-center justify-between px-4 pt-4 pb-3">${grab}${CANCEL}<div class="flex items-center gap-2">${right}</div></div>`;
const me = (s = 36) => `<span class="rounded-full flex-shrink-0 border-2 border-white/10" style="width:${s}px;height:${s}px;background:radial-gradient(circle at 35% 30%,#bae6fd,#0284c7)"></span>`;
const sheet = (inner, top = 52) => `<div class="absolute inset-x-0 bottom-0 rounded-t-[30px] border-t border-white/15 bg-[#0d0d0f]/90 backdrop-blur-3xl overflow-hidden flex flex-col" style="top:${top}px;box-shadow:0 -10px 40px rgba(0,0,0,.5)">${inner}</div>`;
const phone = (inner, label, sub) => `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[11px] text-zinc-500 mb-2 leading-tight h-[44px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;

// Stand-ins for the chosen media (no real pictures: gradients).
const SCENES = [
  'linear-gradient(180deg,#fb923c 0%,#f472b6 38%,#7c3aed 62%,#1e1b4b 100%)',
  'linear-gradient(160deg,#34d399,#0ea5e9 60%,#1e3a8a)',
  'linear-gradient(200deg,#fde68a,#f59e0b 50%,#78350f)',
];
const sun = `<div class="absolute left-1/2 -translate-x-1/2 rounded-full" style="top:30%;width:34%;aspect-ratio:1;background:#fde68a;opacity:.85"></div><div class="absolute inset-x-0 bottom-0 h-[38%]" style="background:linear-gradient(180deg,#312e81,#0f172a)"></div>`;
const media = (w, h, { scene = 0, video = true, dur = '0:42', radius = 16, chips = true, play = true } = {}) => `<div class="relative overflow-hidden flex-shrink-0" style="width:${w}px;height:${h}px;border-radius:${radius}px;background:${SCENES[scene]}">${scene === 0 ? sun : ''}
  ${video && play ? `<div class="absolute inset-0 flex items-center justify-center"><span class="w-11 h-11 rounded-full bg-black/45 backdrop-blur flex items-center justify-center">${I('Play', 20, 2, 'fill-white ml-0.5')}</span></div>` : ''}
  ${video && dur ? `<span class="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md bg-black/60 text-[10px] font-bold">${dur}</span>` : ''}
  ${chips ? `<span class="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/55 backdrop-blur flex items-center justify-center">${I('X', 13, 2.5)}</span>` : ''}</div>`;
const addTile = (w, h, on = true, sub = '') => `<div class="flex-shrink-0 rounded-2xl border-2 border-dashed ${on ? 'border-white/20 text-zinc-300' : 'border-white/10 text-zinc-600'} flex flex-col items-center justify-center gap-1.5 text-[12px] font-bold text-center px-2" style="width:${w}px;height:${h}px">${I('Plus', 22, 2.25)}Add more${sub ? `<span class="text-[10px] font-medium ${on ? 'text-zinc-500' : 'text-zinc-600'}">${sub}</span>` : ''}</div>`;

const CAPTION = 'Last swim of the summer 🌅 <span class="text-blue-400">#beach</span>';
const caption = (text, ph = "What's happening?") => text
  ? `<div class="text-[15px] leading-[1.45] text-white">${text}<span class="inline-block w-[1.5px] h-[16px] bg-blue-400 align-middle"></span></div>`
  : `<div class="text-[16px] leading-[1.45] text-white/35">${ph}</div>`;
const ring = `<span class="flex items-center gap-1.5 text-[12px] text-zinc-500">272<svg width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="2.5"/><circle cx="10" cy="10" r="8" fill="none" stroke="#3b82f6" stroke-width="2.5" stroke-dasharray="50.3" stroke-dashoffset="45" transform="rotate(-90 10 10)"/></svg></span>`;
const tools = (extra = '') => `<div class="mt-auto border-t border-white/10 px-4 py-2.5 flex items-center gap-4"><span class="text-blue-400">${I('Image', 21)}</span><span class="text-blue-400">${I('ImagePlay', 21)}</span><span class="text-blue-400">${I('FaceSlightlySmiling', 21)}</span><span class="h-6 px-2 rounded-full bg-white/5 border border-white/10 text-[11px] text-zinc-300 flex items-center gap-1">${I('Languages', 12)}English</span>${extra}<span class="ml-auto">${ring}</span></div>`;
const bottom = (labels = true, extra = '') => `<div class="border-t border-white/10 px-4 py-2.5 pb-4 flex items-center justify-between text-[12px]"><span class="flex items-center gap-1.5 text-blue-400 font-semibold">${I('Globe', 14)}Anyone can interact</span>${extra}${labels ? `<span class="flex items-center gap-1 text-zinc-300">${I('ShieldExclamationPoint', 14)}Labels</span>` : ''}</div>`;

// ── Screen 1: what to post ───────────────────────────────────────────────────
const skip = `<div class="mt-auto pb-6 flex justify-center"><span class="h-9 px-4 rounded-full text-[13px] font-semibold text-zinc-300 flex items-center gap-1.5 hover:bg-white/5">${I('TextAlignStart', 15)}Skip to text${I('ChevronRight', 15)}</span></div>`;
const bigRow = (icon, title, sub, cls) => `<div class="mx-4 rounded-[22px] ${cls} p-4 flex items-center gap-3.5"><span class="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center flex-shrink-0">${I(icon, 24, 2)}</span><div><div class="text-[16px] font-bold">${title}</div><div class="text-[12px] text-white/70">${sub}</div></div></div>`;
const BLUE = 'bg-gradient-to-br from-blue-500 to-indigo-600';
const GREY = 'bg-white/[0.07] border border-white/10';
const s1a = sheet(`${header(DRAFTS)}<div class="flex flex-col gap-2.5 mt-3">
  ${bigRow('Upload', 'Upload video or photos', 'From your gallery · 1 video or up to 4 photos', BLUE)}
  ${bigRow('Video', 'Record a video', 'Opens the camera · up to 3 min', GREY)}
  ${bigRow('Camera', 'Take a picture', 'Opens the camera', GREY)}</div>${skip}`);
const half = (icon, title, cls) => `<div class="flex-1 rounded-[22px] ${cls} h-[130px] flex flex-col items-center justify-center gap-2.5"><span class="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">${I(icon, 24, 2)}</span><div class="text-[14px] font-bold">${title}</div></div>`;
const s1b = sheet(`${header(DRAFTS)}<div class="mx-4 mt-3 rounded-[24px] ${BLUE} h-[200px] flex flex-col items-center justify-center gap-3"><span class="w-16 h-16 rounded-[20px] bg-white/15 flex items-center justify-center">${I('Upload', 32, 2)}</span><div class="text-[18px] font-bold">Upload video or photos</div><div class="text-[12px] text-white/70 -mt-2">From your gallery</div></div>
  <div class="flex gap-2.5 mx-4 mt-2.5">${half('Video', 'Record video', GREY)}${half('Camera', 'Take picture', GREY)}</div>${skip}`);
const circle = (icon, title, big = false) => `<div class="flex flex-col items-center gap-2"><span class="${big ? 'w-[92px] h-[92px] ' + BLUE : 'w-[72px] h-[72px] bg-white/10 border border-white/15'} rounded-full flex items-center justify-center">${I(icon, big ? 36 : 28, 2)}</span><span class="text-[12px] font-bold text-center leading-tight">${title}</span></div>`;
const s1c = sheet(`${header(DRAFTS)}<div class="text-center mt-8 text-[20px] font-black">What do you want to post?</div>
  <div class="flex items-end justify-center gap-5 mt-10">${circle('Video', 'Record<br>video')}${circle('Upload', 'Upload video<br>or photos', true)}${circle('Camera', 'Take<br>picture')}</div>${skip}`);

// ── Screen 2: media chosen, add more or Next ────────────────────────────────
const NEXT = WHITE('Next', true);
const s2video = sheet(`${header(DRAFTS + NEXT)}<div class="flex-1 flex flex-col items-center px-4 pt-2"><div>${media(200, 356)}</div>
  <div class="flex gap-2 mt-3"><span class="h-8 px-3 rounded-full bg-white/10 text-[12px] font-bold flex items-center gap-1.5">${I('Type', 13)}+ ALT</span><span class="h-8 px-3 rounded-full bg-white/10 text-[12px] font-bold flex items-center gap-1.5">${I('Captions', 13)}Subtitles</span></div>
  <div class="mt-3 text-[11px] text-zinc-500 text-center leading-snug">A post holds one video.<br>Photos can’t be added next to it (Bluesky’s rule).</div></div>`);
const s2photos = sheet(`${header(DRAFTS + NEXT)}<div class="px-4 pt-2">${media(258, 300, { scene: 1, video: false })}</div>
  <div class="flex gap-2 px-4 mt-2.5">${media(80, 80, { scene: 0, video: false, chips: false, radius: 14 }).replace('flex-shrink-0', 'flex-shrink-0 ring-2 ring-white')}${media(80, 80, { scene: 1, video: false, chips: false, radius: 14 })}${addTile(80, 80, true, '2 of 4')}</div>
  <div class="px-4 mt-2.5 flex gap-2"><span class="h-8 px-3 rounded-full bg-white/10 text-[12px] font-bold flex items-center gap-1.5">${I('Type', 13)}+ ALT</span><span class="h-8 px-3 rounded-full bg-white/10 text-[12px] font-bold flex items-center gap-1.5">${I('Crop', 13)}Crop</span></div>`);
const s2strip = sheet(`${header(DRAFTS + NEXT)}<div class="flex-1 flex flex-col items-center px-4 pt-2">${media(200, 356)}</div>
  <div class="border-t border-white/10 px-4 py-3 pb-5 flex items-center gap-2">${media(52, 52, { chips: false, play: false, dur: '', radius: 12 }).replace('flex-shrink-0', 'flex-shrink-0 ring-2 ring-white')}${addTile(52, 52, false)}<span class="text-[11px] text-zinc-500 leading-tight ml-1">One video per post.<br>For photos, remove it first.</span></div>`);

// ── Screen 3: write (today's composer) + where "Preview" goes ───────────────
const writeBody = (w = 150, h = 266) => `<div class="flex gap-2.5 px-5 pt-2">${me()}<div class="pt-1 flex-1 min-w-0">${caption(CAPTION)}<div class="mt-3">${media(w, h, { radius: 14 })}</div></div></div>`;
const POST = WHITE('Post');
const EYE = `<span class="w-8 h-8 rounded-full bg-white/10 border border-white/30 flex items-center justify-center" aria-label="Preview">${I('Eye', 16)}</span>`;
const s3a = sheet(`${header(DRAFTS + EYE + POST)}${writeBody()}${tools()}${bottom()}`);
const s3b = sheet(`${header(DRAFTS + POST)}${writeBody()}<div class="px-5 pb-3 -mt-1"></div>
  <div class="mx-4 mb-3 h-11 rounded-2xl bg-white/[0.07] border border-white/10 flex items-center justify-center gap-2 text-[14px] font-bold">${I('Eye', 17)}Preview</div>${tools()}${bottom()}`);
const s3c = sheet(`${header(DRAFTS + POST)}<div class="flex gap-2.5 px-5 pt-2">${me()}<div class="pt-1 flex-1 min-w-0">${caption(CAPTION)}<div class="mt-3 relative inline-block">${media(150, 266, { radius: 14 })}<span class="absolute bottom-2 left-2 h-7 px-2.5 rounded-full bg-black/60 backdrop-blur text-[11px] font-bold flex items-center gap-1">${I('Eye', 12)}Preview</span></div></div></div>${tools()}${bottom()}`);

// ── Screen 4: the preview, as in the feed ───────────────────────────────────
const s4 = `<div class="absolute inset-0" style="background:${SCENES[0]}">${sun}</div><div class="absolute inset-0" style="background:linear-gradient(180deg,rgba(0,0,0,.5),transparent 20%,transparent 55%,rgba(0,0,0,.75))"></div>
  <div class="absolute top-4 inset-x-4 flex items-center justify-between"><span class="h-8 px-3 rounded-full bg-black/40 backdrop-blur border border-white/15 text-[13px] font-bold flex items-center gap-1">${I('ChevronLeft', 16)}Edit</span><span class="px-3 h-7 rounded-full bg-black/40 backdrop-blur text-[11px] font-bold flex items-center">Preview</span>${WHITE('Post')}</div>
  <div class="absolute right-3 bottom-[96px] flex flex-col gap-4 items-center opacity-60">${['Heart', 'MessageCircle', 'Repeat2', 'Send'].map((n) => `<div class="flex flex-col items-center gap-0.5">${I(n, 26, 2)}<span class="text-[10px] font-bold">0</span></div>`).join('')}</div>
  <div class="absolute left-4 right-16 bottom-[44px]"><div class="flex items-center gap-2 mb-1.5">${me(28)}<span class="text-[13px] font-bold">Alice</span><span class="text-[11px] text-white/60">now</span></div><div class="text-[14px] leading-[1.4]">${CAPTION}</div></div>
  <div class="absolute inset-x-3 bottom-[22px] h-[3px] rounded-full bg-white/25"><div class="h-full w-[35%] rounded-full bg-white"></div></div>`;

// ── Skip to text → today's composer ─────────────────────────────────────────
const sText = sheet(`${header(DRAFTS + WHITE('Post', false))}<div class="flex gap-2.5 px-5 pt-2">${me()}<div class="pt-1.5">${caption('')}</div></div>${tools()}${bottom(false)}`);

const note = (t) => `<div class="text-[13px] text-zinc-400 max-w-[900px] mt-1 mb-4 leading-snug">${t}</div>`;
const title = (t) => `<div class="text-[19px] font-black mt-6">${t}</div>`;
const line = (xs) => `<div class="flex gap-5 mb-4">${xs.join('')}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[960px]"><div class="text-[26px] font-black">New post · round 6 · media first, then write, then preview</div>
${note('The flow: ① what to post (Cancel and Drafts stay on top) → ② the media you picked: add more, or Next → ③ today’s composer with that media: write, change anything, Post or Preview → ④ the preview as it will look in the feed, with Post at the top right. “Skip to text” jumps straight to today’s composer. Where there is more than one sensible way, there are variants to compare.')}
${title('① What to post — three layouts')}
${note('“Upload” opens the phone’s own gallery (a web app can’t show it inside itself). “Record video” and “Take picture” open the camera directly on a phone; on a computer they open the file picker instead.')}
${line([phone(s1a, '1A · Three rows', 'Three wide buttons, upload first in blue; Skip to text at the bottom'), phone(s1b, '1B · One big + two', 'Upload as the big card; record and photo side by side under it'), phone(s1c, '1C · Like a camera', 'A question and three round buttons; upload in the middle, bigger')])}
${title('② Media chosen — add more, or Next')}
${note('Bluesky’s rule: one video, or up to 4 photos, in a post (not both). With a video “Add more” can’t add anything; with photos it adds up to 4. Next sits right of Drafts.')}
${line([phone(s2photos, '2 · Photos', 'The photo large, the others as small squares, “Add more” (2 of 4); ALT and crop'), phone(s2video, '2 · Video · A', 'The video large; ALT and subtitles under it; a line says why nothing else can be added'), phone(s2strip, '2 · Video · B', 'Same, with the strip of squares like photos; “Add more” greyed out')])}
${title('③ Write — today’s composer, plus Preview · ④ Preview')}
${note('The media you picked is already in. Everything works as today (more media, GIF, emoji, language, thread, who can interact, labels). Three places for the new Preview button; then the preview screen.')}
${line([phone(s3a, '3A · Preview in the header', 'Cancel · Drafts · 👁 · Post: four words don’t fit, so Preview is a round eye button'), phone(s3b, '3B · Preview under the post', 'A wide Preview button above the tools'), phone(s3c, '3C · Preview on the video', 'A small Preview pill on the media itself')])}
${line([phone(s4, '④ Preview', '“‹ Edit” goes back to writing; Post at the top right; the post’s buttons greyed (they do nothing here)'), phone(sText, 'Skip to text', 'Straight to today’s composer, as it is now')])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1000, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'video-2.png'), fullPage: true });
  await browser.close();
})();
