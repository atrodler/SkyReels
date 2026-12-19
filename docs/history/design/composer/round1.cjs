// Post composer, round 1 (owner 2026-12-10): everything Bluesky's composer does, in SkyReels' look.
// Run: node docs/history/design/composer/round1.cjs → options-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, size = 20, sw = 2, cls = '') => S.renderToStaticMarkup(R.createElement(icons[n], { size, strokeWidth: sw, className: cls }));

const W = 300, H = 640;
const PH = ['linear-gradient(160deg,#7c2d12,#fb923c 55%,#fde68a)', 'linear-gradient(170deg,#082f49,#0ea5e9 60%,#e0f2fe)', 'linear-gradient(140deg,#052e16,#16a34a 55%,#d9f99d)', 'linear-gradient(130deg,#4c1d95,#db2777 50%,#facc15)', 'linear-gradient(150deg,#1e1b4b,#6366f1 60%,#c7d2fe)', 'linear-gradient(200deg,#3f0d12,#e11d48 50%,#fda4af)'];
const me = `<span class="w-9 h-9 rounded-full flex-shrink-0 border-2 border-white/10" style="background:radial-gradient(circle at 35% 30%,#bae6fd,#0284c7)"></span>`;
// The feed behind the drawer (blurred), as today.
const behind = `<div class="absolute inset-0" style="background:linear-gradient(180deg,#134e4a,#0f766e 40%,#042f2e)"></div><div class="absolute w-[260px] h-[260px] rounded-full right-[-60px] top-[120px]" style="background:#5eead4;opacity:.7"></div><div class="absolute inset-0 backdrop-blur-[2px] bg-black/30"></div>`;
const sheet = (inner, top = 70) => `<div class="absolute inset-x-0 bottom-0 rounded-t-[30px] border-t border-white/15 bg-[#0c1514]/85 backdrop-blur-3xl overflow-hidden flex flex-col" style="top:${top}px;box-shadow:0 -10px 40px rgba(0,0,0,.5)">${inner}</div>`;
const header = (right = 'Post', { drafts = true, on = true } = {}) => `<div class="flex items-center justify-between px-4 h-[52px] border-b border-white/10 flex-shrink-0"><span class="text-[13px] text-white/70 font-medium">Cancel</span>
  <div class="flex items-center gap-1.5">${drafts ? `<span class="h-7 px-2.5 rounded-full bg-white/10 border border-white/10 text-[11px] font-bold flex items-center gap-1">${I('FileText', 12)}Drafts</span>` : ''}<span class="w-7 h-7 rounded-full bg-white/10 border border-white/10 flex items-center justify-center">${I('ChevronUp', 14)}</span></div>
  <span class="h-8 px-4 rounded-full ${on ? 'bg-white text-black' : 'bg-white/20 text-white/40'} text-[12px] font-bold flex items-center">${right}</span></div>`;
// The character ring: 300 graphemes per post.
const ring = (n, max = 300) => {
  const left = max - n, p = Math.min(n / max, 1), c = left < 0 ? '#ef4444' : left <= 20 ? '#f59e0b' : '#60a5fa';
  return `<span class="flex items-center gap-1.5">${left <= 20 ? `<span class="text-[11px] font-bold" style="color:${c}">${left}</span>` : ''}<svg width="22" height="22" viewBox="0 0 22 22"><circle cx="11" cy="11" r="8.5" fill="none" stroke="rgba(255,255,255,.15)" stroke-width="2.5"/><circle cx="11" cy="11" r="8.5" fill="none" stroke="${c}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="${53.4 * p} 60" transform="rotate(-90 11 11)"/></svg></span>`;
};
// Bottom bar: media, GIF, emoji · language · counter; then who can interact.
const tools = (n, { lang = 'English', active = '' } = {}) => `<div class="flex items-center gap-1 px-3 h-[46px] border-t border-white/10 flex-shrink-0">
  ${[['Image', 'text-blue-400', 'media'], ['gif', 'text-emerald-400', 'gif'], ['Smile', 'text-yellow-400', 'emoji']].map(([n2, c, k]) => n2 === 'gif' ? `<span class="h-8 px-1.5 rounded-lg ${active === k ? 'bg-white/10' : ''} flex items-center"><span class="text-[10px] font-black border-2 border-emerald-400 text-emerald-400 rounded-[5px] px-[3px] leading-[13px]">GIF</span></span>` : `<span class="w-8 h-8 rounded-lg ${active === k ? 'bg-white/10' : ''} flex items-center justify-center ${c}">${I(n2, 20)}</span>`).join('')}
  <span class="flex-1"></span><span class="h-7 px-2 rounded-full bg-white/[0.06] border border-white/10 text-[10.5px] font-bold text-zinc-300 flex items-center gap-1">${I('Languages', 12)}${lang}</span><span class="ml-1.5">${ring(n)}</span></div>
  <div class="flex items-center px-3 h-[44px] border-t border-white/5 flex-shrink-0"><span class="h-7 px-2.5 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-[10.5px] font-bold flex items-center gap-1.5">${I('Globe', 12)}Anyone can interact${I('ChevronRight', 11)}</span></div>`;
const text = (t) => `<div class="text-[15px] leading-[21px] text-white">${t}</div>`;
const hashtag = (t) => `<span class="text-blue-400">${t}</span>`;
const caret = `<span class="inline-block w-[1.5px] h-[16px] bg-blue-400 align-middle"></span>`;
const post = (body, { line = false, plus = false, dim = false } = {}) => `<div class="flex gap-2.5 ${dim ? 'opacity-50' : ''}"><div class="flex flex-col items-center">${me}${line ? '<span class="flex-1 w-[2px] bg-white/15 mt-1.5 rounded-full"></span>' : ''}</div><div class="flex-1 min-w-0 pb-3">${body}${plus ? `<div class="mt-2 flex"><span class="h-7 px-2.5 rounded-full bg-white/[0.06] border border-white/10 text-[10.5px] font-bold text-zinc-300 flex items-center gap-1">${I('Plus', 12)}Add to thread</span></div>` : ''}</div></div>`;
// A picture in the post: +ALT, crop (edit), remove.
const chip = (inner, cls = '') => `<span class="h-6 px-2 rounded-full bg-black/65 backdrop-blur-md border border-white/15 text-[9.5px] font-black flex items-center gap-1 ${cls}">${inner}</span>`;
const media = (bg, { alt = false, h = 150, w = '100%' } = {}) => `<span class="relative block rounded-2xl overflow-hidden border border-white/10" style="background:${bg};height:${h}px;width:${w}">
  <span class="absolute top-1.5 left-1.5">${chip(alt ? `${I('Check', 10, 3)}ALT` : `${I('Plus', 10, 3)}ALT`, alt ? 'text-emerald-300' : '')}</span>
  <span class="absolute top-1.5 right-1.5 flex gap-1"><span class="w-6 h-6 rounded-full bg-black/65 border border-white/15 flex items-center justify-center">${I('Crop', 11)}</span><span class="w-6 h-6 rounded-full bg-black/65 border border-white/15 flex items-center justify-center">${I('X', 11, 2.5)}</span></span></span>`;
const cwButton = (set) => `<div class="mt-2 flex"><span class="h-7 px-2.5 rounded-full ${set ? 'bg-orange-500/15 border-orange-400/40 text-orange-300' : 'bg-white/[0.06] border-white/10 text-zinc-300'} border text-[10.5px] font-bold flex items-center gap-1.5">${I('ShieldAlert', 12)}${set ? 'Graphic media' : 'Add a content warning'}</span></div>`;

const phone = (inner, label, sub = '') => `<div style="width:${W}px"><div class="text-[10.5px] font-black uppercase tracking-widest text-zinc-300 mb-0.5">${label}</div><div class="text-[10.5px] text-zinc-500 mb-2 leading-tight h-[42px]">${sub}</div>
  <div class="relative rounded-[30px] overflow-hidden bg-black border border-white/10 text-white" style="width:${W}px;height:${H}px">${behind}${inner}</div></div>`;
const body = (html) => `<div class="flex-1 overflow-hidden px-3.5 pt-3">${html}</div>`;
// A smaller sheet over the composer (dim behind).
const over = (inner, top = 150, title = '') => `<div class="absolute inset-0 bg-black/55"></div><div class="absolute inset-x-0 bottom-0 rounded-t-[28px] border-t border-white/15 bg-[#0a0a0a]/90 backdrop-blur-3xl overflow-hidden flex flex-col" style="top:${top}px"><div class="flex justify-center pt-2"><span class="w-9 h-1 rounded-full bg-white/20"></span></div>${title ? `<div class="px-4 pt-2 text-[15px] font-black">${title}</div>` : ''}${inner}</div>`;
const composerBehind = (n = 40) => sheet(`${header()}${body(post(text('Morning fog over the harbour ' + hashtag('#photography'))))}${tools(n)}`);

// 1 · Text only
const s1 = sheet(`${header()}${body(post(text(`Morning fog over the harbour, shot on the way to work ${hashtag('#photography')}${caret}`), { plus: true }))}${tools(68)}`);
// 2 · With 2 pictures
const s2 = sheet(`${header()}${body(post(`${text('Two from this morning 🌅')}<div class="mt-2 grid grid-cols-2 gap-1.5">${media(PH[0], { alt: true })}${media(PH[1])}</div>${cwButton(false)}`, { plus: true }))}${tools(24)}`);
// 3 · Alt text
const s3 = composerBehind() + over(`<div class="px-4 pt-3 flex-1 flex flex-col gap-3"><div class="flex gap-3 items-start"><span class="w-[86px] h-[86px] rounded-xl flex-shrink-0 border border-white/10" style="background:${PH[1]}"></span>
  <div class="flex-1 rounded-xl bg-blue-500/10 border border-blue-400/25 p-2.5 text-[10.5px] leading-[14px] text-blue-100 flex gap-1.5">${I('CircleAlert', 14, 2, 'text-blue-300 flex-shrink-0 mt-px')}<span>Alt text describes images for blind and low-vision users, and helps give context to everyone.</span></div></div>
  <div class="rounded-xl bg-white/[0.05] border border-white/10 p-3 h-[150px] text-[13px] leading-[18px] text-white">Fishing boats in thick morning fog at the harbour, only their outlines visible against a pale sky.${caret}</div>
  <div class="flex justify-between text-[10.5px] text-zinc-500"><span>Shown to screen readers and when tapping ALT</span><span>94 / 2000</span></div>
  <span class="mt-auto mb-6 h-11 rounded-full bg-white text-black text-[13px] font-bold flex items-center justify-center">Save</span></div>`, 130, 'Add alt text');
// 4 · Crop
const s4 = composerBehind() + `<div class="absolute inset-0 bg-black flex flex-col"><div class="flex items-center justify-between px-4 h-[52px]"><span class="text-[13px] text-white/70">Cancel</span><span class="text-[13px] font-black">Edit image</span><span class="h-8 px-4 rounded-full bg-white text-black text-[12px] font-bold flex items-center">Done</span></div>
  <div class="flex-1 relative mx-4 my-3 rounded-xl overflow-hidden" style="background:${PH[0]}"><div class="absolute inset-0 bg-black/50"></div>
  <div class="absolute left-[12%] right-[12%] top-[14%] bottom-[22%] border-2 border-white" style="background:${PH[0]};background-size:400% 300%;box-shadow:0 0 0 2000px rgba(0,0,0,.0)"><div class="absolute inset-0 grid grid-cols-3 grid-rows-3">${'<span class="border border-white/25"></span>'.repeat(9)}</div>
  ${['-top-1 -left-1', '-top-1 -right-1', '-bottom-1 -left-1', '-bottom-1 -right-1'].map((p) => `<span class="absolute ${p} w-4 h-4 border-white" style="border-width:${p.includes('top') ? '4px' : '0'} ${p.includes('right') ? '4px' : '0'} ${p.includes('bottom') ? '4px' : '0'} ${p.includes('left') ? '4px' : '0'}"></span>`).join('')}</div></div>
  <div class="flex justify-center gap-1.5 pb-3">${['Free', '1:1', '4:5', '3:4', '16:9'].map((t, i) => `<span class="h-8 px-3 rounded-full text-[11px] font-bold flex items-center ${i === 2 ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'}">${t}</span>`).join('')}</div>
  <div class="flex justify-center gap-6 pb-6 text-zinc-300">${I('RotateCcw', 20)}${I('FlipHorizontal2', 20)}</div></div>`;
// 5 · Content warning
const opt = (t, d, on) => `<div class="flex items-center gap-3 px-3 py-2.5"><span class="w-5 h-5 rounded-full border-2 ${on ? 'border-orange-400' : 'border-zinc-600'} flex items-center justify-center flex-shrink-0">${on ? '<span class="w-2.5 h-2.5 rounded-full bg-orange-400"></span>' : ''}</span><div><div class="text-[12.5px] font-bold">${t}</div><div class="text-[10.5px] text-zinc-500 leading-tight">${d}</div></div></div>`;
const s5 = composerBehind() + over(`<div class="px-4 pt-1 text-[11.5px] text-zinc-400 leading-snug">Please add any content warning labels that are applicable for the media you are posting.</div>
  <div class="px-4 pt-3 text-[10px] font-black text-white/35 uppercase tracking-[0.18em]">Adult content</div>
  <div class="mx-4 mt-1.5 rounded-xl bg-white/[0.05] border border-white/10 divide-y divide-white/5">${opt('Suggestive', 'Pictures meant for adults', false)}${opt('Nudity', 'Artistic or non-erotic nudity', false)}${opt('Adult', 'Sexual activity or erotic nudity', false)}</div>
  <div class="px-4 pt-3 text-[10px] font-black text-white/35 uppercase tracking-[0.18em]">Other</div>
  <div class="mx-4 mt-1.5 rounded-xl bg-white/[0.05] border border-white/10">${opt('Graphic media', 'Violence, blood or injury', true)}</div>
  <div class="mt-auto mb-6 mx-4 flex gap-2"><span class="flex-1 h-11 rounded-full bg-white/10 text-[13px] font-bold flex items-center justify-center">Clear</span><span class="flex-1 h-11 rounded-full bg-white text-black text-[13px] font-bold flex items-center justify-center">Done</span></div>`, 140, 'Add a content warning');
// 6 · GIFs (Klipy)
const cats = ['Trending', 'Happy', 'LOL', 'Love', 'Sad', 'Wow', 'Angry', 'Yes', 'No', 'Thanks'];
const s6 = composerBehind() + over(`<div class="px-4 pt-2"><div class="h-10 rounded-full bg-white/[0.06] border border-white/10 flex items-center gap-2 px-3 text-[12.5px] text-zinc-500">${I('Search', 15)}Search Klipy</div></div>
  <div class="flex gap-1.5 px-4 pt-2.5 overflow-hidden">${cats.map((c, i) => `<span class="h-7 px-3 rounded-full flex-shrink-0 text-[11px] font-bold flex items-center ${i === 0 ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'}">${c}</span>`).join('')}</div>
  <div class="px-4 pt-3 grid grid-cols-2 gap-1.5 flex-1 overflow-hidden">${[0, 1, 2, 3, 4, 5, 0, 2].map((p, i) => `<span class="rounded-xl relative overflow-hidden" style="background:${PH[p]};height:${[96, 130, 120, 84, 110, 96, 130, 90][i]}px">${i === 0 ? `<span class="absolute bottom-1 left-1">${chip('GIF')}</span>` : ''}</span>`).join('')}</div>
  <div class="text-center text-[9.5px] text-zinc-500 py-2">Powered by KLIPY</div>`, 110, 'Choose a GIF');
// 7 · Thread
const s7 = sheet(`${header('Post all')}${body(`${post(`${text('A short thread on shooting in fog 🧵')}<div class="mt-2">${media(PH[4], { alt: true, h: 110 })}</div>`, { line: true })}${post(text('1. Expose for the highlights, fog fools the meter.'), { line: true, dim: true })}${post(text(`2. Look for one strong shape close to you${caret}`), { plus: true })}`)}<div class="px-3.5 pb-1 text-[10px] text-zinc-500 flex justify-between"><span>3 posts · posted together, in order</span><span>2/3</span></div>${tools(41)}`);
// 8 · Interaction settings
const radio = (t, on) => `<span class="flex-1 h-10 rounded-xl border ${on ? 'bg-blue-600/25 border-blue-500' : 'bg-white/5 border-white/10'} flex items-center justify-center gap-2 text-[12px] font-bold"><span class="w-3.5 h-3.5 rounded-full border ${on ? 'border-blue-400 bg-blue-500' : 'border-zinc-500'}"></span>${t}</span>`;
const check = (t, on) => `<div class="flex items-center gap-3 px-3 py-2.5"><span class="w-4 h-4 rounded ${on ? 'bg-blue-500 border-blue-500' : 'border border-zinc-500'} flex items-center justify-center">${on ? I('Check', 11, 3) : ''}</span><span class="text-[12px] ${on ? 'text-white font-semibold' : 'text-zinc-400'}">${t}</span></div>`;
const s8 = composerBehind() + over(`<div class="px-4 pt-2 text-[10px] font-black text-white/35 uppercase tracking-[0.18em]">Who can reply</div>
  <div class="px-4 pt-1.5 flex gap-2">${radio('Anyone', false)}${radio('Nobody', false)}</div>
  <div class="px-4 pt-2 text-[10.5px] text-zinc-500">Or combine these:</div>
  <div class="mx-4 mt-1.5 rounded-xl bg-white/[0.05] border border-white/10 divide-y divide-white/5">${check('Your followers', true)}${check('People you follow', false)}${check('People you mention', true)}<div class="flex items-center justify-between px-3 py-2.5"><span class="flex items-center gap-3"><span class="w-4 h-4 rounded bg-blue-500 flex items-center justify-center">${I('Check', 11, 3)}</span><span class="text-[12px] font-semibold">From a list: <span class="text-blue-300">Photo friends</span></span></span>${I('ChevronDown', 14, 2, 'text-zinc-500')}</div></div>
  <div class="mx-4 mt-3 rounded-xl bg-blue-900/20 border border-blue-500/30 px-3 py-2.5 flex items-center justify-between"><span class="flex items-center gap-2 text-[12px] font-bold">${I('Quote', 14)}Allow quote posts</span><span class="w-10 h-6 rounded-full bg-blue-500 relative"><span class="absolute top-1 left-5 w-4 h-4 rounded-full bg-white"></span></span></div>
  <div class="mx-4 mt-3 flex items-center gap-2 text-[11.5px] text-zinc-300"><span class="w-4 h-4 rounded border border-zinc-500"></span>Use these settings for my next posts</div>
  <span class="mt-auto mb-6 mx-4 h-11 rounded-full bg-white text-black text-[13px] font-bold flex items-center justify-center">Save</span>`, 120, 'Post interaction settings');
// 9 · Language
const lrow = (t, n, on) => `<div class="flex items-center justify-between px-3 py-2.5"><span><span class="text-[12.5px] font-bold">${t}</span> <span class="text-[11px] text-zinc-500">${n}</span></span>${on ? `<span class="w-5 h-5 rounded-full bg-blue-500 flex items-center justify-center">${I('Check', 12, 3)}</span>` : '<span class="w-5 h-5 rounded-full border-2 border-zinc-600"></span>'}</div>`;
const s9 = composerBehind() + over(`<div class="px-4 pt-1 text-[11.5px] text-zinc-400">Which languages is this post in? Up to 3. It helps people who filter their feeds by language.</div>
  <div class="px-4 pt-2.5"><div class="h-10 rounded-full bg-white/[0.06] border border-white/10 flex items-center gap-2 px-3 text-[12.5px] text-zinc-500">${I('Search', 15)}Search languages</div></div>
  <div class="px-4 pt-3 text-[10px] font-black text-white/35 uppercase tracking-[0.18em]">Recent</div>
  <div class="mx-4 mt-1.5 rounded-xl bg-white/[0.05] border border-white/10 divide-y divide-white/5">${lrow('English', 'EN', true)}${lrow('Español', 'ES', true)}</div>
  <div class="px-4 pt-3 text-[10px] font-black text-white/35 uppercase tracking-[0.18em]">All languages</div>
  <div class="mx-4 mt-1.5 rounded-xl bg-white/[0.05] border border-white/10 divide-y divide-white/5">${lrow('Deutsch', 'DE', false)}${lrow('Français', 'FR', false)}${lrow('Italiano', 'IT', false)}${lrow('日本語', 'JA', false)}${lrow('Português', 'PT', false)}</div>`, 110, 'Post language');
// 10 · Drafts: on Cancel, and the list
const s10 = sheet(`${header()}${body(post(text('Morning fog over the harbour ' + hashtag('#photography'))))}${tools(40)}`) + `<div class="absolute inset-0 bg-black/55"></div><div class="absolute inset-x-3 bottom-4 rounded-[26px] bg-[#111]/95 border border-white/10 backdrop-blur-3xl p-2">
  <div class="text-center text-[12.5px] font-bold pt-2">Save this post as a draft?</div><div class="text-center text-[10.5px] text-zinc-500 pb-2 px-4">You can finish it later from Drafts.</div>
  ${[['Save draft', 'bg-white text-black'], ['Discard', 'bg-red-500/15 text-red-400'], ['Keep editing', 'bg-white/10 text-white']].map(([t, c]) => `<span class="mt-1.5 h-11 rounded-full ${c} text-[13px] font-bold flex items-center justify-center">${t}</span>`).join('')}</div>`;
const drow = (bg, t, d) => `<div class="flex items-center gap-3 px-3 py-2.5">${bg ? `<span class="w-11 h-11 rounded-lg flex-shrink-0" style="background:${bg}"></span>` : `<span class="w-11 h-11 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-500 flex-shrink-0">${I('TextAlignStart', 16)}</span>`}<div class="flex-1 min-w-0"><div class="text-[12px] text-zinc-200 leading-tight line-clamp-2">${t}</div><div class="text-[10px] text-zinc-500 mt-0.5">${d}</div></div>${I('Trash2', 15, 2, 'text-zinc-600')}</div>`;
const s11 = composerBehind() + over(`<div class="mx-4 mt-3 rounded-xl bg-white/[0.05] border border-white/10 divide-y divide-white/5">${drow(PH[0], 'Two from this morning 🌅', 'Today · 2 photos')}${drow(null, 'A short thread on shooting in fog 🧵 (3 posts)', 'Yesterday · thread')}${drow(PH[2], 'Saturday photo walk, who’s in?', 'Dec 6 · 1 photo')}</div>
  <div class="px-4 pt-3 text-[10.5px] text-zinc-500 leading-snug">Drafts are kept on this device.</div>`, 200, 'Drafts');
// 12 · Emoji (today's drawer)
const em = ['😀', '😂', '🥹', '😍', '🤩', '😎', '🤔', '😮', '😢', '😡', '👍', '🙏', '🔥', '✨', '🎉', '❤️', '📸', '🌅', '🌲', '🌊', '🏙️', '🌙', '⭐', '🌈'];
const s12 = sheet(`${header()}${body(post(text(`Morning fog over the harbour 🌅${caret}`)))}${tools(31, { active: 'emoji' })}`) + `<div class="absolute inset-x-0 bottom-0 h-[250px] rounded-t-[26px] bg-zinc-900 border-t border-white/20 p-3"><div class="flex gap-3 text-zinc-400 pb-2 border-b border-white/10">${['Smile', 'Heart', 'Leaf', 'Coffee', 'Plane', 'Flag'].map((n) => I(n, 16)).join('')}</div><div class="grid grid-cols-8 gap-1 pt-2 text-[20px]">${em.map((e) => `<span class="text-center">${e}</span>`).join('')}</div></div>`;

const note = (t) => `<div class="text-[12.5px] text-zinc-400 leading-relaxed max-w-[1250px]">${t}</div>`;
const row = (xs) => `<div class="flex gap-6 mt-4 items-start">${xs.join('')}</div>`;
const h2 = (t) => `<div class="mt-10 text-[20px] font-black">${t}</div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d;color:#fff}</style></head>
<body class="p-8 w-[1340px]"><div class="text-[26px] font-black">New post · round 1 · everything Bluesky does</div>
${note('Same glass drawer as today. Bottom bar: picture/video · GIF · emoji on the left; the post’s language and a ring that counts the 300 characters on the right (it turns orange at 20 left, red with a negative number when over). Under it, who can interact. “Drafts” in the header; “Add to thread” under the text once there’s something in the post.')}
${h2('1 · Writing')}
${row([phone(s1, 'Text', 'Links, @mentions and #tags in blue as you type; “+ Add to thread” under it'), phone(s2, 'Pictures', 'Up to 4 pictures (or 1 video): +ALT, crop, remove on each; the content-warning button under them'), phone(s7, 'Thread', 'Each post with its own text, media and count; the one you edit is lit; “Post all” sends them in order'), phone(s12, 'Emoji', 'Today’s emoji drawer, the button lit while open')])}
${h2('2 · On a picture')}
${row([phone(s3, 'Alt text', 'With Bluesky’s note; up to 2,000 characters; a done ALT turns green ✓'), phone(s4, 'Crop', 'Free or a fixed shape; rotate and flip. Pictures only'), phone(s5, 'Content warning', 'One adult level (Suggestive / Nudity / Adult) and/or Graphic media; the button then shows the choice')])}
${h2('3 · Extras')}
${row([phone(s6, 'GIFs', 'Search, and categories: Trending and moods. Klipy, like Bluesky (needs a Klipy key)'), phone(s9, 'Language', 'Up to 3; the last ones used on top. The bar shows the first'), phone(s8, 'Who can interact', 'Today’s settings + lists, and “use for my next posts” (all of them really written to Bluesky)')])}
${row([phone(s10, 'Cancel with text', 'Save draft · Discard · Keep editing'), phone(s11, 'Drafts', 'Tap one to keep writing it (its pictures too); 🗑 deletes it')])}
</body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1.25 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(800);
  await pg.screenshot({ path: path.join(__dirname, 'options-1.png'), fullPage: true });
  await browser.close();
})();
