// Post composer, round 2 (owner 2026-12-10): the main screen after round 1's feedback.
// Grabber instead of the expand button; Drafts next to Post; thread "+" under the avatar;
// "Labels" on the bottom line, right; emoji drawer with fixed categories.
// Run: node docs/history/design/composer/round2.cjs → options-2.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const W = 300, H = 640;
const PH = ['linear-gradient(160deg,#7c2d12,#fb923c 55%,#fde68a)', 'linear-gradient(170deg,#082f49,#0ea5e9 60%,#e0f2fe)', 'linear-gradient(140deg,#052e16,#16a34a 55%,#d9f99d)', 'linear-gradient(130deg,#4c1d95,#db2777 50%,#facc15)', 'linear-gradient(150deg,#1e1b4b,#6366f1 60%,#c7d2fe)'];
const AV = 36;
const me = `<span class="rounded-full flex-shrink-0 border-2 border-white/10" style="width:${AV}px;height:${AV}px;background:radial-gradient(circle at 35% 30%,#bae6fd,#0284c7)"></span>`;
const behind = `<div class="absolute inset-0" style="background:linear-gradient(180deg,#134e4a,#0f766e 40%,#042f2e)"></div><div class="absolute w-[260px] h-[260px] rounded-full right-[-60px] top-[120px]" style="background:#5eead4;opacity:.7"></div><div class="absolute inset-0 backdrop-blur-[2px] bg-black/30"></div>`;
const grabber = `<div class="flex justify-center pt-2.5 pb-1 flex-shrink-0"><span class="w-10 h-1.5 rounded-full bg-white/30"></span></div>`;
const sheet = (inner, top = 70) => `<div class="absolute inset-x-0 bottom-0 ${top ? 'rounded-t-[30px] border-t border-white/15' : ''} bg-[#0c1514]/85 backdrop-blur-3xl overflow-hidden flex flex-col" style="top:${top}px;box-shadow:0 -10px 40px rgba(0,0,0,.5)">${grabber}${inner}</div>`;
const header = (right = 'Post', on = true) => `<div class="flex items-center justify-between px-4 h-[44px] border-b border-white/10 flex-shrink-0"><span class="text-[13px] text-white/70 font-medium">Cancel</span>
  <div class="flex items-center gap-2"><span class="h-8 px-3 rounded-full bg-white/10 border border-white/10 text-[11.5px] font-bold flex items-center gap-1.5">${I('FileText', 13)}Drafts</span><span class="h-8 px-4 rounded-full ${on ? 'bg-white text-black' : 'bg-white/20 text-white/40'} text-[12px] font-bold flex items-center">${right}</span></div></div>`;
const ring = (n, max = 300) => {
  const left = max - n, p = Math.min(n / max, 1), c = left < 0 ? '#ef4444' : left <= 20 ? '#f59e0b' : '#60a5fa';
  return `<span class="flex items-center gap-1.5">${left <= 20 ? `<span class="text-[11px] font-bold" style="color:${c}">${left}</span>` : ''}<svg width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="8.5" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="2.5"/><circle cx="11" cy="11" r="8.5" fill="none" stroke="${c}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="${53.4 * p} 60" transform="rotate(-90 11 11)"/></svg></span>`;
};
// labels: null = hidden (no media), '' = none chosen, 'Graphic media' = chosen
const tools = (n, { active = '', labels = null } = {}) => `<div class="flex items-center gap-1 px-3 h-[46px] border-t border-white/10 flex-shrink-0">
  <span class="w-8 h-8 rounded-lg flex items-center justify-center text-blue-400">${I('Image', 20)}</span>
  <span class="h-8 px-1.5 rounded-lg flex items-center"><span class="text-[10px] font-black border-2 border-emerald-400 text-emerald-400 rounded-[5px] px-[3px] leading-[13px]">GIF</span></span>
  <span class="w-8 h-8 rounded-lg ${active === 'emoji' ? 'bg-yellow-500/20' : ''} flex items-center justify-center text-yellow-400">${I('Smile', 20)}</span>
  <span class="flex-1"></span><span class="h-7 px-2 rounded-full bg-white/[0.06] border border-white/10 text-[10.5px] font-bold text-zinc-300 flex items-center gap-1">${I('Languages', 12)}English</span><span class="ml-1.5">${ring(n)}</span></div>
  <div class="flex items-center justify-between px-3 h-[44px] border-t border-white/5 flex-shrink-0"><span class="h-7 px-2.5 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-[10.5px] font-bold flex items-center gap-1.5 whitespace-nowrap">${I('Globe', 12)}Anyone can interact${I('ChevronRight', 11)}</span>
  ${labels === null ? '' : `<span class="h-7 px-2.5 rounded-full border ${labels ? 'bg-orange-500/15 border-orange-400/40 text-orange-300' : 'bg-white/[0.06] border-white/10 text-zinc-300'} text-[10.5px] font-bold flex items-center gap-1.5 whitespace-nowrap">${I('ShieldAlert', 12)}${labels || 'Labels'}</span>`}</div>`;
const text = (t) => `<div class="text-[15px] leading-[21px] text-white pt-1.5">${t}</div>`;
const hashtag = (t) => `<span class="text-blue-400">${t}</span>`;
const caret = `<span class="inline-block w-[1.5px] h-[16px] bg-blue-400 align-middle"></span>`;
const line = '<span class="flex-1 w-[2px] bg-white/15 my-1.5 rounded-full"></span>';
const post = (body, { dim = false } = {}) => `<div class="flex gap-2.5 ${dim ? 'opacity-50' : ''}"><div class="flex flex-col items-center">${me}${line}</div><div class="flex-1 min-w-0 pb-4">${body}</div></div>`;
// The thread "+": same size as the avatar, under it, at the end of the line.
const plus = `<div class="flex gap-2.5 items-center"><span class="rounded-full flex-shrink-0 bg-white/10 border border-white/20 flex items-center justify-center text-white/80" style="width:${AV}px;height:${AV}px">${I('Plus', 18, 2.5)}</span></div>`;
const chip = (inner, cls = '') => `<span class="h-6 px-2 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[9.5px] font-black flex items-center gap-1 ${cls}">${inner}</span>`;
const media = (bg, { alt = false, h = 150 } = {}) => `<span class="relative block rounded-2xl overflow-hidden border border-white/10" style="background:${bg};height:${h}px">
  <span class="absolute top-1.5 left-1.5">${chip(alt ? `${I('Check', 10, 3)}ALT` : `${I('Plus', 10, 3)}ALT`, alt ? 'text-emerald-300' : '')}</span>
  <span class="absolute top-1.5 right-1.5 flex gap-1"><span class="w-6 h-6 rounded-full bg-black/65 border border-white/15 flex items-center justify-center">${I('Crop', 11)}</span><span class="w-6 h-6 rounded-full bg-black/65 border border-white/15 flex items-center justify-center">${I('X', 11, 2.5)}</span></span></span>`;
const body = (html) => `<div class="flex-1 overflow-hidden px-3.5 pt-3">${html}</div>`;
const phone = (inner, label, sub = '') => `<div style="width:${W}px"><div class="text-[10.5px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[10.5px] text-zinc-500 mb-2 leading-tight h-[42px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;

const s1 = sheet(`${header()}${body(post(text(`Morning fog over the harbour, shot on the way to work ${hashtag('#photography')}${caret}`)) + plus)}${tools(68)}`);
const s2 = sheet(`${header()}${body(post(`${text('Two from this morning 🌅')}<div class="mt-2 grid grid-cols-2 gap-1.5">${media(PH[0], { alt: true })}${media(PH[1])}</div>`) + plus)}${tools(24, { labels: '' })}`);
const s3 = sheet(`${header('Post all')}${body(`${post(`${text('A short thread on shooting in fog 🧵')}<div class="mt-2">${media(PH[4], { alt: true, h: 110 })}</div>`, { dim: true })}${post(text('1. Expose for the highlights, fog fools the meter.'), { dim: true })}${post(text(`2. Look for one strong shape close to you${caret}`))}${plus}`)}${tools(41, { labels: 'Graphic media' })}`);
const s4 = sheet(`${header()}${body(post(`${text(`Golden hour from the pier ${hashtag('#sunset')}${caret}`)}<div class="mt-2">${media(PH[3], { alt: true, h: 230 })}</div>`) + plus)}${tools(36, { labels: 'Suggestive' })}`, 0);
// Emoji: today's drawer + a fixed row of categories under the search.
const cats = [['Clock', 'Recent'], ['Smile', 'Smileys'], ['Hand', 'People'], ['PawPrint', 'Animals'], ['Apple', 'Food'], ['Plane', 'Travel'], ['Volleyball', 'Activities'], ['Lightbulb', 'Objects'], ['Heart', 'Symbols'], ['Flag', 'Flags']];
const em = ['😂', '❤️', '🔥', '😍', '🙏', '✨', '🥹', '👍', '🎉', '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '🥲', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🥸', '🤩', '🥳', '😏', '😒', '😞', '😔'];
const grid = (xs) => `<div class="grid grid-cols-9 gap-0.5 px-2 py-1 text-[22px] leading-none">${xs.map((e) => `<span class="aspect-square flex items-center justify-center">${e}</span>`).join('')}</div>`;
const lab = (t) => `<div class="text-[10px] font-bold text-gray-300/70 uppercase tracking-widest px-4 py-1.5 border-b border-white/[0.06]">${t}</div>`;
const s5 = sheet(`${header()}${body(post(text(`Morning fog over the harbour 🌅${caret}`)) + plus)}${tools(31, { active: 'emoji' })}`) + `<div class="absolute inset-0 bg-black/60"></div>
  <div class="absolute inset-x-0 bottom-0 h-[400px] rounded-t-[35px] bg-zinc-900 border-t border-white/20 overflow-hidden flex flex-col">
  <div class="flex justify-center pt-3 pb-2"><span class="w-12 h-1.5 rounded-full bg-white/30"></span></div>
  <div class="px-4 pb-2.5"><div class="h-9 rounded-2xl bg-white/[0.07] border border-white/10 flex items-center gap-2 px-3 text-[13px] text-gray-500">${I('Search', 15)}Search emojis...</div></div>
  <div class="flex justify-between px-3 border-b border-white/[0.08]">${cats.map(([n], i) => `<span class="relative w-[26px] h-[34px] flex items-center justify-center ${i === 1 ? 'text-white' : 'text-zinc-500'}">${I(n, 17)}${i === 1 ? '<span class="absolute bottom-0 inset-x-1 h-[2.5px] rounded-full bg-yellow-400"></span>' : ''}</span>`).join('')}</div>
  <div class="flex-1 overflow-hidden">${lab('Recent')}${grid(em.slice(0, 9))}${lab('Smileys &amp; Emotion')}${grid(em.slice(9))}</div></div>`;

const note = (t) => `<div class="text-[12.5px] text-zinc-400 leading-relaxed max-w-[1250px]">${t}</div>`;
const row = (xs) => `<div class="flex gap-6 mt-4 items-start">${xs.join('')}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1340px]"><div class="text-[26px] font-black">New post · round 2 · the main screen</div>
${note('No expand button: a grabber line on top (drag up = full screen, drag down = close). “Drafts” right next to “Post”. The thread “+” is a see-through circle the size of your picture, under it at the end of the thread line. “Labels” on the bottom line, right, and only when the post has a picture or video (Bluesky’s labels are for media); once chosen it shows the label in orange.')}
${row([phone(s1, 'Text', 'The line from your picture ends in the “+” for the next post'), phone(s2, 'Pictures', '“Labels” appears on the right of the bottom line'), phone(s3, 'Thread', 'Earlier posts dimmed, the line runs through all of them to the “+”'), phone(s4, 'Dragged up', 'Full screen: the same, with more room')])}
${row([phone(s5, 'Emoji', 'Today’s emoji drawer + a fixed row of categories under the search: tap one to jump there; the lit one follows the scroll. “Recent” first')])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-2.png'), fullPage: true });
  await browser.close();
})();
