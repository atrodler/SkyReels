// Desktop layout, round 2 (owner 2026-12-18: round 1 looked too different from the app; "una app adaptativa usando
// los elementos que ya existen pero adaptados a una pantalla más grande"). Built only from screenshots of the real
// app (parts/, taken with the fake Bluesky by parts-capture.spec.txt, run as a Playwright spec): the side menu stays
// open as the left column, the feed keeps its phone shape in the middle, and drawers/panels (comments,
// notifications) sit as a column on the right instead of over the post.
// Run: node docs/history/design/desktop/round2.cjs → round2-A.png, round2-B.png, round2-C.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');
const img = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, 'parts', f + '.png')).toString('base64');

const menu = `<div class="col" style="width:280px;border-right:1px solid rgba(255,255,255,.08)"><img src="${img('menu')}"></div>`;
// The notifications panel leaves 40 px of the app showing on its left on the phone: cut off here.
const panel = (f, cut = f === 'notifications' ? 40 : 0) => `<div class="col" style="width:${420 - cut}px;border-left:1px solid rgba(255,255,255,.08)"><img src="${img(f)}" style="margin-left:-${cut}px"></div>`;
// The post column with the post's own colours as a soft glow around it.
const stage = (f, w) => `<div class="stage"><div class="glow" style="background-image:url(${img(f)})"></div><div class="col shadow" style="width:${w}px;border-radius:0"><img src="${img(f)}"></div></div>`;

const page = (body) => `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;background:#000}
.frame{width:1440px;height:900px;display:flex;overflow:hidden;background:#000}
.col{height:900px;flex-shrink:0;overflow:hidden;position:relative}.col img{display:block;height:900px}
.stage{flex:1;min-width:0;height:900px;position:relative;display:flex;justify-content:center;overflow:hidden}
.glow{position:absolute;inset:-80px;background-size:cover;background-position:center;filter:blur(70px) saturate(1.2);opacity:.45}
.shadow{box-shadow:0 0 60px rgba(0,0,0,.6)}
</style></head><body><div class="frame">${body}</div></body></html>`;

const A = page(`${menu}${stage('feed', 506)}${panel('comments')}`);
const B = page(`${menu}${stage('feed', 506)}${panel('notifications')}`);
const C = page(`${menu}<div class="stage" style="background:#000">${`<div class="col" style="width:700px"><img src="${img('explore')}"></div>`}</div>${panel('notifications')}`);

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const p = await b.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  for (const [name, html] of [['A', A], ['B', B], ['C', C]]) {
    await p.setContent(html);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(__dirname, `round2-${name}.png`) });
  }
  await b.close();
})();
