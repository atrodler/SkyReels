// Mockups (owner 2027-01-01): calmer backgrounds for Share's QR card, whatever the photo's colours. "Today" uses the app's
// own sums (hooks/useAvatarColor.ts, utils/qrCard.ts). Run: node docs/design/drawers/qr-colors.cjs
const path = require('path');
const K = require('../kit.cjs');
const QRCode = require('qrcode');
const { chromium } = require('playwright');
const fs = require('fs');
const S = 300;
const extra = {
  portrait: `<rect width="300" height="300" fill="#b9b8b6"/><rect width="300" height="120" fill="#cfcecb"/><circle cx="150" cy="120" r="58" fill="#8d8a87"/><path d="M40 300 Q50 190 150 190 T260 300Z" fill="#4b4a4a"/>`,
  lime: `<rect width="300" height="300" fill="#e9edcf"/><circle cx="110" cy="130" r="80" fill="#c3cf7f"/><circle cx="205" cy="200" r="62" fill="#8ea05a"/><path d="M0 250 Q150 210 300 260 V300 H0Z" fill="#6f7d4c"/>`,
  rose: `<rect width="300" height="300" fill="#f3e3e1"/><circle cx="150" cy="150" r="88" fill="#dfb3b4"/><circle cx="150" cy="150" r="46" fill="#c58f95"/>`,
};
const svg = (name) => `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">${extra[name] || K.scene(name, S, S).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg>`;
const who = [
  ['portrait', 'Nora Walks', 'nora.walks.social', 'A black and white photo'], ['lime', 'Mateo Ruiz', 'mateoruiz.bsky.social', 'Soft greens'],
  ['rose', 'Lucía Fernández', 'luciaf.bsky.social', 'Pale pink'], ['sunset', 'Kai Mendes', 'kai.photo', 'Strong colours'], ['aurora', 'Ana · ilustración', 'ana.ilustra.art', 'Mostly black'],
].map(([pic, name, handle, kind]) => ({ name, handle, kind, src: 'data:image/svg+xml;base64,' + Buffer.from(svg(pic)).toString('base64') }));
const qr = (link) => {
  const { modules: m } = QRCode.create(link, { errorCorrectionLevel: 'M' });
  let d = '';
  for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(x, y)) d += `M${x + 2} ${y + 2}h1v1h-1z`;
  return `<svg width="200" height="200" viewBox="0 0 ${m.size + 4} ${m.size + 4}" shape-rendering="crispEdges"><path d="${d}"/></svg>`;
};
const rows = [
  ['today', 'Today', 'Every colour is pushed to at least 60% strength and mixed with a second one. A grey photo gets a colour it never had; soft greens turn neon.'],
  ['A', 'A · The profile’s colour, calm', 'Its real colour, never stronger than in the photo, in a deep tone. Grey stays grey. White words always read well.'],
  ['B', 'B · The photo itself, blurred', 'The photo enlarged, out of focus and darkened as much as the words need. Each card is different.'],
  ['C', 'C · Dark, with a glow', 'The app’s own black, and the profile’s colour as a soft light behind the photo.'],
  ['D', 'D · Light paper', 'A very pale tint of its colour with dark words. The best one to print.'],
];
const html = `<style>${fs.readFileSync(path.join(K.ROOT || path.join(__dirname, '..', '..', '..'), 'public/fonts/fonts.css'), 'utf8').replace(/url\((['"]?)\/?fonts\//g, `url($1file://${path.join(__dirname, '..', '..', '..', 'public', 'fonts')}/`)}
*{box-sizing:border-box;margin:0} body{background:#0b0b0c;color:#fff;font-family:Inter,sans-serif;padding:32px;width:1420px}
.row{display:grid;grid-template-columns:230px repeat(5,212px);gap:0 18px;margin-top:30px;align-items:center} .t{font-weight:900;font-size:17px;line-height:22px}.n{font-size:12.5px;line-height:18px;color:#a1a1aa;margin-top:8px}
.slot{width:210px;height:307px}.card{zoom:.7;width:300px;height:438px;border-radius:28px;padding:24px;display:flex;flex-direction:column;align-items:center;gap:16px;position:relative;overflow:hidden}
.card>*{position:relative}.av{width:52px;height:52px;border-radius:50%;border:2px solid rgba(255,255,255,.8);object-fit:cover;display:block;margin:0 auto 8px}.nm{font-weight:900;font-size:16px;line-height:20px}.hd{font-size:12px;line-height:16px;opacity:.8}
.q{background:#fff;padding:12px;border-radius:18px;height:224px}.f{display:flex;gap:6px;align-items:center;font-weight:900;font-size:13px;height:20px}.k{font-size:12px;color:#a1a1aa;text-align:center;width:210px}</style>
<div style="font-size:24px;font-weight:900">The QR card’s background</div><div style="font-size:13px;color:#a1a1aa;margin-top:4px">The same five profiles in every row. Only the background changes: size, photo, name and code stay as they are.</div>
<div class="row" style="align-items:end"><div></div>${who.map((w) => `<div class="k">${w.kind}</div>`).join('')}</div>
${rows.map(([id, t, n], r) => `<div class="row" style="margin-top:${r ? 26 : 10}px"><div><div class="t">${t}</div><div class="n">${n}</div></div>${who.map((w, i) => `<div class="slot"><div class="card" data-way="${id}" data-who="${i}"><div style="text-align:center"><img class="av" src="${w.src}"><div class="nm">${w.name}</div><div class="hd">@${w.handle}</div></div><div class="q">${qr('https://bsky.app/profile/' + w.handle)}</div><div class="f"><svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>SkyReels</div></div></div>`).join('')}</div>`).join('')}`;

/** Runs in the page: reads each photo as the app does and paints every card. */
const paint = async (srcs) => {
  const read = async (src) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = c.height = 12;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0, 12, 12);
    const d = x.getImageData(0, 0, 12, 12).data;
    let t = [0, 0, 0], all = [0, 0, 0], W = 0;
    for (let i = 0; i < d.length; i += 4) {
      const p = [d[i], d[i + 1], d[i + 2]], mx = Math.max(...p), mn = Math.min(...p), w = (0.05 + (mx - mn) / 255) * (mx > 40 && mn < 235 ? 1 : 0.1);
      p.forEach((v, k) => { t[k] += v * w; all[k] += v / 144; }); W += w;
    }
    const real = t.map((v) => v / W), mx = Math.max(...real);
    return { real, all, app: mx < 150 ? real.map((v) => v * 150 / mx) : real };
  };
  const hue = (c) => { const [r, g, b] = c.map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2; return [d ? ((mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360 : 0, d ? d / (1 - Math.abs(2 * l - 1)) : 0]; };
  const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), un = (v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055);
  const lch = (c) => { const [r, g, b] = c.map(lin), q = Math.cbrt; const l = q(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = q(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = q(.0883024619 * r + .2817188376 * g + .6299787005 * b); const A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s; return [Math.hypot(A, B), Math.atan2(B, A) * 180 / Math.PI]; };
  const rgbOf = (css) => { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d'); x.fillStyle = css; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const lum = (c) => { const [r, g, b] = c.map(lin); return .2126 * r + .7152 * g + .0722 * b; };
  const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + .05) / (y + .05); };
  const log = [];
  for (const [i, src] of srcs.entries()) {
    const { real, all, app } = await read(src), [h, s] = hue(app), [C, H] = lch(real);
    const card = (w) => document.querySelector(`[data-way="${w}"][data-who="${i}"]`);
    const ok = (L, c, turn = 0) => `oklch(${L} ${c} ${H + turn})`;
    const sat = Math.max(.6, Math.min(.9, s)), today = [`hsl(${h} ${sat * 100}% 52%)`, `hsl(${h + 40} ${Math.min(.95, sat + .05) * 100}% 48%)`];
    card('today').style.background = `linear-gradient(170deg,${today})`;
    const calm = Math.min(C * 1.05, .1), a = [ok(.44, calm), ok(.27, calm * .8)];
    card('A').style.background = `linear-gradient(170deg,${a})`;
    // As dark as white words need (6:1 on the photo's average), never less than 35%.
    let dark = .35; while (contrast([255, 255, 255], all.map((v) => v * (1 - dark))) < 6 && dark < .8) dark += .02;
    card('B').insertAdjacentHTML('afterbegin', `<div style="position:absolute;inset:-60px;background:url('${src}') center/cover;filter:blur(34px) saturate(1.15)"></div><div style="position:absolute;inset:0;background:linear-gradient(rgba(0,0,0,${dark}),rgba(0,0,0,${Math.min(.85, dark + .12)}))"></div>`);
    card('C').style.background = `radial-gradient(120% 62% at 50% 0%, ${ok(.46, Math.min(C * 1.15, .12))} 0%, ${ok(.25, calm * .6)} 48%, #0b0b0d 100%)`;
    card('C').style.boxShadow = 'inset 0 0 0 1px rgba(255,255,255,.12)';
    const d = [ok(.96, Math.min(C * .3, .025)), ok(.9, Math.min(C * .5, .045))];
    Object.assign(card('D').style, { background: `linear-gradient(170deg,${d})`, color: ok(.24, Math.min(C * .5, .05)) });
    card('D').querySelector('.av').style.borderColor = '#fff';
    const W = [255, 255, 255], f = (n) => n.toFixed(1);
    log.push({ today: today.map((c) => f(contrast(W, rgbOf(c)))).join('/'), A: a.map((c) => f(contrast(W, rgbOf(c)))).join('/'), B: f(contrast(W, all.map((v) => v * (1 - dark)))), C: f(contrast(W, rgbOf(ok(.46, Math.min(C * 1.15, .12))))), D: d.map((c) => f(contrast(rgbOf(ok(.24, Math.min(C * .5, .05))), rgbOf(c)))).join('/') });
  }
  return log;
};
(async () => {
  const browser = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const p = await browser.newPage({ viewport: { width: 1420, height: 1000 }, deviceScaleFactor: 2 });
  const tmp = path.join(__dirname, '.qr.html'); fs.writeFileSync(tmp, `<meta charset="utf-8">${html}`);
  await p.goto('file://' + tmp); fs.unlinkSync(tmp);
  console.table(await p.evaluate(paint, who.map((w) => w.src)));
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(__dirname, 'qr-colors.png'), fullPage: true });
  await browser.close();
})();
