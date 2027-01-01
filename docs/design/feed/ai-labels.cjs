// Mockups (owner 2027-01-01): how a post says its picture or video is made with AI. Only what can be proved or what
// the author says. Run: node docs/design/feed/ai-labels.cjs
const K = require('../kit.cjs');
const { I, P, scene, topBar, homePill, dock, page, phone, col, render, actions, shade, av, verified, sheet } = K;

const KINDS = {
  made: { icon: 'ShieldCheck', text: 'Made with AI', cls: 'bg-violet-500/30 border-violet-300/40 text-violet-50', dot: 'text-violet-200' },
  parts: { icon: 'ShieldCheck', text: 'Parts made with AI', cls: 'bg-violet-500/30 border-violet-300/40 text-violet-50', dot: 'text-violet-200' },
  says: { icon: 'User', text: 'Author says AI', cls: 'bg-white/10 border-white/15 text-white', dot: 'text-white/80' },
};
const chip = (k) => `<span class="inline-flex items-center gap-1.5 h-[24px] px-2.5 rounded-full border backdrop-blur text-[11px] font-bold whitespace-nowrap ${KINDS[k].cls}">${I(KINDS[k].icon, 12, 2.4)}${KINDS[k].text}</span>`;
const social = (t) => `<span class="inline-flex items-center gap-1.5 h-[24px] px-2.5 rounded-full bg-white/10 border border-white/5 backdrop-blur text-[11px] font-bold whitespace-nowrap">${I('Users', 12)}${t}</span>`;
const short = (k) => `<span class="inline-flex items-center gap-1 h-[20px] px-1.5 rounded-[7px] border backdrop-blur text-[10.5px] font-black ${KINDS[k].cls}">${I(KINDS[k].icon, 11, 2.5)}AI</span>`;

const info = (p, text, k, place, followers) => `<div class="absolute left-3 right-[62px] bottom-[26px] z-20 text-white">
  ${place === 'B' ? `<div class="mb-2">${chip(k)}</div>` : ''}
  <div class="flex items-center gap-2">${av(p, 36, 'ring-2 ring-black/30')}<span class="h-[22px] px-2.5 rounded-full bg-black/45 backdrop-blur text-[12px] font-bold flex items-center">${p.handle}</span>${verified}<span class="text-[12px] text-white/70">30m</span>${place === 'C' ? short(k) : ''}</div>
  <div class="mt-2 text-[14px] leading-[20px]">${text}</div>
  <div class="mt-2 flex items-center gap-1.5">${social(followers)}${place === 'A' ? chip(k) : ''}</div></div>`;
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
  info2('User', GREY, 'The author says it’s AI', 'The author tagged this post as made with AI. SkyReels hasn’t checked the file for proof.', [line('Hash', 'Tag in the post', '#aiart')], 'Nothing else was used to decide this.'),
  info2('SearchX', GREY, 'No AI mark found', 'This file carries no mark of where it came from. That doesn’t mean it’s real: most AI pictures and videos lose their mark before they are posted.', [], 'You only see this after choosing “Check for AI” in the ⋯ menu.'),
];
const back = [['city', P.kai, T.made, 'made'], ['ocean', P.nora, T.parts, 'parts'], ['aurora', P.ana, T.says, 'says'], ['forest', P.mateo, 'Early walk.', 'says']];
render(__dirname, {
  'ai-labels': ['Made with AI: where it goes', 'The same post with the longest notice. Posts with no proof and no word from their author show nothing.', [
    col('A · Beside the followers pill', 'With the other facts about the post.', post(...back[1], 'A')),
    col('B · Above the author', 'The first thing read.', post(...back[1], 'B')),
    col('C · A small tag after the time', 'The least room; the words come with a tap.', post(...back[1], 'C')),
  ]],
  'ai-labels-details': ['Made with AI: what a tap says', 'Purple with a shield = proved by the file. Grey with a person = the author says so.', [
    col('“Made with AI”', 'The file carries a valid signed mark.', post(...back[0], 'A', sheets[0])),
    col('“Parts made with AI”', 'The signed mark says it mixes both.', post(...back[1], 'A', sheets[1])),
    col('“Author says AI”', 'A clear hashtag such as #aiart.', post(...back[2], 'A', sheets[2])),
    col('⋯ menu, “Check for AI”', 'The whole file is read, and there is no mark.', post(...back[3], '', sheets[3])),
  ]],
}, { tag: 'mockup' });
