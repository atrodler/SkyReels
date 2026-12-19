// Owner 2026-12-15: instead of "Original Sound", the pill under a post's text could say something real and social —
// who of the people I follow liked the post, who of them follow the author, or how many people follow the author.
//  social-pill.png
// Run: node docs/history/design/round-12-15/round3.cjs
const path = require('path');
const { chromium } = require('playwright');
const { W, PH, LUCIA, ME, BOB, svg, I, handlePill, dock, phone, page, note } = require('./parts.cjs');

Object.assign(I, {
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  close: '<path d="M18 6 6 18M6 6l12 12"/>',
});
const av = (bg, s = 26, extra = '') => `<div class="rounded-full shrink-0 ${extra}" style="width:${s}px;height:${s}px;background:${bg}"></div>`;
const sideActions = (bottom = 96) => `<div class="absolute z-20 right-3 flex flex-col items-center gap-3 text-white" style="bottom:${bottom}px">${svg(I.more, 20)}${[['heart', '345'], ['msg', '3'], ['repeat', '12'], ['share', '']].map(([i, n]) => `<div class="flex flex-col items-center gap-1"><div class="w-11 h-11 rounded-full bg-black/40 border border-white/15 flex items-center justify-center">${svg(I[i], 19)}</div>${n ? `<span class="text-[10px] font-bold">${n}</span>` : ''}</div>`).join('')}</div>`;
const shade = `<div class="absolute inset-x-0 bottom-0 h-[50%] bg-gradient-to-t from-black/85 to-transparent"></div>`;
const SH = 560;

/** The same pill as today (22 px, glass), with up to 3 small overlapping faces before the text. */
const pill = (ic, text, faces = [], color = 'text-white') => `<div class="mt-2 inline-flex items-center gap-1.5 h-[22px] pl-1 pr-2.5 rounded-full bg-white/5 backdrop-blur-md border border-white/5 text-[10px] font-medium ${color}">
  ${faces.length ? `<span class="flex -space-x-1.5">${faces.map((f) => av(f, 16, 'border border-black/60')).join('')}</span>` : `<span class="pl-1.5">${svg(I[ic], 10)}</span>`}
  <span class="truncate max-w-[220px] text-white">${text}</span></div>`;
const caption = (text, pillHtml) => `<div class="absolute z-20 left-3 right-16 bottom-[70px]">
  <div class="flex items-center gap-2">${av(BOB, 34)}${handlePill('bob.mock.test')}<span class="text-[11px] text-zinc-300">3h</span></div>
  ${text ? `<div class="text-[12.5px] mt-2">${text}</div>` : ''}${pillHtml}</div>`;
const postBg = (bg) => `<div class="absolute inset-0" style="background:${bg}"></div>${shade}`;
const post = (bg, text, pillHtml, label, sub, extra = '') => phone(`${postBg(bg)}${sideActions(84)}${caption(text, pillHtml)}${extra}${dock(0)}`, label, sub, SH);

const b = (t) => `<b class="font-bold">${t}</b>`;
const TODAY = pill('music', 'Original Sound • Bob Rivera');
const LIKED = pill('heart', `Liked by ${b('Lucía')}, ${b('Kenji')} and 3 others you follow`, [LUCIA, ME, BOB]);
const FOLLOWED = pill('users', `Followed by ${b('Ana')}, ${b('Tom')} and 12 others you follow`, [BOB, LUCIA, ME]);
const COUNT = pill('users', `${b('8,902')} followers`);
const COUNT_MINE = pill('users', `You follow · ${b('8,902')} followers`);

// The drawer a tap opens: the people behind the pill.
const who = (title, rows) => `<div class="absolute inset-0 z-30 bg-black/50"></div>
  <div class="absolute z-40 inset-x-0 bottom-0 rounded-t-[28px] bg-[#111] border-t border-white/10 pb-16">
    <div class="w-10 h-1 rounded-full bg-white/20 mx-auto mt-2.5"></div>
    <div class="flex items-center justify-between px-4 pt-3 pb-2"><span class="text-[15px] font-extrabold">${title}</span><span class="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">${svg(I.close, 14)}</span></div>
    <div class="mx-3 rounded-2xl bg-white/[0.04] border border-white/10 divide-y divide-white/5">${rows.map(([n, h, bg]) => `<div class="flex items-center gap-3 px-3 py-2.5">${av(bg, 36)}<div class="flex-1 min-w-0"><div class="text-[13px] font-bold">${n}</div><div class="text-[11px] text-zinc-500">@${h}</div></div><span class="h-7 px-3 rounded-full bg-white/10 text-[11px] font-bold flex items-center">Following</span></div>`).join('')}</div></div>`;
const WHO = who('Liked by people you follow', [['Lucía Fernández', 'lucia.photo', LUCIA], ['Kenji Mori', 'kenji.art', ME], ['Ana Costa', 'anacosta.bsky.social', BOB], ['Tom Field', 'tomfield.dev', LUCIA]]);

const order = `<div style="width:${W}px"><div class="text-[12px] font-black uppercase tracking-widest text-zinc-200">Which one shows</div><div class="text-[12px] text-zinc-500 mb-2 leading-tight min-h-[46px]">One pill per post, the first that applies. All of it is Bluesky's real data</div>
  <div class="rounded-[22px] bg-white/[0.03] border border-white/10 p-4 flex flex-col gap-4 text-[12px] leading-snug">
    ${[['1', 'Liked by people you follow', 'If someone I follow liked this post. Bluesky gives the post\'s likes with whether I follow each one (getLikes); asked only for the post on screen, once.', LIKED],
       ['2', 'Followed by people you follow', 'If I don\'t follow the author yet and some of my follows do (Bluesky\'s "known followers", the same as on a profile).', FOLLOWED],
       ['3', 'How many follow the author', 'Otherwise: the author\'s followers. "You follow ·" in front when I already follow them.', COUNT_MINE]]
      .map(([n, t, d, p]) => `<div class="flex gap-3"><span class="w-6 h-6 rounded-full bg-white text-black text-[11px] font-black flex items-center justify-center shrink-0">${n}</span><div class="min-w-0"><div class="font-extrabold text-white">${t}</div><div class="text-zinc-500 mt-0.5">${d}</div><div class="scale-[0.95] origin-left">${p}</div></div></div>`).join('')}
    <div class="text-zinc-500 border-t border-white/10 pt-3">A tap opens the people behind it (my follows who liked it / who follow the author) — or the author's Followers for the count. While it loads, the space stays empty: the name and text never jump.</div>
  </div></div>`;

const html = page('Posts · a pill that says something real',
  'Instead of "Original Sound": a short social line about the post or its author, with the faces of the people it names. Liked by people I follow → followed by people I follow → how many follow the author.',
  [post(PH.sea, 'Golden hour at the old harbour', TODAY, 'Today', 'Always "Original Sound" + the author: not real'),
   post(PH.sunset, 'Last night\'s show, what a set', LIKED, 'P1 · Liked by people you follow', 'Faces of up to 3 of them; the names of the first two'),
   post(PH.night, 'New piece about the city at night', FOLLOWED, 'P2 · Followed by people you follow', 'Someone I don\'t follow yet, followed by people I do'),
   post(PH.forest, '', COUNT, 'P3 · How many follow them', 'Nobody I follow is involved: the author\'s followers. No text: the pill sits under the name'),
   post(PH.sunset, 'Last night\'s show, what a set', LIKED, 'Tap the pill', 'Who of my follows liked it, in the Followers drawer\'s look', WHO),
   order]);

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const pg = await browser.newPage({ viewport: { width: 1800, height: 900 }, deviceScaleFactor: 1 });
  await pg.setContent(html, { waitUntil: 'networkidle' });
  await pg.waitForTimeout(1200);
  const body = await pg.locator('body').boundingBox();
  await pg.screenshot({ path: path.join(__dirname, 'social-pill.png'), fullPage: true, clip: { x: 0, y: 0, width: Math.ceil(body.width), height: Math.ceil(body.height) } });
  await browser.close();
  console.log('done');
})();
