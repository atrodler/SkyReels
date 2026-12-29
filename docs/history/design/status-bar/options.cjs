// The Android app's status bar when nothing of the app is drawn behind it (owner 2026-12-29): options other than plain black.
//   node docs/history/design/status-bar/options.cjs <folder with shot-home/explore/profile/comments.png (docs/demo/tour.mjs readme)>
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const W = path.resolve(process.argv[2]), OUT = __dirname, ROOT = path.join(__dirname, '../../../..');
const src = (n) => `data:image/png;base64,${fs.readFileSync(path.join(W, `shot-${n}.png`)).toString('base64')}`;
const SHOT = Object.fromEntries(['home', 'explore', 'profile'].map((n) => [n, src(n)]));
const BAR = 34, PW = 300, K = PW / 390;
const icons = `<svg width="62" height="14" viewBox="0 0 62 14" fill="#fff"><path d="M0 12.5 12 1v11.5z"/><path d="M26 13 17.500 4.200a12.500 12.500 0 0 1 17 0z"/><rect x="42.500" y="2.500" width="17" height="9.500" rx="2.600" fill="none" stroke="#fff" stroke-width="1.300"/><rect x="44.300" y="4.300" width="10.500" height="5.900" rx="1.200"/><rect x="60.300" y="5.300" width="1.600" height="4" rx=".8"/></svg>`;
const clock = `<div class="clock"><b>9:41</b>${icons}</div>`;
// What the strip is made of, and whether the app under it has round corners at the top.
const OPTIONS = [
  { id: 'HOY', name: 'Como está ahora', note: 'La foto sube por detrás del reloj' },
  { id: 'A', name: 'Resplandor de la foto', note: 'La misma foto, muy difuminada y oscurecida. Cambia con cada publicación', round: 22, bar: (s) => `<img class="glow" src="${SHOT[s]}">` },
  { id: 'B', name: 'Color de la foto', note: 'Un solo color liso y oscuro, sacado de la foto', round: 0, tint: true },
  { id: 'C', name: 'Tarjeta', note: 'Gris azulado propio de la app, siempre igual, y esquinas redondeadas arriba como ya hay abajo', round: 22, css: 'background:#2a323c' },
  { id: 'D', name: 'Fundido', note: 'Oscuro arriba, se deshace sobre la foto: no se ve dónde empieza', round: 0, css: 'background:#07090b', melt: true },
  { id: 'E', name: 'Luz SkyReels', note: 'Un degradado fijo azul y violeta, los colores de la pantalla completa', round: 22, css: 'background:linear-gradient(90deg,#0d2347,#241a4d 55%,#0c3346)' },
];
// The buttons at the top (x, y, width, height at 390 px), which stay above the fade of "D".
const BUTTONS = { home: [[12, 7, 40, 40], [74, 6, 242, 40], [338, 7, 40, 40]], explore: [[12, 7, 40, 40], [57, 6, 278, 41], [336, 7, 40, 40]], profile: [[12, 7, 40, 40], [60, 7, 40, 40], [129, 16, 130, 21], [288, 7, 40, 40], [336, 7, 40, 40]] };
const over = (s) => BUTTONS[s].map(([x, y, w, h]) => `<img src="${SHOT[s]}" style="clip-path:inset(${y * K}px calc(100% - ${(x + w) * K}px) calc(100% - ${(y + h) * K}px) ${x * K}px round 30px)">`).join('');
const phone = (o, s, h) => {
  if (o.id === 'HOY') return `<div class="phone" style="height:${h}px"><div class="app" style="top:0;height:${h}px"><img class="stretch" src="${SHOT[s]}"><img src="${SHOT[s]}" style="clip-path:inset(2px 0 0 0);top:${BAR * K - 7.5}px"></div>${clock}</div>`;
  return `<div class="phone" style="height:${h}px"><div class="bar" data-tint="${o.tint ? s : ''}" style="${o.css || ''}">${o.bar ? o.bar(s) : ''}</div>
    <div class="app" style="top:${BAR * K}px;height:${h}px;border-radius:${o.round}px ${o.round}px 0 0"><img src="${SHOT[s]}">${o.melt ? `<i class="melt"></i>${over(s)}` : ''}</div>${clock}</div>`;
};
const font = fs.readFileSync(path.join(ROOT, 'public/fonts/fonts.css'), 'utf8').replace(/url\((['"]?)(?!data:)([^'")]+)\1\)/g, (_, q, u) => { const f = path.join(ROOT, 'public', u.startsWith('/') ? u : `fonts/${u.replace('./', '')}`); return fs.existsSync(f) ? `url(data:font/woff2;base64,${fs.readFileSync(f).toString('base64')})` : 'url()'; });
const css = `${font} *{box-sizing:border-box;margin:0} body{background:#24282d;color:#fff;font-family:Inter,sans-serif;padding:34px;width:max-content}
h1{font-size:25px;font-weight:800;margin-bottom:22px} .grid{display:grid;gap:30px 30px} .t{font-size:18px;font-weight:800;display:flex;gap:9px;align-items:center} .t b{background:#3b82f6;border-radius:8px;padding:2px 9px;font-size:15px}
.n{font-size:13px;color:#b9c0c8;line-height:1.4;margin:6px 0 12px;height:55px;width:${PW}px}
.phone{position:relative;width:${PW}px;border-radius:30px;overflow:hidden;background:#000;box-shadow:0 0 0 2px #59616b,0 16px 40px #0008}
.bar{position:absolute;inset:0 0 auto 0;height:80px;overflow:hidden} .glow{position:absolute;left:-30px;top:-40px;width:${PW + 60}px;height:640px;object-fit:cover;object-position:top;filter:blur(20px) brightness(.62) saturate(1.35)}
.app{position:absolute;left:0;width:100%;overflow:hidden} .app img{position:absolute;left:0;top:-1.5px;width:${PW}px} .app .stretch{height:60px;object-fit:cover;object-position:50% 9%}
.melt{position:absolute;inset:0 0 auto 0;height:46px;background:linear-gradient(#07090b,#07090b00)}
.clock{position:absolute;inset:0 0 auto 0;height:${BAR * K}px;padding:0 17px 0 19px;display:flex;align-items:center;justify-content:space-between;font-size:12.5px} .clock svg{width:50px;height:auto}`;
(async () => {
  const browser = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}), page = await browser.newPage({ deviceScaleFactor: 2 });
  const sheet = async (file, html) => {
    await page.setViewportSize({ width: 2100, height: 400 });
    await page.setContent(`<style>${css}</style>${html}`); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(400);
    // "B": the average colour of the picture's top, made dark.
    await page.evaluate(async (shots) => {
      for (const el of document.querySelectorAll('[data-tint]')) {
        if (!el.dataset.tint) continue;
        const img = new Image(); img.src = shots[el.dataset.tint]; await img.decode();
        const c = document.createElement('canvas'); c.width = c.height = 1;
        const pen = c.getContext('2d'); pen.drawImage(img, 0, 100, img.width, 300, 0, 0, 1, 1);
        const [r, g, b] = pen.getImageData(0, 0, 1, 1).data; el.style.background = `rgb(${[r, g, b].map((v) => Math.round(v * 0.5)).join(' ')})`;
      }
    }, SHOT);
    await page.locator('body').screenshot({ path: path.join(OUT, file) });
  };
  const title = (o) => `<div class="t"><b style="${o.id === 'HOY' ? 'background:#59616b' : ''}">${o.id}</b>${o.name}</div>`;
  await sheet('options.png', `<h1>Barra de estado de Android: alternativas al negro</h1><div class="grid" style="grid-template-columns:repeat(6,${PW}px)">${OPTIONS.map((o) => `<div>${title(o)}<div class="n">${o.note}</div>${phone(o, 'home', 650)}</div>`).join('')}</div>`);
  await sheet('options-pages.png', `<h1>Las mismas, en Explore y en un perfil</h1><div class="grid" style="grid-template-columns:repeat(5,${PW}px)">${OPTIONS.slice(1).map((o) => `<div>${title(o)}<div style="height:12px"></div>${phone(o, 'explore', 290)}<div style="height:20px"></div>${phone(o, 'profile', 290)}</div>`).join('')}</div>`);
  await browser.close();
})();
