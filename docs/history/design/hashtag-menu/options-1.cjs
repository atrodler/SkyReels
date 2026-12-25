// Hashtag menu (owner 2026-12-25): the small drawer a tap on a hashtag opens. Icons left or right.
//   node docs/history/design/hashtag-menu/options-1.cjs
const { I, P, scene, topBar, homePill, dock, page, actions, postInfo, shade, sheet, phone, col, render } = require('../../../design/kit.cjs');

const blue = (t) => `<span class="text-blue-400">${t}</span>`;
const icon = (n) => I(n, 18, 1.9, 'text-zinc-300 flex-shrink-0');
const CARD = 'rounded-2xl bg-white/5 border border-white/5 divide-y divide-white/5 overflow-hidden';
/** One row; `side` is where its icon goes. */
const row = (ic, text, side) => `<div class="flex items-center gap-3.5 px-4 h-[50px] text-[14px] font-semibold">
  ${side === 'left' ? icon(ic) : ''}<span class="flex-1 min-w-0 truncate">${text}</span>${side === 'right' ? icon(ic) : ''}</div>`;
const rows = (side, { tag = '#landscape', who = '@kai.photo', muted = false, copied = false } = {}) => [
  [row('Search', `See ${blue(tag)} posts`, side), ...(who ? [row('UserSearch', `See ${blue(tag)} posts by ${who}`, side)] : [])],
  [row('SquarePen', `Post with ${blue(tag)}`, side)],
  [row(copied ? 'Check' : 'Copy', copied ? 'Copied' : `Copy ${blue(tag)}`, side)],
  [row(muted ? 'Volume2' : 'VolumeX', `${muted ? 'Unmute' : 'Mute'} ${blue(tag)}`, side)],
].map((g) => `<div class="${CARD}">${g.join('')}</div>`).join('');

const TEXT = `First light over the valley. Worth the 5 am alarm ${blue('#landscape')} ${blue('#hiking')}`;
const screen = (body, text = TEXT) => phone(`${page(`${scene('sunset')}${topBar(homePill('Photos'))}${shade}${actions({ likes: '345' })}${postInfo(P.kai, text)}`)}${dock(0)}
  ${sheet(`<div class="px-4 pt-3 pb-8 space-y-2">${body}</div>`, { cls: 'bg-[#0a0a0a]/85' })}`);
const title = `<div class="flex items-center justify-center pb-2 text-[16px] font-bold">#landscape</div>`;

const small = (name, body) => `<div class="mb-5"><div class="text-[11px] font-bold text-zinc-400 mb-2">${name}</div><div class="rounded-[24px] bg-[#0f0f10] border border-white/10 p-3 space-y-2">${body}</div></div>`;
const LONG = '#photographyoftheday';
const cases = `<div class="w-[390px]">
  ${small('Long hashtag and handle: one line, cut at the end', `<div class="${CARD}">${row('Search', `See ${blue(LONG)} posts`, 'left')}${row('UserSearch', `See ${blue(LONG)} posts by @luciaf.bsky.social`, 'left')}</div>`)}
  ${small('My own post', `<div class="${CARD}">${row('Search', `See ${blue('#landscape')} posts`, 'left')}${row('UserSearch', `See my ${blue('#landscape')} posts`, 'left')}</div>`)}
  ${small('After "Copy"', `<div class="${CARD}">${row('Check', 'Copied', 'left')}</div>`)}
  ${small('A hashtag I already muted', `<div class="${CARD}">${row('Volume2', `Unmute ${blue('#landscape')}`, 'left')}</div>`)}
</div>`;

render(__dirname, {
  'options-1': ['Hashtag menu', 'A tap on a hashtag opens this small drawer: search, post, copy and mute, each group in its own box.', [
    col('A · Icons on the left', 'Like the post menu and the profile menu.', screen(rows('left'))),
    col('B · Icons on the right', 'The words line up at the left edge.', screen(rows('right'))),
    col('C · Icons on the left, with a title', 'The hashtag on top.', screen(title + rows('left'))),
    col('Special cases (the same in A, B and C)', 'Drawn with the icons on the left.', cases),
  ]],
}, { tag: 'round 1 · options' });
