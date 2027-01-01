// Mockups (owner 2027-01-01): the composer's own camera (src/components/desktop/CameraCapture.tsx) drawn again, above all
// how to change between photo and video. Run: node docs/design/composer/camera.cjs
const K = require('../kit.cjs');
const { I, scene, phone, col, render } = K;

const H = 693; // 9:16 at the phone's width: all that is kept is seen, nothing more.
const round = (icon, size = 48, cls = '') => `<span class="rounded-full bg-black/35 border border-white/15 backdrop-blur-xl flex items-center justify-center ${cls}" style="width:${size}px;height:${size}px">${icon}</span>`;
const plain = (icon, size = 48) => `<span class="rounded-full bg-white/10 border border-white/10 flex items-center justify-center" style="width:${size}px;height:${size}px">${icon}</span>`;
/** The shutter: white for a photo, red for a video; recording, a square with the three minutes filling its ring. */
const shutter = (k, s = 72) => {
  const r = s / 2 - 2, c = 2 * Math.PI * r;
  const ring = k === 'rec'
    ? `<circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="4"/><circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="#ef4444" stroke-width="4" stroke-linecap="round" stroke-dasharray="${c * 0.28} ${c}" transform="rotate(-90 ${s / 2} ${s / 2})"/>`
    : `<circle cx="${s / 2}" cy="${s / 2}" r="${r}" fill="none" stroke="#fff" stroke-width="4"/>`;
  const q = s * 0.36, d = s / 2 - 7;
  const core = k === 'rec' ? `<rect x="${(s - q) / 2}" y="${(s - q) / 2}" width="${q}" height="${q}" rx="7" fill="#ef4444"/>` : `<circle cx="${s / 2}" cy="${s / 2}" r="${d}" fill="${k === 'photo' ? '#fff' : '#ef4444'}"/>`;
  return `<svg width="${s}" height="${s}" class="flex-shrink-0">${ring}${core}</svg>`;
};
const time = '<span class="h-8 px-3 rounded-full bg-red-500 text-[13px] font-bold tabular-nums flex items-center">0:50</span>';
const view = (k, name = 'sunset') => `<div class="absolute inset-x-0 top-0 rounded-b-[28px] overflow-hidden" style="height:${H}px">${scene(name, 390, H)}
  <div class="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/50 to-transparent"></div></div>
  <div class="absolute top-3 inset-x-3 h-11 flex items-center justify-between z-10">${k === 'rec' ? '<span class="w-11"></span>' : round(I('X', 20), 44)}${k === 'rec' ? time : ''}<span class="w-11"></span></div>`;
const flip = plain(I('SwitchCamera', 21));
const gap = '<span class="w-12"></span>';
const line = (left, mid, right) => `<div class="w-full px-7 flex items-center justify-between">${left}${mid}${right}</div>`;

/** Each way to change: the controls for 'photo', 'video' and 'rec', 151 px high. */
const WAYS = {
  today: (k) => `<div class="w-full h-full px-3 grid grid-cols-[1fr_auto_1fr] items-center">
    <div class="justify-self-start h-10 p-1 rounded-full bg-white/10 border border-white/15 flex ${k === 'rec' ? 'opacity-0' : ''}">${['photo', 'video'].map((x) => `<span class="h-full px-3 rounded-full text-[12.5px] font-bold flex items-center ${x === k ? 'bg-white text-black' : 'text-white/75'}">${x === 'photo' ? 'Photo' : 'Video'}</span>`).join('')}</div>
    ${k === 'rec' ? '<span class="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center"><span class="w-6 h-6 rounded-md bg-red-500"></span></span>' : shutter(k, 64)}<span class="justify-self-end">${k === 'rec' ? '' : plain(I('SwitchCamera', 20), 44)}</span></div>`,
  // The words slide, the chosen one always under the shutter.
  A: (k) => `<div class="w-full h-full flex flex-col items-center justify-center gap-3">${line(gap, shutter(k), k === 'rec' ? gap : flip)}
    <div class="relative w-full h-7 ${k === 'rec' ? 'opacity-0' : ''}">${[['photo', 'PHOTO'], ['video', 'VIDEO']].map(([x, n], i) => `<span class="absolute left-1/2 top-0 h-7 w-[68px] -ml-[34px] flex items-center justify-center text-[13px] tracking-[.08em] ${x === k ? 'font-black text-white' : 'font-semibold text-white/50'}" style="transform:translateX(${(i - (k === 'photo' ? 0 : 1)) * 74}px)">${n}</span>`).join('')}
    <span class="absolute left-1/2 -ml-[2.5px] -bottom-[3px] w-[5px] h-[5px] rounded-full ${k === 'photo' ? 'bg-white' : 'bg-red-500'}"></span></div></div>`,
  // A small switch with icons; its knob takes the shutter's colour.
  B: (k) => `<div class="w-full h-full flex items-center">${line(k === 'rec' ? '<span class="w-[92px]"></span>' : `<span class="relative w-[92px] h-12 rounded-full bg-white/10 border border-white/10 flex items-center">
      <span class="absolute top-[3px] w-10 h-10 rounded-full ${k === 'photo' ? 'left-[3px] bg-white' : 'right-[3px] bg-red-500'}"></span>
      <span class="relative w-[46px] flex justify-center ${k === 'photo' ? 'text-black' : 'text-white/60'}">${I('Camera', 19, 2.25)}</span><span class="relative w-[44px] flex justify-center ${k === 'video' ? 'text-white' : 'text-white/60'}">${I('Video', 20, 2.25)}</span></span>`, shutter(k), `<span class="w-[92px] flex justify-end">${k === 'rec' ? '' : flip}</span>`)}</div>`,
  // The other shutter waits beside the big one; a tap brings it to the middle.
  C: (k) => {
    const small = k === 'photo' ? '<span class="w-8 h-8 rounded-full bg-red-500"></span>' : '<span class="w-8 h-8 rounded-full bg-white"></span>';
    const other = k === 'rec' ? gap : `<span class="w-12 h-12 rounded-full border-2 border-white/35 flex items-center justify-center">${small}</span>`;
    return `<div class="w-full h-full flex flex-col items-center justify-center gap-2">${line(other, shutter(k), k === 'rec' ? gap : flip)}
      <div class="w-full px-7 flex justify-between text-[12px] font-bold ${k === 'rec' ? 'opacity-0' : ''}"><span class="w-12 text-center text-white/50">${k === 'photo' ? 'Video' : 'Photo'}</span><span>${k === 'photo' ? 'Photo' : 'Video'}</span><span class="w-12"></span></div></div>`;
  },
  // No switch: a tap is a photo, holding it down is a video.
  D: (k) => `<div class="w-full h-full flex flex-col items-center justify-center gap-2.5">${line(gap, shutter(k === 'rec' ? 'rec' : 'photo', k === 'rec' ? 84 : 72), k === 'rec' ? gap : flip)}
    <span class="text-[12.5px] font-semibold text-white/70">${k === 'rec' ? 'Let go to stop' : 'Tap for a photo, hold for a video'}</span></div>`,
};
const controls = (w, k) => `<div class="absolute inset-x-0 bottom-0 h-[151px]">${WAYS[w](k)}</div>`;
const screen = (w, k, name) => phone(view(k, name) + controls(w, k));
const today = phone(`<div class="absolute top-3 inset-x-3 h-10 flex items-center justify-between"><span class="text-[16px] font-black">Take picture</span>${plain(I('X', 18), 40)}</div>
  <div class="absolute inset-x-3 top-[64px] bottom-[96px] rounded-[24px] overflow-hidden border border-white/10 bg-black"><div class="absolute inset-x-0 top-[17px] h-[650px] overflow-hidden">${scene('sunset', 366, 650)}</div></div>
  <div class="absolute inset-x-0 bottom-3 h-[72px]">${WAYS.today('photo')}</div>`);
const strip = (name, w, k) => `<div class="mt-4"><div class="text-[11px] font-bold text-zinc-400 mb-1.5">${name}</div><div class="relative w-[390px] h-[151px] rounded-[24px] bg-black border border-white/10 overflow-hidden">${WAYS[w](k)}</div></div>`;
const way = (w, first) => `${first}${w === 'D' ? '' : strip('In Video', w, 'video')}${strip('Recording', w, 'rec')}`;

/** Option A again (owner: "variants of A, the words in capitals"): `slide`, the words move and the chosen one stays in the middle. */
const MODES = [['photo', 'PHOTO'], ['video', 'VIDEO']];
const word = (on, cls = '') => `text-[13px] tracking-[.08em] flex items-center justify-center ${on ? 'font-black text-white' : 'font-semibold text-white/55'} ${cls}`;
const slide = (k, { behind = '', chosen = '', step = 80 } = {}) => `<div class="relative w-full h-8 ${k === 'rec' ? 'opacity-0' : ''}">${behind}${MODES.map(([x, n], i) => `<span class="absolute left-1/2 top-0 h-8 w-[76px] -ml-[38px] ${word(x === k, x === k ? chosen : '')}" style="transform:translateX(${(i - (k === 'photo' ? 0 : 1)) * step}px)">${n}</span>`).join('')}</div>`;
const stack = (k, words) => `<div class="w-full h-full flex flex-col items-center justify-center gap-2.5">${line(gap, shutter(k), k === 'rec' ? gap : flip)}${words}</div>`;
const behind = (cls) => `<span class="absolute left-1/2 top-0 h-8 w-[76px] -ml-[38px] rounded-full ${cls}"></span>`;
Object.assign(WAYS, {
  A1: (k) => stack(k, slide(k, { behind: `<span class="absolute left-1/2 -ml-[2.5px] -bottom-[3px] w-[5px] h-[5px] rounded-full ${k === 'photo' ? 'bg-white' : 'bg-red-500'}"></span>` })),
  A2: (k) => stack(k, slide(k, { behind: behind('bg-white/15 border border-white/15'), step: 84 })),
  A3: (k) => stack(k, slide(k, { behind: behind(k === 'photo' ? 'bg-white' : 'bg-red-500'), chosen: k === 'photo' ? '!text-black' : '', step: 84 })),
  A4: (k) => stack(k, `<div class="flex ${k === 'rec' ? 'opacity-0' : ''}">${MODES.map(([x, n]) => `<span class="relative h-8 w-[76px] ${word(x === k)}">${n}${x === k ? `<span class="absolute bottom-0 inset-x-[14px] h-[3px] rounded-full ${k === 'photo' ? 'bg-white' : 'bg-red-500'}"></span>` : ''}</span>`).join('')}</div>`),
  A5: (k) => `<div class="w-full h-full flex items-center">${line(gap, shutter(k, 84), k === 'rec' ? gap : flip)}</div>`,
});
/** A5's words, on the lower edge of the picture. */
const onPicture = (k) => (k === 'rec' ? '' : `<div class="absolute inset-x-0 z-10 flex justify-center" style="top:${H - 54}px"><div class="h-10 p-1 rounded-full bg-black/35 border border-white/15 backdrop-blur-xl flex">${MODES.map(([x, n]) => `<span class="h-full w-[76px] rounded-full ${word(x === k, x === k ? 'bg-white/20' : '')}">${n}</span>`).join('')}</div></div>`);
const five = (k) => phone(view(k) + onPicture(k) + controls('A5', k));
const cut = (k) => `<div class="mt-4"><div class="text-[11px] font-bold text-zinc-400 mb-1.5">In Video</div><div class="relative w-[390px] h-[215px] rounded-[24px] bg-black border border-white/10 overflow-hidden"><div class="absolute inset-x-0 bottom-0 h-[842px]">${view(k)}${onPicture(k)}${controls('A5', k)}</div></div></div>`;

/** After the shot: the same place, the two answers under it. */
const review = phone(`<div class="absolute inset-x-0 top-0 rounded-b-[28px] overflow-hidden" style="height:${H}px">${scene('sunset', 390, H)}<div class="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-black/60 to-transparent"></div>
    <div class="absolute inset-x-5 bottom-5 flex items-center gap-3 text-[12px] font-bold tabular-nums">${I('Pause', 18, 2, '', { fill: '#fff' })}<span class="flex-1 h-[4px] rounded-full bg-white/30"><span class="block w-[38%] h-full rounded-full bg-white"></span></span>0:19 / 0:50</div></div>
  <div class="absolute top-3 left-3">${round(I('X', 20), 44)}</div>
  <div class="absolute inset-x-5 bottom-0 h-[151px] flex items-center gap-3"><span class="flex-1 h-[52px] rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center gap-2 text-[15px] font-bold">${I('RotateCcw', 17, 2.25)}Retake</span><span class="flex-[1.5] h-[52px] rounded-2xl bg-white text-black flex items-center justify-center gap-2 text-[15px] font-black">Use video${I('ArrowRight', 17, 2.5)}</span></div>`);

const desk = `<div class="relative w-[1226px] h-[690px] rounded-[24px] overflow-hidden border border-white/10">${scene('ocean', 1226, 690)}
  <div class="absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/50 to-transparent"></div><div class="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-black/75 to-transparent"></div>
  <div class="absolute top-4 inset-x-4 flex items-center justify-between">${round(I('X', 20), 44)}<span class="h-11 px-4 rounded-full bg-black/35 border border-white/15 backdrop-blur-xl flex items-center gap-2 text-[13px] font-bold">${I('Camera', 16)}HD Webcam${I('ChevronDown', 14)}</span></div>
  <div class="absolute bottom-3 left-1/2 -translate-x-1/2 w-[390px] h-[140px]">${WAYS.A('photo').replace(flip, gap)}</div></div>`;

render(__dirname, {
  'camera-switch': ['The camera: changing between photo and video', 'In A to D the picture reaches the edges and shows exactly what is kept (9:16); the buttons stay under it, never on it.', [
    col('Today', 'The switch is off to one side and far from the shutter’s look.', way('today', today)),
    col('A · Words under the shutter', 'They slide so that the chosen one is always in the middle. A swipe on the picture changes it too.', way('A', screen('A', 'photo'))),
    col('B · A switch with icons', 'Small, all in one line. Its knob takes the shutter’s colour.', way('B', screen('B', 'photo'))),
    col('C · Two shutters', 'The other one waits at the left; a tap brings it to the middle.', way('C', screen('C', 'photo'))),
    col('D · No switch', 'A tap takes a photo, holding records. The fewest buttons, but the finger stays down.', way('D', screen('D', 'photo'))),
  ]],
  'camera-a-variants': ['Option A: five ways to draw it', 'The words in capitals, always with the shutter in the middle. A swipe on the picture changes them in all five.', [
    col('A1 · A dot', 'The words slide; a dot marks the chosen one. The lightest.', way('A1', screen('A1', 'photo'))),
    col('A2 · A glass pill', 'The pill stays still in the middle and the words slide under it.', way('A2', screen('A2', 'photo'))),
    col('A3 · A pill with the shutter’s colour', 'White for a photo, red for a video: the mode is clear at a glance.', way('A3', screen('A3', 'photo'))),
    col('A4 · Still words, a line that moves', 'Both stay in place, centred as a pair; only the line slides.', way('A4', screen('A4', 'photo'))),
    col('A5 · On the picture', 'A pill at its lower edge; the shutter is alone under it, and bigger.', `${five('photo')}${cut('video')}${strip('Recording', 'A5', 'rec')}`),
  ]],
  'camera-flow': ['The whole camera, with option A', 'The same frame would work with B, C or D.', [
    col('1 · Photo', 'Only what is needed: close, the shutter, the other side.', screen('A', 'photo')),
    col('2 · Video', 'The shutter turns red. The picture doesn’t restart.', screen('A', 'video')),
    col('3 · Recording', 'Everything else goes away. The ring fills up to the 3 minutes Bluesky allows.', screen('A', 'rec')),
    col('4 · Looking at it', 'In the same place, with the two answers under it.', review),
  ]],
  'camera-desktop': ['On big screens', 'The same pieces over the picture, which takes the whole window of the camera. The list of cameras stays.', [`<div>${desk}</div>`, '', '']],
}, { tag: 'mockup' });
