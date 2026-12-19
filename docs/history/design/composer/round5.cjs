// Post composer, round 5 (owner 2026-12-15): redesign the "New post" drawer around choosing a video.
// Each option: the composer as it opens, and once a video is chosen.
// Run: node docs/history/design/composer/round5.cjs → video-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const W = 300, H = 620;
// What is behind the sheet: a blurred post of the feed.
const behind = `<div class="absolute inset-0" style="background:linear-gradient(180deg,#1e293b,#334155 45%,#0f172a)"></div><div class="absolute w-[240px] h-[240px] rounded-full left-[-40px] top-[60px]" style="background:#f59e0b;opacity:.45;filter:blur(30px)"></div><div class="absolute inset-0 bg-black/40"></div>`;
const PILL = 'h-8 px-4 rounded-full text-[14px] font-bold flex items-center gap-1.5 whitespace-nowrap';
const header = (postOn = false) => `<div class="relative flex items-center justify-between px-4 pt-4 pb-3">
  <span class="absolute top-0 left-1/2 -translate-x-1/2 pt-1.5"><span class="block w-9 h-1 rounded-full bg-white/25"></span></span>
  <span class="${PILL} bg-red-500/15 border border-red-400/60 text-red-300">Cancel</span>
  <div class="flex items-center gap-2"><span class="${PILL} bg-white/10 border border-white/30 text-white">Drafts</span><span class="${PILL} bg-white text-black ${postOn ? '' : 'opacity-40'}">Post</span></div></div>`;
const me = (s = 36) => `<span class="rounded-full flex-shrink-0 border-2 border-white/10" style="width:${s}px;height:${s}px;background:radial-gradient(circle at 35% 30%,#bae6fd,#0284c7)"></span>`;
const sheet = (inner, top = 52) => `<div class="absolute inset-x-0 bottom-0 rounded-t-[30px] border-t border-white/15 bg-[#0d0d0f]/90 backdrop-blur-3xl overflow-hidden flex flex-col" style="top:${top}px;box-shadow:0 -10px 40px rgba(0,0,0,.5)">${inner}</div>`;
const phone = (inner, label, sub) => `<div style="width:${W}px"><div class="text-[11px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[11px] text-zinc-500 mb-2 leading-tight h-[30px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;

// A chosen video: a picture of a beach at sunset stands for its first frame.
const frame = (extra = '') => `background:linear-gradient(180deg,#fb923c 0%,#f472b6 38%,#7c3aed 62%,#1e1b4b 100%);${extra}`;
const sunAndSea = `<div class="absolute left-1/2 -translate-x-1/2 rounded-full" style="top:34%;width:34%;aspect-ratio:1;background:#fde68a;opacity:.85"></div><div class="absolute inset-x-0 bottom-0 h-[38%]" style="background:linear-gradient(180deg,#312e81,#0f172a)"></div>`;
const video = (w, h, { play = true, dur = '0:42', radius = 16, chips = true } = {}) => `<div class="relative overflow-hidden flex-shrink-0" style="width:${w}px;height:${h}px;border-radius:${radius}px;${frame()}">${sunAndSea}
  ${play ? `<div class="absolute inset-0 flex items-center justify-center"><span class="w-11 h-11 rounded-full bg-black/45 backdrop-blur flex items-center justify-center">${I('Play', 20, 2, 'fill-white ml-0.5')}</span></div>` : ''}
  ${dur ? `<span class="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md bg-black/60 text-[10px] font-bold">${dur}</span>` : ''}
  ${chips ? `<span class="absolute top-2 left-2 px-2 h-6 rounded-full bg-black/55 backdrop-blur text-[11px] font-bold flex items-center gap-1">${I('Plus', 11, 3)}ALT</span><span class="absolute top-2 right-2 w-6 h-6 rounded-full bg-black/55 backdrop-blur flex items-center justify-center">${I('X', 13, 2.5)}</span>` : ''}</div>`;

const caption = (text, ph = 'Add a caption…', size = 15) => text
  ? `<div class="text-[${size}px] leading-[1.45] text-white">${text}<span class="inline-block w-[1.5px] h-[16px] bg-blue-400 align-middle"></span></div>`
  : `<div class="text-[${size}px] leading-[1.45] text-white/35">${ph}</div>`;
const CAPTION = 'Last swim of the summer 🌅 <span class="text-blue-400">#beach</span>';
const ring = `<span class="flex items-center gap-1.5 text-[12px] text-zinc-500">284<svg width="20" height="20" viewBox="0 0 20 20"><circle cx="10" cy="10" r="8" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="2.5"/><circle cx="10" cy="10" r="8" fill="none" stroke="#3b82f6" stroke-width="2.5" stroke-dasharray="50.3" stroke-dashoffset="47" transform="rotate(-90 10 10)"/></svg></span>`;
const toolIcon = (n, cls = 'text-blue-400') => `<span class="${cls}">${I(n, 21, 2)}</span>`;
const tools = (icons = ['Image', 'ImagePlay', 'FaceSlightlySmiling']) => `<div class="mt-auto border-t border-white/10 px-4 py-2.5 flex items-center gap-4">${icons.map((n) => toolIcon(n)).join('')}<span class="h-6 px-2 rounded-full bg-white/5 border border-white/10 text-[11px] text-zinc-300 flex items-center gap-1">${I('Languages', 12)}English</span><span class="ml-auto">${ring}</span></div>`;
const bottom = (labels = false) => `<div class="border-t border-white/10 px-4 py-2.5 pb-4 flex items-center justify-between text-[12px]"><span class="flex items-center gap-1.5 text-blue-400 font-semibold">${I('Globe', 14)}Anyone can interact</span>${labels ? `<span class="flex items-center gap-1 text-zinc-300">${I('ShieldExclamationPoint', 14)}Labels</span>` : ''}</div>`;
const row = (cells, cls = '') => `<div class="flex items-center gap-3 px-3.5 h-[40px] ${cls}">${cells}</div>`;
const settingsRow = (icon, label, value) => row(`<span class="text-zinc-400">${I(icon, 17)}</span><span class="text-[13px] font-semibold flex-1">${label}</span><span class="text-[12px] text-zinc-500">${value}</span>${I('ChevronRight', 15, 2, 'text-zinc-600')}`);
const group = (rows) => `<div class="mx-4 rounded-2xl bg-white/5 border border-white/5 divide-y divide-white/5 overflow-hidden">${rows.join('')}</div>`;

// ── Today ────────────────────────────────────────────────────────────────────
const today0 = sheet(`${header()}<div class="flex gap-2.5 px-5 pt-3">${me()}<div class="pt-1.5">${caption('', "What's happening?", 16)}</div></div>${tools()}${bottom()}`);
const today1 = sheet(`${header(true)}<div class="flex gap-2.5 px-5 pt-3">${me()}<div class="pt-1.5 flex-1 min-w-0">${caption(CAPTION, '', 16)}<div class="mt-3">${video(180, 320, { radius: 14 })}</div></div></div>${tools()}${bottom(true)}`);

// ── A · Video slot on top ───────────────────────────────────────────────────
const slot = `<div class="mx-4 mt-1 rounded-[22px] border-2 border-dashed border-white/15 bg-white/[0.03] flex flex-col items-center justify-center gap-3" style="height:330px">
  <span class="w-14 h-14 rounded-full bg-blue-500/15 flex items-center justify-center text-blue-400">${I('Clapperboard', 28, 1.75)}</span>
  <div class="text-[16px] font-bold">Add a video</div><div class="text-[12px] text-zinc-500 -mt-2">Up to 3 minutes</div>
  <div class="flex gap-2 mt-1"><span class="h-9 px-4 rounded-full bg-blue-500 text-white text-[13px] font-bold flex items-center gap-1.5">${I('FolderOpen', 15)}Choose</span><span class="h-9 px-4 rounded-full bg-white/10 border border-white/15 text-white text-[13px] font-bold flex items-center gap-1.5">${I('Video', 15)}Record</span></div></div>`;
const a0 = sheet(`${header()}${slot}<div class="flex gap-2.5 px-5 pt-4">${me(30)}<div class="pt-1">${caption('', 'Add a caption…')}</div></div>
  <div class="mt-auto border-t border-white/10 px-4 py-2.5 flex items-center gap-2 text-[12px]"><span class="text-zinc-500 mr-1">Or</span><span class="h-7 px-2.5 rounded-full bg-white/5 border border-white/10 flex items-center gap-1">${I('Image', 13)}Photos</span><span class="h-7 px-2.5 rounded-full bg-white/5 border border-white/10 flex items-center gap-1">${I('ImagePlay', 13)}GIF</span><span class="h-7 px-2.5 rounded-full bg-white/5 border border-white/10 flex items-center gap-1">${I('TextAlignStart', 13)}Text</span></div>${bottom()}`);
const a1 = sheet(`${header(true)}<div class="mx-4 mt-1 flex justify-center rounded-[22px] bg-black/40" style="height:330px">${video(186, 330, { radius: 22 })}</div>
  <div class="flex gap-2.5 px-5 pt-4">${me(30)}<div class="pt-1 flex-1">${caption(CAPTION)}</div></div>${tools(['FaceSlightlySmiling'])}${bottom(true)}`);

// ── B · Choose first, then write (two steps) ────────────────────────────────
const big = (icon, title, sub, cls) => `<div class="mx-4 rounded-[22px] ${cls} p-4 flex items-center gap-3.5"><span class="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center">${I(icon, 24, 2)}</span><div><div class="text-[16px] font-bold">${title}</div><div class="text-[12px] text-white/70">${sub}</div></div></div>`;
const small = (icon, label) => `<div class="flex-1 rounded-2xl bg-white/5 border border-white/5 h-[74px] flex flex-col items-center justify-center gap-1.5 text-[12px] font-semibold text-zinc-200">${I(icon, 20, 2, 'text-zinc-300')}${label}</div>`;
const b0 = sheet(`<div class="relative flex items-center justify-between px-4 pt-4 pb-3"><span class="absolute top-0 left-1/2 -translate-x-1/2 pt-1.5"><span class="block w-9 h-1 rounded-full bg-white/25"></span></span><span class="${PILL} bg-red-500/15 border border-red-400/60 text-red-300">Cancel</span><span class="text-[15px] font-bold">New post</span><span class="${PILL} bg-white/10 border border-white/30 text-white">Drafts</span></div>
  <div class="flex flex-col gap-2.5 mt-2">${big('FolderOpen', 'Video from your phone', 'Opens your gallery · up to 3 min', 'bg-gradient-to-br from-blue-500 to-indigo-600')}${big('Video', 'Record a video', 'Opens the camera', 'bg-white/10 border border-white/10')}</div>
  <div class="px-5 pt-5 pb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500">Something else</div>
  <div class="flex gap-2.5 px-4">${small('Image', 'Photos')}${small('ImagePlay', 'GIF')}${small('TextAlignStart', 'Text')}</div>`);
const b1 = sheet(`${header(true)}<div class="flex gap-3 px-4 pt-1">${video(96, 170, { chips: false, play: false, radius: 14 })}<div class="flex-1 min-w-0 pt-1">${caption(CAPTION, '', 15)}</div></div>
  <div class="px-4 pt-2 pb-3 flex gap-2 text-[11px] font-bold"><span class="h-7 px-2.5 rounded-full bg-white/10 flex items-center gap-1">${I('RefreshCw', 12)}Change</span><span class="h-7 px-2.5 rounded-full bg-white/10 flex items-center gap-1">${I('Play', 12)}Preview</span></div>
  ${group([settingsRow('Type', 'Description (ALT)', 'Add'), settingsRow('Captions', 'Subtitles', 'None'), settingsRow('Languages', 'Language', 'English'), settingsRow('ShieldExclamationPoint', 'Labels', 'None'), settingsRow('Globe', 'Who can interact', 'Anyone')])}
  <div class="mt-auto border-t border-white/10 px-4 py-2.5 pb-4 flex items-center gap-4">${toolIcon('FaceSlightlySmiling')}<span class="ml-auto">${ring}</span></div>`);

// ── C · See it as in the feed ────────────────────────────────────────────────
const c0 = b0;
const c1 = `<div class="absolute inset-0" style="${frame()}">${sunAndSea}</div><div class="absolute inset-0" style="background:linear-gradient(180deg,rgba(0,0,0,.45),transparent 22%,transparent 55%,rgba(0,0,0,.75))"></div>
  <div class="absolute top-4 inset-x-4 flex items-center justify-between"><span class="w-9 h-9 rounded-full bg-black/40 backdrop-blur flex items-center justify-center">${I('ChevronLeft', 20)}</span><span class="px-3 h-7 rounded-full bg-black/40 backdrop-blur text-[11px] font-bold flex items-center">Preview · as in the feed</span><span class="w-9 h-9 rounded-full bg-black/40 backdrop-blur flex items-center justify-center">${I('Volume2', 17)}</span></div>
  <div class="absolute right-3 top-[200px] flex flex-col gap-3">${['Type', 'Captions', 'Scissors'].map((n, i) => `<div class="flex flex-col items-center gap-0.5"><span class="w-10 h-10 rounded-full bg-black/40 backdrop-blur border border-white/10 flex items-center justify-center">${I(n, 18)}</span><span class="text-[9px] font-bold">${['ALT', 'Subtitles', 'Trim'][i]}</span></div>`).join('')}</div>
  <div class="absolute left-4 right-16 bottom-[118px]"><div class="flex items-center gap-2 mb-1.5">${me(26)}<span class="text-[13px] font-bold">You</span></div>${caption(CAPTION, '', 14)}</div>
  <div class="absolute inset-x-3 bottom-[62px] h-[3px] rounded-full bg-white/25"><div class="h-full w-[35%] rounded-full bg-white"></div></div>
  <div class="absolute inset-x-0 bottom-0 px-4 pb-4 pt-2 flex items-center gap-2"><span class="flex-1 h-10 rounded-full bg-black/40 backdrop-blur border border-white/15 flex items-center gap-2 px-3 text-[12px] text-zinc-300">${I('Settings2', 15)}Anyone · English</span><span class="${PILL} h-10 bg-white text-black">Post</span></div>`;

// ── D · Today's composer, media first ───────────────────────────────────────
const tile = (icon, label, cls) => `<div class="flex-1 h-[86px] rounded-2xl ${cls} flex flex-col items-center justify-center gap-1.5 text-[12px] font-bold">${I(icon, 22, 2)}${label}</div>`;
const d0 = sheet(`${header()}<div class="flex gap-2.5 px-5 pt-3">${me()}<div class="pt-1.5">${caption('', "What's happening?", 16)}</div></div>
  <div class="flex gap-2 px-4 mt-5">${tile('Clapperboard', 'Video', 'bg-gradient-to-br from-blue-500 to-indigo-600 flex-[1.6]')}${tile('Video', 'Record', 'bg-white/10 border border-white/10')}${tile('Image', 'Photos', 'bg-white/5 border border-white/5 text-zinc-300')}${tile('ImagePlay', 'GIF', 'bg-white/5 border border-white/5 text-zinc-300')}</div>
  ${tools(['FaceSlightlySmiling'])}${bottom()}`);
const d1 = today1;

const note = (t) => `<div class="text-[13px] text-zinc-400 max-w-[1300px] mt-1 mb-5 leading-snug">${t}</div>`;
const title = (t) => `<div class="text-[18px] font-black mt-4">${t}</div>`;
const pair = (xs) => `<div class="flex gap-5 mb-6">${xs.join('')}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1340px]"><div class="text-[26px] font-black">New post · round 5 · built around the video</div>
${note('Each option: left, the sheet as it opens from the dock’s “+”; right, after choosing a video. “Choose” always opens the phone’s own gallery (a web app can’t show the gallery inside itself); “Record” opens the camera. Bluesky allows 1 video of up to 3 minutes per post, with a description (ALT) and subtitle files. Photos, GIFs and text-only posts stay possible in every option.')}
<div class="flex gap-10">
 <div>${title('Today')}${note('A small picture button among the tools; the video appears under the text.')}${pair([phone(today0, 'Opens', 'Text first; media is one of three small icons'), phone(today1, 'Video chosen', 'The video under the text, ALT and ✕ on it')])}</div>
 <div>${title('A · A video slot on top')}${note('The top half is a big empty video frame with Choose / Record; the caption goes under it.')}${pair([phone(a0, 'Opens', 'Photos, GIF and text-only as small chips at the bottom'), phone(a1, 'Video chosen', 'The video plays in the slot; the caption under it')])}</div>
</div>
<div class="flex gap-10">
 <div>${title('B · Choose first, then write')}${note('Two steps, like TikTok or Instagram: first what to post, then a details screen.')}${pair([phone(b0, 'Step 1 · Opens', 'Two big buttons for video; photos, GIF, text below'), phone(b1, 'Step 2 · Video chosen', 'Small video left, caption right, every option as a row (ALT, subtitles, language, labels, who can interact)')])}</div>
 <div>${title('C · See it as in the feed')}${note('Step 1 like B; then the video fills the screen exactly as it will look in SkyReels, with the caption on top.')}${pair([phone(c0, 'Step 1 · Opens', 'The same chooser as B'), phone(c1, 'Step 2 · Video chosen', 'Full-screen preview; tools on the right like the post buttons; options in one bar')])}</div>
</div>
<div class="flex gap-10">
 <div>${title('D · Today, with big media buttons')}${note('The smallest change: today’s composer, with a row of big buttons under the text; Video the widest.')}${pair([phone(d0, 'Opens', 'Video · Record · Photos · GIF as big tiles; they go away once something is chosen'), phone(d1, 'Video chosen', 'The same as today')])}</div>
</div>
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.5 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'video-1.png'), fullPage: true });
  await browser.close();
})();
