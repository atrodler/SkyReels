// GIF picker (owner 2026-12-20): the categories as white emoji-like icons (more compact), and a small space between
// them and the GIFs while scrolling. Run: node docs/history/design/gif-picker/options-1.cjs
const K = require('../../../design/kit.cjs');
const { I, scene, page, phone, col, render } = K;

const CATS = [['TrendingUp', '🔥', 'Trending'], ['Smile', '😊', 'Happy'], ['Laugh', '😂', 'LOL'], ['Heart', '❤️', 'Love'], ['Frown', '😢', 'Sad'], ['Sparkles', '😮', 'Wow'], ['Angry', '😠', 'Angry'], ['ThumbsUp', '👍', 'Yes'], ['ThumbsDown', '👎', 'No'], ['HandHeart', '🙏', 'Thank you'], ['Music', '💃', 'Dance'], ['PartyPopper', '🎉', 'Excited'], ['HeartHandshake', '🤗', 'Hugs'], ['Cat', '🐱', 'Cats']];
const SC = ['sunset', 'ocean', 'city', 'forest', 'snow', 'aurora', 'desert', 'coffee'];
const tile = (i, h) => `<div class="relative rounded-xl overflow-hidden" style="height:${h}px">${scene(SC[i % SC.length], 180, h)}</div>`;
const grid = (shift = 0) => `<div class="flex gap-1.5" style="margin-top:${-shift}px"><div class="flex-1 flex flex-col gap-1.5">${[0, 2, 4, 6].map((i, k) => tile(i, [120, 170, 110, 150][k])).join('')}</div><div class="flex-1 flex flex-col gap-1.5">${[1, 3, 5, 7].map((i, k) => tile(i, [160, 100, 140, 120][k])).join('')}</div></div>`;
const search = `<div class="px-3 pt-3"><div class="h-10 rounded-full bg-white/[0.07] border border-white/10 flex items-center gap-2 px-3 text-[14px] text-zinc-500">${I('Search', 15)}Search a GIF from KLIPY</div></div>`;
// The composer behind, dimmed.
const back = `<div class="absolute inset-0 bg-[#0a0a0a]"></div><div class="absolute inset-0 bg-black/55 z-40"></div>`;
const drawer = (cats, body) => `${back}<div class="absolute inset-x-0 bottom-0 top-[200px] rounded-t-[35px] bg-[#0a0a0a]/90 backdrop-blur-2xl border-t border-white/10 z-50 flex flex-col overflow-hidden">
  <div class="w-10 h-1 rounded-full bg-white/20 mx-auto mt-2"></div>${search}${cats}<div class="flex-1 min-h-0 overflow-hidden px-3">${body}</div></div>`;

// Today: words.
const words = `<div class="flex gap-1.5 px-3 pt-2.5 overflow-hidden">${CATS.slice(0, 6).map(([, , n], i) => `<span class="h-7 px-3 rounded-full flex-shrink-0 text-[12px] font-bold flex items-center ${i === 0 ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'}">${n}</span>`).join('')}</div>`;
// A: white line icons (the app's own icon set), 34 px round buttons; all 14 almost fit on one screen.
const icons = (gap) => `<div class="flex gap-1 px-3 pt-2.5 ${gap ? 'pb-2.5' : ''} overflow-hidden">${CATS.map(([ic], i) => `<span class="w-[34px] h-[34px] rounded-full flex-shrink-0 flex items-center justify-center ${i === 0 ? 'bg-white text-black' : 'bg-white/10 text-white'}">${I(ic, 17, 2)}</span>`).join('')}</div>`;
// B: the real emojis in black and white (light grey on the dark buttons), their details kept.
const emojis = (gap) => `<div class="flex gap-1 px-3 pt-2.5 ${gap ? 'pb-2.5' : ''} overflow-hidden">${CATS.map(([, e], i) => `<span class="w-[34px] h-[34px] rounded-full flex-shrink-0 flex items-center justify-center text-[17px] ${i === 0 ? 'bg-white' : 'bg-white/10'}" ><span style="filter:grayscale(1) contrast(1.1) brightness(${i === 0 ? 0.9 : 1.45})">${e}</span></span>`).join('')}</div>`;

const today = phone(page(drawer(words, `<div class="pt-3">${grid(60)}</div>`)));
const optA = phone(page(drawer(icons(true), grid(60))));
const optB = phone(page(drawer(emojis(true), grid(60))));

render(__dirname, {
  'options-1': ['GIF picker: categories as icons', 'The 14 categories (Trending, Happy, LOL, Love, Sad, Wow, Angry, Yes, No, Thank you, Dance, Excited, Hugs, Cats) as white round icons: almost all fit at once. Scrolled: a 10 px space between them and the GIFs (today the GIFs run right up to them).', [
    col('Today (scrolled)', 'Words, 6 in sight; the GIFs touch the categories.', today),
    col('A · White line icons', 'The app\'s icons: 🔥→trend, smile, laugh, heart, frown, sparkles, angry, 👍, 👎, hand-heart, music, party, hug, cat.', optA),
    col('B · Emojis in black and white', 'The real emojis without colour, light grey; their faces keep their details.', optB),
  ]],
}, { tag: 'Options · round 1 (2026-12-20)' });
