// Mockups (owner 2027-01-01): how a post says its picture or video is made with AI. Only what can be proved or what
// the author says. Run: node docs/design/feed/ai-labels.cjs
const K = require('../kit.cjs');
const { I, P, scene, topBar, homePill, dock, page, phone, col, render, actions, shade, av, verified, sheet } = K;

const KINDS = {
  made: { icon: 'ShieldCheck', text: 'Made with AI', cls: 'bg-violet-500/30 border-violet-300/40 text-violet-50', dot: 'text-violet-200' },
  parts: { icon: 'ShieldCheck', text: 'Parts made with AI', cls: 'bg-violet-500/30 border-violet-300/40 text-violet-50', dot: 'text-violet-200' },
  says: { icon: 'User', text: 'Author says AI', cls: 'bg-violet-500/30 border-violet-300/40 text-violet-50', dot: 'text-violet-200' },
};
const social = (t) => `<span class="inline-flex items-center gap-1.5 h-[24px] px-2.5 rounded-full bg-white/10 border border-white/5 backdrop-blur text-[11px] font-bold whitespace-nowrap">${I('Users', 12)}${t}</span>`;

/** The chosen one (owner): A's place, only "AI", so the social pill keeps its room. */
const tag = (k) => `<span class="inline-flex items-center gap-1 h-[24px] px-2.5 rounded-full border backdrop-blur text-[11px] font-black ${KINDS[k].cls}">${I(KINDS[k].icon, 12, 2.5)}AI</span>`;
const info = (p, text, k, place, followers) => `<div class="absolute left-3 right-[62px] bottom-[26px] z-20 text-white">
  <div class="flex items-center gap-2">${av(p, 36, 'ring-2 ring-black/30')}<span class="h-[22px] px-2.5 rounded-full bg-black/45 backdrop-blur text-[12px] font-bold flex items-center">${p.handle}</span>${verified}<span class="text-[12px] text-white/70">30m</span></div>
  <div class="mt-2 text-[14px] leading-[20px]">${text}</div>
  <div class="mt-2 flex items-center gap-1.5">${social(followers)}${place === 'A' ? tag(k) : ''}</div></div>`;
const post = (sc, p, text, k, place, over = '', followers = '2,468 followers') => phone(page(`${scene(sc)}${shade}${topBar(homePill('Photos'))}${actions()}${info(p, text, k, place, followers)}`) + dock(0) + over);

const T = { made: 'A city that never existed, at blue hour.', parts: 'I filmed the lake; the whale came later.', says: 'Night garden, one more try. #aiart' };
const line = (ic, a, b) => `<div class="flex items-start gap-3 px-4 py-3"><span class="mt-0.5 text-zinc-400">${I(ic, 16)}</span><div class="min-w-0"><div class="text-[11px] text-zinc-500">${a}</div><div class="text-[13.5px] font-semibold leading-snug">${b}</div></div></div>`;
const box = (rows) => `<div class="mt-4 rounded-[18px] bg-white/[.05] border border-white/10 divide-y divide-white/[.06]">${rows.join('')}</div>`;
const info2 = (icon, tint, title, text, rows, foot) => sheet(`<div class="px-5 pt-5 pb-8">
  <div class="flex items-center gap-3"><span class="w-11 h-11 rounded-full flex items-center justify-center flex-shrink-0 ${tint}">${I(icon, 21)}</span><div class="text-[18px] font-black leading-tight">${title}</div></div>
  <p class="mt-3 text-[13.5px] leading-[20px] text-zinc-300">${text}</p>${rows.length ? box(rows) : ''}
  <p class="mt-4 text-[12px] leading-[17px] text-zinc-500">${foot}</p></div>`);
const VIOLET = 'bg-violet-500/20 border border-violet-300/30 text-violet-200', GREY = 'bg-white/10 border border-white/15 text-white';
const sheets = [
  info2('ShieldCheck', VIOLET, 'Made with AI', 'The file carries a signed mark from the tool that made it, and the signature is valid.', [line('Sparkles', 'Made with', 'Example Image Tool'), line('BadgeCheck', 'Signed by', 'Example Company'), line('CalendarDays', 'Date', 'Jan 15, 2026')], 'Read from the original file (Content Credentials).'),
  info2('ShieldCheck', VIOLET, 'Parts made with AI', 'The signed mark says this video mixes real footage with parts made with AI.', [line('Video', 'Started as', 'A camera recording'), line('Sparkles', 'Edited with AI in', 'Example Video Tool'), line('CircleHelp', 'Which parts', 'The mark doesn’t say')], 'Read from the original file (Content Credentials).'),
  info2('User', VIOLET, 'The author says it’s AI', 'The author tagged this post as made with AI. SkyReels hasn’t checked the file for proof.', [line('Hash', 'Tag in the post', '#aiart')], 'Nothing else was used to decide this.'),
];
// "Check for AI": the ⋯ menu as it is, with one more row.
const mRow = (ic, t, cls = '', right = I('ChevronRight', 15, 2, 'opacity-50')) => `<div class="flex items-center gap-3 px-4 h-[44px] text-[13px] font-semibold ${cls}">${I(ic, 17)}<span class="flex-1">${t}</span>${right}</div>`;
const mBox = (rows, cls = 'bg-white/[.05] border-white/10 divide-white/[.06]') => `<div class="rounded-[16px] border divide-y ${cls}">${rows.join('')}</div>`;
const quick = (ic, t) => `<div class="h-[58px] rounded-[16px] bg-white/[.05] border border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold">${I(ic, 17)}${t}</div>`;
const seg = (ic, t, on) => `<span class="h-[28px] px-3 rounded-full flex items-center gap-1.5 text-[12px] font-bold ${on ? 'bg-white/10 text-blue-300' : 'text-zinc-400'}">${I(ic, 13)}${t}</span>`;
const handle = (t) => `<span class="text-blue-400">@${t}</span>`;
const menu = (checking) => sheet(`<div class="px-3 pt-4 pb-5 space-y-2.5">
  <div class="grid grid-cols-4 gap-2">${quick('Bookmark', 'Save')}${quick('Languages', 'Translate')}${quick('Clipboard', 'Copy text')}${quick('EyeOff', 'Hide')}</div>
  <div class="rounded-[16px] bg-white/[.05] border border-white/10 p-2.5 flex justify-between"><span class="rounded-full bg-black/25 p-[3px] flex">${seg('Timer', 'Stay', true)}${seg('ChevronsDown', '', false)}</span><span class="rounded-full bg-black/25 p-[3px] flex">${seg('RectangleVertical', 'Fill', true)}${seg('Proportions', '', false)}</span></div>
  <div class="rounded-[16px] bg-white/[.05] border border-white/10 h-[42px] grid grid-cols-2 divide-x divide-white/10 text-[12px] font-semibold"><span class="flex items-center justify-center gap-2">${I('Smile', 15)}Show more like this</span><span class="flex items-center justify-center gap-2">${I('Frown', 15)}Show less like this</span></div>
  ${mBox([checking ? mRow('ScanSearch', 'Checking the original file…', 'text-white/70', I('LoaderCircle', 16, 2.4, 'text-violet-300')) : mRow('ScanSearch', 'Check for AI')], 'bg-violet-500/[.10] border-violet-300/25')}
  ${mBox([mRow('BellOff', 'Mute this thread'), mRow('Funnel', 'Mute words &amp; tags'), mRow('VolumeX', `Mute ${handle('mateoruiz.bsky.social')}`)])}
  ${mBox([mRow('UserX', 'Block @mateoruiz.bsky.social'), mRow('TriangleAlert', 'Report post')], 'bg-red-500/[.07] border-red-500/30 divide-red-500/20 text-red-400')}</div>`);
const did = (ok, a, b) => `<div class="flex items-start gap-3 px-4 py-3"><span class="mt-0.5 ${ok ? 'text-violet-300' : 'text-zinc-500'}">${I(ok ? 'Check' : 'Minus', 16, 2.6)}</span><div class="min-w-0"><div class="text-[13.5px] font-semibold leading-snug">${a}</div><div class="text-[11.5px] text-zinc-500 leading-snug mt-0.5">${b}</div></div></div>`;
const none = info2('ScanSearch', GREY, 'No sign of AI found', 'That doesn’t mean it’s real. Most AI pictures and videos lose their mark before they are posted.', [did(false, 'Signed mark in the file', 'None'), did(false, 'What the author says', 'No AI hashtag')], 'SkyReels never guesses from how a picture looks.');
const found = info2('ShieldCheck', VIOLET, 'Made with AI', 'The file carries a signed mark from the tool that made it, and the signature is valid.', [did(true, 'Signed mark in the file', 'Example Image Tool · signed by Example Company'), did(false, 'What the author says', 'No AI hashtag')], 'The post keeps its AI tag from now on.');

const back = [['city', P.kai, T.made, 'made'], ['ocean', P.nora, T.parts, 'parts'], ['aurora', P.ana, T.says, 'says']];
const walk = ['forest', P.mateo, 'Early walk.'];
render(__dirname, {
  'ai-labels': ['Made with AI: the tag', 'Beside the social pill, only “AI”. Posts with no proof and no word from their author show nothing.', [
    col('Proved by the file', 'With a shield: a valid signed mark, all or part of it AI.', post(...back[0], 'A')),
    col('The author says so', 'The same colour, with a person: a clear hashtag such as #aiart.', post(...back[2], 'A')),
    col('With a long social pill', 'The pill keeps its words.', post(...back[1], 'A', '', 'Liked by sofir and 12 you follow')),
  ]],
  'ai-labels-details': ['Made with AI: why, with a tap on the tag', 'Each one says what it is based on.', [
    col('All of it is AI', 'The file carries a valid signed mark.', post(...back[0], 'A', sheets[0])),
    col('Parts of it are AI', 'The signed mark says it mixes both.', post(...back[1], 'A', sheets[1])),
    col('The author says so', 'A clear hashtag such as #aiart.', post(...back[2], 'A', sheets[2])),
  ]],
  'ai-check': ['“Check for AI”, in the post’s ⋯ menu', 'For a post with no tag: it looks through the whole original file, not only its beginning.', [
    col('1 · The option', 'In its own row, above the mute options.', post(...walk, 'says', '', menu(false))),
    col('2 · While it looks', 'In the same row; the menu stays open.', post(...walk, 'says', '', menu(true))),
    col('3a · Nothing found', 'The usual answer. It never says “it’s real”.', post(...walk, 'says', '', none)),
    col('3b · A mark found', 'What it found; the post gets its tag.', post(...walk, 'made', 'A', found)),
  ]],
}, { tag: 'mockup' });
