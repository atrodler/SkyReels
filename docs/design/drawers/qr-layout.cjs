// Mockups (owner 2027-01-01): Share's QR card with the letter of "D" (qr-fonts.cjs) and the username in its pill, in less
// height: the photo no longer takes a whole line for itself. Run: node docs/design/drawers/qr-layout.cjs
const path = require('path'), fs = require('fs');
const K = require('../kit.cjs');
const QRCode = require('qrcode');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..', '..');
const fonts = fs.readFileSync(path.join(ROOT, 'public/fonts/fonts.css'), 'utf8').replace(/url\((['"]?)\/?fonts\//g, `url($1file://${path.join(ROOT, 'public', 'fonts')}/`);
const LINK = 'https://bsky.app/profile/nora.walks.social/post/3lexample';
/** `hole`: the photo in the middle of the code. Measured with two readers, small, turned and blurred: with "M", as today, its
 *  bigger squares read as well or better than the denser "H" first drawn for option 3. */
const qr = (size, hole = '', level = 'M') => {
  const { modules: m } = QRCode.create(LINK, { errorCorrectionLevel: level });
  let d = '';
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(x, y)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
  return `<div class="q" style="width:${size}px;height:${size}px"><svg width="100%" height="100%" viewBox="0 0 ${m.size + 4} ${m.size + 4}" shape-rendering="crispEdges"><path d="${d}"/></svg>${hole ? `<span class="hole">${hole}</span>` : ''}</div>`;
};
const CLOUD = 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z';
const logo = (s = 20) => `<div class="f"><svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"><path d="${CLOUD}"/></svg><span>SKYREELS</span></div>`;
const PEOPLE = [
  { name: 'Nora Walks', handle: 'nora.walks.social', pic: 'sunset', p: K.P.nora },
  { name: 'Lucía Fernández Fotografía', handle: 'lucia-fernandez.photography.social', pic: 'forest', p: K.P.lucia },
];
const name = (w, max = 40) => `<div class="nm" data-max="${max}"><span>${w.name}</span></div>`;
const pill = (w, photo = 0) => `<div class="hd ${photo ? 'with' : ''}">${photo ? K.av(w.p, photo) : ''}<span>@${w.handle}</span></div>`;
const LAYOUTS = [
  ['now', 'The one before', 'D as you saw it, with the pill. The photo takes a line for itself.', (w) => `${K.av(w.p, 52, 'ring')}${name(w, 36)}${pill(w)}${qr(224)}${logo()}`],
  ['L1', '1 · Photo at the side', 'Photo, name and username in one block, to the left. Long names have less room.', (w) => `<div class="side">${K.av(w.p, 58, 'ring')}<div class="txt">${name(w, 32)}${pill(w)}</div></div>${qr(260)}${logo()}`],
  ['L2', '2 · Photo in the pill', 'The name across the whole width; the photo goes with the username.', (w) => `${name(w, 46)}${pill(w, 26)}${qr(260)}${logo()}`],
  ['L3', '3 · Photo in the code', 'The photo in the middle of the QR: no line for it. The code is denser.', (w) => `${name(w, 46)}${pill(w)}${qr(260, K.av(w.p, 50), 'H')}${logo()}`],
  ['L4', '4 · Two lines only', 'The name above; below, the username and the cloud share a line.', (w) => `${name(w, 46)}${qr(260)}<div class="end">${pill(w, 26)}<svg width="26" height="26" viewBox="0 0 24 24" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"><path d="${CLOUD}"/></svg></div>`],
];
const cloud = (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"><path d="${CLOUD}"/></svg>`;
/** 3 and 4 together (owner): the photo in the code, and only two lines. */
const MIX = [
  LAYOUTS[3], LAYOUTS[4],
  ['M1', 'A · The two as they are', 'The name above, the photo in the code, the username and the cloud below. The code is no longer dense.', (w) => `${name(w, 46)}${qr(260, K.av(w.p, 50))}<div class="end">${pill(w)}${cloud(26)}</div>`],
  ['M2', 'B · With the word SkyReels', 'The same, with the whole logo when there is room; with a long username, only the cloud.', (w) => `${name(w, 46)}${qr(260, K.av(w.p, 50))}<div class="end">${pill(w)}${w.handle.length < 22 ? logo(20) : cloud(26)}</div>`],
  ['M3', 'C · The code first', 'The code on top and all the words together under it, to the left.', (w) => `${qr(260, K.av(w.p, 50))}<div class="left">${name(w, 46)}</div><div class="end" style="margin-top:8px">${pill(w)}${w.handle.length < 22 ? logo(20) : cloud(26)}</div>`],
];
/** So that the code says "a post" and not "a profile" (owner): the same card, something of the post's own in it. */
const POSTS = [
  { ...PEOPLE[0], kind: 'Video', words: 'The whole bay went pink for a minute' },
  { ...PEOPLE[1], kind: 'Photo', words: 'Morning fog between the pines, before the town wakes up' },
];
const play = '<svg class="play" width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="rgba(0,0,0,.55)"/><path d="M9.5 7.5v9l7-4.5z" fill="#fff"/></svg>';
const thumb = (w) => `<div class="thumb">${K.scene(w.pic, 300, 360)}${w.kind === 'Video' ? play : ''}</div>`;
const kind = (w, size = 12) => `${K.I(w.kind === 'Video' ? 'Play' : 'Image', size, 2.5, '', w.kind === 'Video' ? { fill: 'currentColor' } : {})}`;
const over = (w) => `<div class="over">${kind(w)}<span>${w.kind} by</span></div>`;
const foot = (w, photo = 0) => `<div class="end" style="margin-top:8px">${pill(w, photo)}${w.handle.length < 22 ? logo(20) : cloud(26)}</div>`;
const code = (w, middle, edge = '') => qr(260, middle).replace('<div class="q"', `<div class="q ${edge ? 'edged' : ''}"`).replace(/<\/div>$/, `${edge}</div>`);
const label = (w) => `<div class="edge">${kind(w, 11)}<span>${w.kind} by</span></div>`;
const KINDS = [
  ['M3', 'Today', 'Only the person is named: it reads as a profile.', (w) => `${code(w, K.av(w.p, 50))}${name(w, 46)}${foot(w)}`],
  ['M3', 'A · The post in the code', 'The post itself, in focus, where the author’s photo was; that photo goes to the username’s pill.', (w) => `${code(w, thumb(w)).replace('"hole"', '"hole sq"')}${name(w, 46)}${foot(w, 24)}`],
  ['M3', 'B · It says it', 'A small line over the name: “Video by”, “Photo by”, “Post by”.', (w) => `${code(w, K.av(w.p, 50))}${over(w)}${name(w, 46)}${foot(w)}`],
  ['M3', 'C · A label on the edge', 'The same words on the white box’s edge: the card is almost as short as today.', (w) => `${code(w, K.av(w.p, 50), label(w))}${name(w, 46)}${foot(w)}`],
  ['M3', 'D · A and C together', 'The post is seen and named, almost as short as today; the author’s photo in the pill.', (w) => `${code(w, thumb(w), label(w)).replace('"hole"', '"hole sq"')}${name(w, 46)}${foot(w, 24)}`],
  ['M3', 'E · The post’s words', 'What the post says, in big, instead of the name; the author only in the pill. Without words, the name.', (w) => `${code(w, thumb(w)).replace('"hole"', '"hole sq"')}<div class="says">${w.words}</div>${foot(w, 24)}`],
];
/** As today, with a pill like C's on the top edge (owner). `icon`: what the post is. */
const tag = (words, icon = '', at = 'top') => `<div class="edge ${at}">${icon}<span>${words}</span></div>`;
const tagged = (t, n, words, at) => ['M3', t, n, (w) => `${code(w, K.av(w.p, 50), words(w)).replace('q edged', at === 'low' ? 'q edged' : 'q')}${name(w, 46)}${foot(w)}`];
const TAGS = [
  tagged('1 · Post by', 'Your idea, only the words.', () => tag('Post by')),
  tagged('2 · Posted by', 'The other words.', () => tag('Posted by')),
  tagged('3 · With a symbol', 'The same words; the symbol says what it is: video, photo or text.', (w) => tag('Post by', kind(w, 11))),
  tagged('4 · Words that stand alone', 'Without “by”, which at the top is far from the name: “Video post”, “Photo post”, “Post”.', (w) => tag(`${w.kind} post`, kind(w, 11))),
  tagged('5 · Below, by the name', 'The same as 3 on the lower edge: it reads at once, “Post by Nora Walks”.', (w) => tag('Post by', kind(w, 11), 'low'), 'low'),
];
const SHEETS = {
  'qr-layout': ['The QR card in less height', 'In 1 to 4 the margins are narrower too, so the code is bigger than before (260 instead of 224) in a shorter card. Above, a short name; below, a very long one.', LAYOUTS],
  'qr-mix': ['The QR card: 3 and 4 together', 'The two you liked, and three ways to join them. Above, a short name; below, a very long one.', MIX],
  'qr-post': ['The QR card says it is a post', 'The same card, five ways. Above, a video with a short name; below, a photo with a very long one. A profile’s and a feed’s card stay as today.', KINDS, POSTS],
  'qr-post-tag': ['Today’s QR card with a pill that says it is a post', 'At the top it uses the margin that is already there. Above, a video with a short name; below, a photo with a very long one.', TAGS, POSTS],
};
const widthOf = (n) => n * 300 + (n - 1) * 28 + 64;
const page = ([title, sub, LAYOUTS, people = PEOPLE]) => `<style>${fonts}
*{box-sizing:border-box;margin:0} body{background:#0b0b0c;color:#fff;font-family:Inter,sans-serif;padding:32px;width:${widthOf(LAYOUTS.length)}px;-webkit-font-smoothing:antialiased}
.row{display:flex;gap:28px;align-items:flex-start}.head{width:300px}.t{font-weight:900;font-size:17px}.n{font-size:12.5px;line-height:17px;color:#a1a1aa;margin-top:5px;height:40px}.h{font-size:12px;font-weight:700;color:#a1a1aa;margin-top:10px;text-align:center}
.card{position:relative;width:300px;border-radius:28px;padding:20px 20px 16px;display:flex;flex-direction:column;align-items:center;overflow:hidden}
.bg{position:absolute;inset:-40px;filter:blur(26px)}.bg svg{position:absolute;inset:0;width:100%;height:100%}.dark{position:absolute;inset:0;background:rgba(0,0,0,.42)}
.in{position:relative;width:100%;display:flex;flex-direction:column;align-items:center}.in span.relative{display:inline-flex;align-items:center;justify-content:center;border-radius:50%;flex-shrink:0;font-weight:800}.ring{border:2px solid rgba(255,255,255,.8)}
.q{position:relative;background:#fff;padding:10px;border-radius:20px;margin:14px 0 11px}.hole{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:4px;background:#fff;border-radius:50%;display:flex}
.f{display:flex;gap:6px;align-items:center;height:20px;font-weight:900;font-size:15px;letter-spacing:-.02em}
.nm{width:100%;text-align:center;font-weight:900;letter-spacing:-.045em;text-transform:uppercase;text-wrap:balance}
.hd{margin-top:8px;height:28px;max-width:100%;padding:0 12px;border-radius:14px;background:rgba(0,0,0,.38);border:1px solid rgba(255,255,255,.18);font-weight:700;font-size:13.5px;display:inline-flex;align-items:center;gap:7px;white-space:nowrap}.hd>span:last-child{display:inline-block}
.with{height:34px;border-radius:17px;padding:0 13px 0 3px}
.side{width:100%;display:flex;align-items:center;gap:12px}.txt{flex:1;min-width:0;display:flex;flex-direction:column;align-items:flex-start}.side .nm{text-align:left}.side .hd{margin-top:5px;height:26px;padding:0 10px}
.end{width:100%;display:flex;align-items:center;justify-content:space-between;gap:10px}.end .hd{margin-top:0;min-width:0}.end svg{flex-shrink:0}
.M3{padding-bottom:18px}.M3 .q{margin:0 0 13px}.left{width:100%}.left .nm{text-align:left}.M1 .hd,.M2 .hd{height:30px;border-radius:15px}
.hole.sq{border-radius:13px}.thumb{position:relative;width:46px;height:56px;border-radius:9px;overflow:hidden}.thumb>svg:first-child{position:absolute;inset:0;width:100%;height:100%}.play{position:absolute;left:12px;top:17px}
.over{display:flex;align-items:center;gap:5px;height:14px;margin-bottom:5px;font-size:11.5px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;color:rgba(255,255,255,.85)}
.edge{position:absolute;left:50%;bottom:-11px;transform:translateX(-50%);height:23px;padding:0 11px;border-radius:12px;background:#111;color:#fff;display:flex;align-items:center;gap:5px;font-size:10.5px;font-weight:800;letter-spacing:.07em;text-transform:uppercase;white-space:nowrap}.edge.top{bottom:auto;top:-11px}.M3 .edged{margin-bottom:18px}
.says{width:100%;text-align:center;font-weight:900;font-size:21px;line-height:23px;letter-spacing:-.03em;text-wrap:balance;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.M3 .with{height:30px;border-radius:15px;padding:0 12px 0 3px}
.now{padding:24px}.now .nm{margin-top:10px}.now .q{padding:12px;border-radius:18px;margin:16px 0}
</style><div style="font-size:24px;font-weight:900">${title}</div><div style="font-size:13px;color:#a1a1aa;margin:4px 0 20px">${sub}</div>
<div class="row">${LAYOUTS.map(([, t, n]) => `<div class="head"><div class="t">${t}</div><div class="n">${n}</div></div>`).join('')}</div>
${people.map((w, i) => `<div class="row" style="margin-top:${i ? 26 : 14}px">${LAYOUTS.map(([id, , , draw], n) => `<div><div class="card ${id}" data-id="${id}-${n}-${i}"><div class="bg">${K.scene(w.pic, 300, 470)}</div><div class="dark"></div><div class="in">${draw(w)}</div></div><div class="h"></div></div>`).join('')}</div>`).join('')}`;
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 1676, height: 1000 }, deviceScaleFactor: 2 });
  const only = process.argv[2];
  for (const [out, sheet] of Object.entries(SHEETS)) {
  if (only && out !== only) continue;
  await p.setViewportSize({ width: widthOf(sheet[2].length), height: 1000 });
  const file = path.join(__dirname, `.${out}.html`);
  fs.writeFileSync(file, `<!doctype html><meta charset="utf-8">${page(sheet)}`);
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.evaluate(async () => {
    await document.fonts.load('900 20px Inter');
    // What the app would do: as big as it fits. One line down to 26 px, else two lines; the username smaller, never cut.
    document.querySelectorAll('.nm').forEach((el) => {
      const t = el.firstChild, max = +el.dataset.max, set = (s, lh) => { el.style.fontSize = s + 'px'; el.style.lineHeight = s * lh + 'px'; };
      el.style.whiteSpace = 'nowrap';
      for (let s = max; s >= 24; s -= 0.5) { set(s, 1); if (t.offsetWidth <= el.clientWidth) return; }
      el.style.whiteSpace = '';
      for (let s = max * 0.75; s > 12; s -= 0.5) { set(s, 0.98); if (t.getClientRects().length <= 2 && t.offsetWidth <= el.clientWidth) return; }
    });
    const wide = (el) => { const r = el.getBoundingClientRect(), t = el.lastElementChild.getBoundingClientRect(); return t.right > r.right - 10; };
    document.querySelectorAll('.hd').forEach((el) => { for (let s = 13.5; s > 8 && wide(el); s -= 0.25) el.style.fontSize = s + 'px'; });
    document.querySelectorAll('.card').forEach((c) => { c.nextElementSibling.textContent = `${Math.round(c.offsetHeight)} px tall`; });
  });
  await p.screenshot({ path: path.join(__dirname, `${out}.png`), fullPage: true });
  if (process.env.CARDS) for (const c of await p.locator('.card').all()) await c.screenshot({ path: path.join(process.env.CARDS, `${out}-${await c.getAttribute('data-id')}.png`) });
  fs.unlinkSync(file);
  }
  await b.close();
})();
