// Mockups (owner 2027-01-01): the words of Share's QR card, easier to read and with more style. The background is the one
// the app has (the photo out of focus, darkened). Run: node docs/design/drawers/qr-fonts.cjs
const path = require('path'), fs = require('fs');
const K = require('../kit.cjs');
const QRCode = require('qrcode');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..', '..');
const fonts = fs.readFileSync(path.join(ROOT, 'public/fonts/fonts.css'), 'utf8').replace(/url\((['"]?)\/?fonts\//g, `url($1file://${path.join(ROOT, 'public', 'fonts')}/`);
const { modules: m } = QRCode.create('https://bsky.app/profile/nora.walks.social/post/3lexample', { errorCorrectionLevel: 'M' });
let d = '';
for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(x, y)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
const qr = `<div class="q"><svg width="200" height="200" viewBox="0 0 ${m.size + 4} ${m.size + 4}" shape-rendering="crispEdges"><path d="${d}"/></svg></div>`;
const CLOUD = 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z';
const cloud = (s) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"><path d="${CLOUD}"/></svg>`;

const PEOPLE = [
  { name: 'Nora Walks', handle: 'nora.walks.social', pic: 'sunset', p: K.P.nora },
  { name: 'Lucía Fernández Fotografía', handle: 'lucia-fernandez.photography.social', pic: 'forest', p: K.P.lucia },
];
const STYLES = [
  ['today', 'Today', 'Name 16 px, username 12 px and a little see-through.'],
  ['A', 'A · Clear', 'The app’s own letter, much bigger: name 23, username 15. Nothing odd, only easier to read.'],
  ['B', 'B · With the username pill', 'The name big and the username in the glass pill it has all over the app.'],
  ['C', 'C · Magazine', 'The name in a serif letter (Newsreader, already in the app), elegant; the rest plain.'],
  ['D', 'D · Poster', 'The name in tight capitals, as big as it fits; the username spaced out.'],
  ['E', 'E · Technical', 'A name with character (Space Grotesk) and the username like code. Adds one letter to the app.'],
];
const card = (id, w) => `<div class="card ${id}"><div class="bg">${K.scene(w.pic, 300, 470)}</div><div class="dark"></div>
  <div class="who">${K.av(w.p, 52, 'ring')}<div class="nm">${w.name}</div><div class="hd"><span>@${w.handle}</span></div></div>${qr}<div class="f">${cloud(id === 'today' ? 20 : 22)}<span>SkyReels</span></div></div>`;
const html = `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&display=block"><style>${fonts}
*{box-sizing:border-box;margin:0} body{background:#0b0b0c;color:#fff;font-family:Inter,sans-serif;padding:32px;width:2012px;-webkit-font-smoothing:antialiased}
.row{display:flex;gap:28px;align-items:flex-start;margin-top:22px}.head{width:300px}.t{font-weight:900;font-size:17px}.n{font-size:12.5px;line-height:17px;color:#a1a1aa;margin-top:5px;height:52px}
.card{position:relative;width:300px;border-radius:28px;padding:24px;display:flex;flex-direction:column;align-items:center;gap:16px;overflow:hidden;flex-shrink:0}
.bg{position:absolute;inset:-40px;filter:blur(26px)}.bg svg{position:absolute;inset:0;width:100%;height:100%}.dark{position:absolute;inset:0;background:rgba(0,0,0,.42)}
.who,.q,.f{position:relative}.who{width:100%;text-align:center;display:flex;flex-direction:column;align-items:center}.card span.relative{display:inline-flex;align-items:center;justify-content:center;border-radius:50%;font-weight:800;border:2px solid rgba(255,255,255,.8)}
.q{background:#fff;padding:12px;border-radius:18px;height:224px}.f{display:flex;gap:7px;align-items:center;height:22px}.nm,.hd{max-width:100%}
.today .nm{margin-top:8px;font-weight:900;font-size:16px;line-height:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.today .hd{font-size:12px;line-height:15px;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.today .f{font-weight:900;font-size:13px;gap:6px}
.nm{margin-top:10px;text-wrap:balance;overflow-wrap:anywhere}.hd{white-space:nowrap}.hd span{display:inline-block}
.A .nm{font-weight:800;font-size:23px;line-height:27px;letter-spacing:-.02em}.A .hd{margin-top:3px;font-weight:600;font-size:15px;line-height:20px;opacity:.92}.A .f{font-weight:800;font-size:16px;letter-spacing:-.01em}
.B .nm{font-weight:800;font-size:23px;line-height:27px;letter-spacing:-.02em}.B .hd{margin-top:8px;height:28px;padding:0 12px;border-radius:14px;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.18);font-weight:700;font-size:13.5px;display:flex;align-items:center}.B .f{font-weight:800;font-size:16px;letter-spacing:-.01em}
.C .nm{font-family:Newsreader,serif;font-weight:500;font-size:30px;line-height:32px;letter-spacing:-.015em}.C .hd{margin-top:5px;font-weight:500;font-size:14.5px;line-height:20px;opacity:.92}.C .f{font-family:Newsreader,serif;font-weight:500;font-size:20px;letter-spacing:-.01em}
.D .nm{font-weight:900;font-size:36px;line-height:34px;letter-spacing:-.045em;text-transform:uppercase}.D .hd{margin-top:7px;font-weight:700;font-size:12.5px;line-height:18px;letter-spacing:.06em}.D .f{font-weight:900;font-size:16px;letter-spacing:-.02em;text-transform:uppercase}
.E .nm{font-family:'Space Grotesk';font-weight:700;font-size:25px;line-height:28px;letter-spacing:-.03em}.E .hd{margin-top:5px;font-family:'JetBrains Mono';font-weight:500;font-size:13.5px;line-height:20px;opacity:.95}.E .f{font-family:'Space Grotesk';font-weight:700;font-size:17px;letter-spacing:-.02em}
</style><div style="font-size:24px;font-weight:900">The words of the QR card</div><div style="font-size:13px;color:#a1a1aa;margin-top:4px">Above, a short name; below, a very long one: two lines at most, and a long username gets smaller to fit instead of being cut. The code and the background stay as they are.</div>
<div class="row">${STYLES.map(([, t, n]) => `<div class="head"><div class="t">${t}</div><div class="n">${n}</div></div>`).join('')}</div>
${PEOPLE.map((w, i) => `<div class="row" style="margin-top:${i ? 28 : 12}px">${STYLES.map(([id]) => card(id, w)).join('')}</div>`).join('')}`;
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await b.newPage({ viewport: { width: 2012, height: 1000 }, deviceScaleFactor: 2 });
  const file = path.join(__dirname, '.qr-fonts.html');
  fs.writeFileSync(file, `<!doctype html><meta charset="utf-8">${html}`);
  await p.goto('file://' + file, { waitUntil: 'networkidle' });
  await p.evaluate(async () => {
    await Promise.all(['700 20px "Space Grotesk"', '500 20px Newsreader', '500 20px "JetBrains Mono"', '800 20px Inter'].map((f) => document.fonts.load(f)));
    // What the app would do: words too wide get smaller.
    const fit = (el, min) => { for (let s = parseFloat(getComputedStyle(el).fontSize); el.firstChild.offsetWidth > el.clientWidth - parseFloat(getComputedStyle(el).paddingLeft) * 2 + 0.5 && s > min; s -= 0.25) el.style.fontSize = s + 'px'; };
    document.querySelectorAll('.card:not(.today)').forEach((c) => {
      const hd = c.querySelector('.hd'); hd.style.width = 'max-content'; fit(hd, 9);
      const nm = c.querySelector('.nm'), lines = () => nm.offsetHeight / parseFloat(getComputedStyle(nm).lineHeight);
      nm.style.overflowWrap = 'normal';
      for (let s = parseFloat(getComputedStyle(nm).fontSize), k = parseFloat(getComputedStyle(nm).lineHeight) / s; (lines() > 2.1 || nm.scrollWidth > nm.clientWidth + 0.5) && s > 15; s -= 0.5) { nm.style.fontSize = s + 'px'; nm.style.lineHeight = s * k + 'px'; }
    });
  });
  await p.screenshot({ path: path.join(__dirname, 'qr-fonts.png'), fullPage: true });
  fs.unlinkSync(file);
  await b.close();
})();
