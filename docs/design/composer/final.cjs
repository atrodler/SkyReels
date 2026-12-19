// Final design: the post composer (docs/specs/composer.md). Run: node docs/design/composer/final.cjs
const K = require('../kit.cjs');
const { I, P, av, scene, topBar, homePill, dock, page, phone, col, render } = K;

const behind = page(`${scene('sunset')}<div class="absolute inset-0 bg-black/45"></div>${topBar(homePill('Photos'))}`);
const drawer = (inner, top = 446) => `<div class="absolute inset-x-0 bottom-0 top-[${top}px] rounded-t-[28px] bg-[#0f1717]/95 backdrop-blur-2xl border-t border-white/10 z-50 flex flex-col overflow-hidden">
  <div class="absolute top-1.5 left-1/2 -translate-x-1/2 w-9 h-1 rounded-full bg-white/25"></div>${inner}</div>`;
const btn = (t, cls) => `<span class="h-[34px] px-4 rounded-full text-[14px] font-bold flex items-center ${cls}">${t}</span>`;
const head = (post = true, on = false) => `<div class="flex justify-between items-center px-5 py-4">${btn('Cancel', 'bg-red-500/15 border border-red-500/40 text-red-400')}
  <div class="flex gap-2">${btn('Drafts', 'bg-white/10 border border-white/20')}${post ? btn('Post', on ? 'bg-white text-black' : 'bg-white text-black opacity-40') : ''}</div></div>`;
const tools = (count = 300, lang = 'English') => `<div class="mt-auto border-t border-white/10 px-4 h-[52px] flex items-center gap-4">
  <span class="text-blue-400">${I('ImagePlus', 22)}</span><span class="h-[22px] px-1.5 rounded-md border-2 border-emerald-400 text-emerald-400 text-[10px] font-black flex items-center">GIF</span><span class="text-yellow-400">${I('Smile', 22)}</span>
  <span class="ml-auto h-[28px] px-2.5 rounded-full bg-white/[.06] border border-white/10 text-[12px] font-bold flex items-center gap-1.5">${I('Languages', 13)}${lang}</span>
  <span class="text-[13px] font-bold text-zinc-400 tabular-nums">${count}</span><span class="w-6 h-6 rounded-full border-[3px] border-white/15 ${count < 300 ? 'border-t-blue-400' : ''}"></span></div>
  <div class="px-4 pb-4"><span class="inline-flex h-[32px] px-3 rounded-full bg-blue-500/10 border border-blue-500/40 text-blue-300 text-[12px] font-bold items-center gap-1.5">${I('Globe', 14)}Anyone can interact${I('ChevronRight', 13)}</span></div>`;

// First screen: upload, record, take a picture, or skip to the composer.
const start = phone(behind + drawer(`${head(false)}
  <div class="px-5 pt-1 flex-1 flex flex-col">
    <div class="h-[150px] rounded-[22px] bg-gradient-to-br from-blue-500 to-indigo-600 flex flex-col items-center justify-center gap-1.5 shadow-[0_10px_40px_rgba(59,130,246,.35)]">
      <span class="w-12 h-12 rounded-[16px] bg-white/15 flex items-center justify-center">${I('Upload', 22)}</span><div class="text-[17px] font-bold mt-1">Upload video or photos</div><div class="text-[12px] text-white/70">From your gallery</div></div>
    <div class="flex gap-2.5 mt-2.5 h-[100px]">${[['Video', 'Record video'], ['Camera', 'Take picture']].map(([ic, t]) => `<div class="flex-1 rounded-[22px] bg-white/[.06] border border-white/10 flex flex-col items-center justify-center gap-2"><span class="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">${I(ic, 19)}</span><span class="text-[14px] font-bold">${t}</span></div>`).join('')}</div></div>
  <div class="flex justify-end px-5 pb-3.5 pt-2.5"><span class="h-10 px-4 rounded-full bg-white/10 border border-white/20 text-[14px] font-bold flex items-center gap-2">${I('AlignLeft', 16)}Skip to composer${I('ChevronRight', 15)}</span></div>`));

const line = '<div class="w-0.5 flex-1 bg-white/15 rounded-full mt-1.5 min-h-[12px]"></div>';
const plus = (on) => `<span class="w-10 h-10 rounded-full bg-white/10 border border-white/20 flex items-center justify-center text-white/85 ${on ? '' : 'opacity-40'}">${I('Plus', 18)}</span>`;
// Empty composer.
const empty = phone(behind + drawer(`${head(true, false)}
  <div class="flex gap-3 px-4 pt-3 flex-1"><div class="flex flex-col items-center pt-0.5">${av(P.me, 40)}${line}${plus(false)}</div>
  <div class="flex-1 pt-2 text-[16px] text-white/30">What's happening?</div></div>${tools()}`));

// Writing: text, two photos with ALT / crop / remove chips.
const chip = (inner, cls = '') => `<span class="h-7 rounded-full bg-black/60 backdrop-blur-md border border-white/15 flex items-center justify-center text-white ${cls}">${inner}</span>`;
const media = (sc, alt) => `<div class="relative rounded-2xl overflow-hidden border border-white/10 h-[150px]">${scene(sc, 170, 150)}
  ${chip(`${I(alt ? 'Check' : 'Plus', 11, 3)}ALT`, `absolute top-1.5 left-1.5 px-2 gap-1 text-[10.5px] font-black ${alt ? 'text-emerald-300' : ''}`)}
  <span class="absolute top-1.5 right-1.5 flex gap-1">${chip(I('Crop', 13), 'w-7')}${chip(I('X', 13), 'w-7')}</span></div>`;
const writing = phone(behind + drawer(`${head(true, true)}
  <div class="flex gap-3 px-4 pt-3 flex-1 min-h-0"><div class="flex flex-col items-center pt-0.5">${av(P.me, 40)}${line}${plus(true)}</div>
  <div class="flex-1 min-w-0"><div class="pt-2 text-[16px] leading-[1.5] pr-6">Domingo de mercado en San Telmo. Dos fotos del puesto de especias 🌶️ <span class="text-blue-400">#streetphotography</span></div>
  <div class="mt-2 grid grid-cols-2 gap-1.5">${media('desert', true)}${media('coffee', false)}</div></div></div>${tools(214, 'Español')}`, 160));

// A thread: earlier posts shown short above, the one being written below.
const done = (t, thumbs = '') => `<div class="flex gap-3"><div class="flex flex-col items-center pt-0.5">${av(P.me, 40)}<div class="w-0.5 flex-1 bg-white/15 rounded-full my-1.5 min-h-[12px]"></div></div>
  <div class="flex-1 min-w-0 relative pb-4 pr-7"><div class="text-[15px] leading-[1.45] pt-2 text-white/65">${t}</div>${thumbs}<span class="absolute -top-0.5 -right-1 w-7 h-7 flex items-center justify-center text-white/45">${I('X', 15)}</span></div></div>`;
const thumbs = `<div class="flex gap-1.5 mt-2 opacity-80"><div class="relative w-14 h-14 rounded-lg overflow-hidden">${scene('snow', 56, 56)}</div><div class="relative w-14 h-14 rounded-lg overflow-hidden">${scene('forest', 56, 56)}</div></div>`;
const thread = phone(behind + drawer(`${head(true, true)}
  <div class="px-4 pt-3 flex-1 min-h-0">${done('1/3 · Subida al refugio: 14 km, 900 m de desnivel. Arrancamos con nieve 🏔️', thumbs)}${done('2/3 · A mitad de camino el bosque se cierra y cambia todo el paisaje.')}
  <div class="flex gap-3"><div class="flex flex-col items-center pt-0.5">${av(P.me, 40)}${line}${plus(true)}</div><div class="flex-1 pt-2 text-[16px] leading-[1.5]">3/3 · Llegamos justo para el atardecer. Volvería mañana.<span class="inline-block w-0.5 h-5 bg-white align-middle ml-0.5"></span></div></div></div>${tools(247, 'Español')}`, 100));

// Who can interact (the blue chip at the bottom): a smaller drawer over the composer.
const gt = (t) => `<div class="px-1 pt-3 pb-1.5 text-[10px] font-black text-white/40 uppercase tracking-[0.16em]">${t}</div>`;
const box = (on) => `<span class="w-5 h-5 rounded-md border-2 ${on ? 'border-blue-400 bg-blue-500' : 'border-zinc-600'} flex items-center justify-center flex-shrink-0">${on ? I('Check', 11, 3) : ''}</span>`;
const opt = (t, sub, on) => `<div class="flex items-center gap-3 px-3 py-2.5">${box(on)}<span class="min-w-0"><span class="block text-[13px] font-bold">${t}</span>${sub ? `<span class="block text-[11px] text-zinc-500">${sub}</span>` : ''}</span></div>`;
const radio = (t, on) => `<span class="flex-1 h-11 rounded-xl border flex items-center justify-center gap-2 text-[13px] font-bold ${on ? 'bg-blue-500/20 border-blue-400/60 text-white' : 'bg-white/5 border-white/5 text-zinc-400'}"><span class="w-4 h-4 rounded-full border-2 flex items-center justify-center ${on ? 'border-blue-400' : 'border-zinc-600'}">${on ? '<span class="w-2 h-2 rounded-full bg-blue-400"></span>' : ''}</span>${t}</span>`;
const group = (rows) => `<div class="rounded-xl bg-white/5 border border-white/5 divide-y divide-white/5">${rows.join('')}</div>`;
const interact = phone(behind + drawer(`<div class="absolute inset-0 bg-black/40"></div>`, 446) + `<div class="absolute inset-x-0 bottom-0 rounded-t-[28px] bg-[#111]/95 backdrop-blur-2xl border-t border-white/10 z-[60] pb-5">
  <div class="w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-3"></div><div class="px-4 pb-1 text-[15px] font-black">Post interaction settings</div>
  <div class="px-3">${gt('Who can reply')}<div class="flex gap-2">${radio('Anyone', false)}${radio('Nobody', false)}</div>
  ${gt('Or combine these')}${group([opt('Your followers', '', true), opt('People you follow', '', true), opt('People you mention', '', false)])}
  ${gt('From your lists')}${group([opt('Photographers I love', '12 accounts', false), opt('Hiking friends', '7 accounts', false)])}
  <div class="mt-3 flex items-center justify-between px-3 h-12 rounded-xl bg-white/5 border border-white/5"><span class="flex items-center gap-2 text-[13px] font-bold">${I('Quote', 15)}Allow quote posts</span><span class="w-10 h-6 rounded-full relative bg-blue-500"><span class="absolute top-1 left-5 w-4 h-4 bg-white rounded-full"></span></span></div>
  <div class="mt-3 flex items-center gap-2.5 px-1 text-[12.5px] text-zinc-300"><span class="w-[18px] h-[18px] rounded-md border-2 border-zinc-600"></span>Use these settings for my next posts</div>
  <div class="mt-4 w-full h-12 rounded-xl bg-white text-black text-[14px] font-bold flex items-center justify-center">Save</div></div></div>`);

render(__dirname, {
  composer: ['Composer', 'The dock "+" opens the first screen (upload, record, take a picture, or skip to the composer); the composer writes one post or a thread. Cancel (red), Drafts and Post on top; media, GIF, emoji, language and the character count at the bottom, then who can interact.', [
    col('First screen', 'Upload (blue), Record video, Take picture; Skip to composer.', start),
    col('Composer, empty', 'Post is dim until there is something to post. The line ends in the thread "+".', empty),
    col('Writing a post', 'Photos with +ALT (green ✓ once written), crop and remove. The ring fills as the 300 characters are used.', writing),
  ]],
  'composer-2': ['Composer: thread and who can interact', 'The "+" at the end of the line adds the next post; earlier posts show short above it (tap to edit, × to remove). The blue chip opens who can reply and quote.', [
    col('A thread', 'Posts 1 and 2 written; the third being typed.', thread),
    col('Who can interact', 'Anyone / Nobody, or combine followers, people you follow, mentions and your lists; quote posts; keep for next posts.', interact),
  ]],
});
