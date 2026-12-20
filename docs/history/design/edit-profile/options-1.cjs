// Edit Profile (owner 2026-12-20): change the profile photo, and a compact drawer with no empty space.
// Run: node docs/history/design/edit-profile/options-1.cjs
const K = require('../../../design/kit.cjs');
const { I, P, av, scene, page, phone, col, render } = K;

const LINKS = [
  { title: 'Print shop', url: 'kaiprints.com', icon: ['#f59e0b', 'K'] },
  { title: 'Newsletter', url: 'kai.substack.com', icon: ['#ff6719', 'S'] },
  { title: 'ko-fi.com', url: 'ko-fi.com/kainight', icon: ['#29abe0', '☕'] },
];
const fav = (l, s) => `<span class="rounded-[6px] flex items-center justify-center text-white font-black flex-shrink-0" style="width:${s}px;height:${s}px;background:${l.icon[0]};font-size:${Math.round(s * 0.55)}px">${l.icon[1]}</span>`;
const BIO = 'Night skies, long exposures. Prints in my links. #astrophotography';

// The drawer: as tall as what it holds (no empty space at the bottom), header 52 px.
const drawer = (inner, { top = 'auto', kb = 0 } = {}) => `<div class="absolute inset-0 bg-black/60 z-40"></div>
  <div class="absolute inset-x-0 ${kb ? `top-[12px] bottom-[${kb}px]` : 'bottom-0'} rounded-t-[30px] bg-[#0a0a0a]/95 border-t border-white/10 z-50 flex flex-col" ${top !== 'auto' ? `style="top:${top}px"` : ''}>
  <div class="absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 bg-white/20 rounded-full"></div>
  <div class="h-[52px] flex justify-between items-center px-4 border-b border-white/5 relative flex-shrink-0 mt-1"><span class="text-white/70 text-[15px] font-medium">Cancel</span><span class="absolute left-1/2 -translate-x-1/2 text-[13px] font-bold uppercase tracking-wider">Edit Profile</span><span class="bg-white text-black text-[14px] font-bold px-5 py-1.5 rounded-full">Save</span></div>
  <div class="px-4 pt-3 ${kb ? 'pb-2 overflow-hidden' : 'pb-7'} flex flex-col gap-3 min-h-0">${inner}</div></div>`;
const camBadge = (s = 24) => `<span class="absolute -bottom-0.5 -right-0.5 rounded-full bg-blue-500 border-2 border-[#0a0a0a] flex items-center justify-center" style="width:${s}px;height:${s}px">${I('Camera', Math.round(s * 0.5), 2.25)}</span>`;
// A field with its label inside the box (saves the line above it).
const box = (label, value, { focus = false, cls = '', lines = 1 } = {}) => `<div class="rounded-xl ${focus ? 'bg-white/10 border border-blue-500/60' : 'bg-white/5 border border-white/5'} px-3 py-1.5 ${cls}"><div class="text-[9.5px] font-bold text-gray-500 uppercase tracking-wider">${label}</div><div class="text-[14px] ${lines > 1 ? 'leading-[19px]' : ''} text-gray-100">${value}${focus ? '<span class="inline-block w-[2px] h-[15px] bg-blue-400 align-middle ml-0.5"></span>' : ''}</div></div>`;
const linkRow = (l) => `<div class="flex items-center gap-1.5"><span class="text-zinc-600 w-4 flex justify-center">${I('GripVertical', 15)}</span>
  <div class="flex-1 min-w-0 bg-white/5 border border-white/5 rounded-xl px-2.5 h-[46px] flex items-center gap-2.5">${fav(l, 24)}<div class="flex-1 min-w-0 leading-tight"><div class="text-[13px] font-bold">${l.title}</div><div class="text-[11px] text-zinc-500 truncate">${l.url}</div></div>${I('Pencil', 14, 2, 'text-zinc-500')}</div>
  <span class="w-[40px] h-[46px] rounded-xl bg-white/5 border border-white/5 flex items-center justify-center text-gray-500">${I('Trash', 16)}</span></div>`;
const linksHead = `<div class="flex items-center justify-between px-1 -mb-1"><div class="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Links (3/10)</div><span class="text-[10px] font-bold text-gray-600">Drag to reorder</span></div>`;
const addLink = `<div class="h-[42px] rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center gap-2 text-blue-400 text-[13px] font-bold">${I('Plus', 17)}Add link</div>`;
const links = `${linksHead}${LINKS.map(linkRow).join('')}${addLink}`;

// A · Compact: a 64 px photo with a camera badge beside the name; the description grows with its text.
const topA = (focus) => `<div class="flex items-center gap-3"><span class="relative flex-shrink-0">${av(P.kai, 64)}${camBadge()}</span>${box('Display name', `<b>${P.kai.name}</b>`, { cls: 'flex-1', focus: focus === 'name' })}</div>
  ${box('Description', BIO, { lines: 2, focus: focus === 'bio' })}`;
const optA = phone(page(`${scene('aurora')}${drawer(`${topA()}${links}`)}`));

// B · With the banner (Bluesky's header picture, which the profile's glow also uses): both can be changed.
const optB = phone(page(`${scene('aurora')}${drawer(`<div class="relative h-[84px] -mx-1 rounded-2xl overflow-hidden">${scene('aurora', 360, 84)}<span class="absolute top-2 right-2 h-[26px] px-2.5 rounded-full bg-black/55 border border-white/15 text-[11px] font-bold flex items-center gap-1.5">${I('Camera', 13)}Banner</span>
  <span class="absolute left-3 bottom-2 ring-[3px] ring-[#0a0a0a] rounded-full">${av(P.kai, 56)}</span><span class="absolute left-[52px] bottom-1.5">${camBadge(22).replace('absolute -bottom-0.5 -right-0.5', 'relative')}</span></div>
  ${box('Display name', `<b>${P.kai.name}</b>`)}${box('Description', BIO, { lines: 2 })}${links}`)}`));

// A with the keyboard up: the drawer fills what is left above the keys and only its fields scroll.
const keys = `<div class="absolute inset-x-0 bottom-0 h-[300px] bg-[#2b2b2e] z-[60] p-2 grid grid-rows-4 gap-2">${['qwertyuiop', 'asdfghjkl', 'zxcvbnm', ' '].map((r) => `<div class="flex gap-1.5 justify-center">${[...r].map((c) => `<span class="${c === ' ' ? 'w-[200px]' : 'w-[31px]'} rounded-md bg-[#4a4a4e] text-[15px] flex items-center justify-center">${c.trim()}</span>`).join('')}</div>`).join('')}</div>`;
const optKb = phone(page(`${scene('aurora')}${drawer(`${topA('bio')}${links}`, { kb: 300 })}${keys}`, 'bg-black'));

render(__dirname, {
  'options-1': ['Edit Profile: compact, with the photo', 'The drawer as tall as what it holds (no empty space at the bottom): labels inside the boxes, smaller rows (46 px), less space between them. A tap on the photo changes it (see photo-1).', [
    col('A · Compact', 'A 64 px photo with a camera badge beside the name. The description grows with its text.', optA),
    col('B · With the banner', 'The banner on top (the profile\'s glow uses it) and the photo on it: both can be changed.', optB),
    col('A · Keyboard up', 'Already built: the drawer fills the space above the keys, the field in sight, no page scroll.', optKb),
  ]],
}, { tag: 'Options · round 1 (2026-12-20)' });

// The photo: a tap opens a small menu, then the photo is fitted in a circle.
const menu = phone(page(`${scene('aurora')}${drawer(`${topA()}${links}`)}<div class="absolute inset-0 bg-black/50 z-[55]"></div>
  <div class="absolute left-3 right-3 bottom-4 z-[60] space-y-2"><div class="rounded-[18px] bg-[#1c1c1e]/95 border border-white/10 divide-y divide-white/[.07] overflow-hidden">
  <div class="h-[52px] px-4 flex items-center gap-3 text-[15px] font-semibold">${I('Image', 18)}Choose a photo</div>
  <div class="h-[52px] px-4 flex items-center gap-3 text-[15px] font-semibold">${I('Camera', 18)}Take a photo</div>
  <div class="h-[52px] px-4 flex items-center gap-3 text-[15px] font-semibold text-red-400">${I('Trash', 18)}Remove photo</div></div>
  <div class="h-[52px] rounded-[18px] bg-[#1c1c1e]/95 border border-white/10 flex items-center justify-center text-[15px] font-bold">Cancel</div></div>`));
const crop = phone(`<div class="absolute inset-0 bg-black">${scene('city')}<div class="absolute inset-0" style="background:radial-gradient(circle at 50% 46%, transparent 150px, rgba(0,0,0,.72) 151px)"></div>
  <div class="absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] rounded-full border-2 border-white/80"></div>
  <div class="absolute top-0 inset-x-0 h-[60px] flex items-center justify-between px-4"><span class="text-[15px] font-medium text-white/80">Cancel</span><span class="text-[13px] font-bold uppercase tracking-wider">Move and scale</span><span class="bg-white text-black text-[14px] font-bold px-5 py-1.5 rounded-full">Use</span></div>
  <div class="absolute bottom-[90px] inset-x-0 text-center text-[12.5px] text-zinc-300">Drag to move · pinch to zoom</div>
  <div class="absolute bottom-[40px] left-10 right-10 flex items-center gap-3 text-zinc-400">${I('ZoomOut', 16)}<div class="flex-1 h-1 rounded-full bg-white/20 relative"><span class="absolute left-0 top-0 h-1 w-[40%] rounded-full bg-white"></span><span class="absolute left-[40%] top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-white"></span></div>${I('ZoomIn', 16)}</div></div>`);
const after = phone(page(`${scene('aurora')}${drawer(`<div class="flex items-center gap-3"><span class="relative flex-shrink-0"><span class="block w-[64px] h-[64px] rounded-full overflow-hidden relative">${scene('city', 64, 64)}</span>${camBadge()}</span>${box('Display name', `<b>${P.kai.name}</b>`, { cls: 'flex-1' })}</div>
  ${box('Description', BIO, { lines: 2 })}${links}`)}`));
render(__dirname, {
  'photo-1': ['Edit Profile: changing the photo', 'Bluesky takes a square photo up to 1 MB (bigger ones are made to fit) and shows it round. Nothing is sent until Save.', [
    col('1 · Tap the photo', 'Choose one, take one (on the phone), or remove it.', menu),
    col('2 · Move and scale', 'The photo in a circle: drag it, pinch or use the slider. Use keeps it.', crop),
    col('3 · Back in the drawer', 'The new photo in place; Save sends it with the rest.', after),
  ]],
}, { tag: 'Options · round 1 (2026-12-20)' });
