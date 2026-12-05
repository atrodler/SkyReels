// Chat background options: shots of the real chat (tests/zz-chatbg, deleted after) on one sheet.
// Run: node docs/design/chat-bg/sheet.cjs → options.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs'); const path = require('path'); const { chromium } = require('playwright');
const D = __dirname;
const OPTIONS = [
  ['now', 'Ahora', 'Un brillo del color de su foto arriba y uno azul a la derecha. El resto, negro.'],
  ['f1', 'F1 · Aurora', 'Manchas grandes y difusas de su color, azul y violeta. En la app se moverían muy despacio, como una aurora.'],
  ['f2', 'F2 · Su foto', 'Su foto de perfil enorme y desenfocada detrás de todo, oscureciéndose hacia abajo. Cada chat se ve distinto.'],
  ['f3', 'F3 · Puntos', 'Una grilla de puntitos de su color que se desvanece hacia abajo. Hace juego con el "tirar para actualizar".'],
  ['f4', 'F4 · Dibujitos', 'Un patrón suave de íconos (corazones, música, cámara, estrellas...) teñido con su color, estilo WhatsApp.'],
  ['f5', 'F5 · Degradé con grano', 'Su color arriba a la izquierda, violeta y azul abajo a la derecha, con textura de película.'],
  ['f6', 'F6 · Luces', 'Círculos de luz desenfocados de su color y azul, como luces de noche fuera de foco.'],
];
const img = (f) => 'data:image/png;base64,' + fs.readFileSync(path.join(D, f + '.png')).toString('base64');
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;background:#111;color:#fff;font-family:Inter,system-ui,sans-serif;padding:40px}
h1{font-size:34px;margin:0 0 6px} p.lead{color:#9ca3af;font-size:15px;margin:0 0 28px;max-width:1500px}
.grid{display:grid;grid-template-columns:repeat(4,330px);gap:28px}
.card h2{font-size:18px;margin:10px 0 4px} .card p{font-size:13px;color:#9ca3af;margin:0;line-height:1.4}
.card img{width:330px;border-radius:22px;border:1px solid rgba(255,255,255,.12);display:block}
</style></head><body>
<h1>Chat · opciones de fondo</h1>
<p class="lead">Capturas del chat real en un teléfono de 390 px. Para comparar, todas usan la misma foto de ejemplo (tonos de atardecer); en la app el color sale de la foto de cada persona. Los mensajes no cambian, solo el fondo.</p>
<div class="grid">${OPTIONS.map(([f, t, n]) => `<div class="card"><img src="${img(f)}"><h2>${t}</h2><p>${n}</p></div>`).join('')}</div>
</body></html>`;
(async () => {
  const file = path.join(D, 'sheet.html'); fs.writeFileSync(file, html);
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1520, height: 900 }, deviceScaleFactor: 1.5 });
  await page.goto('file://' + file); await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(D, 'options.png'), fullPage: true });
  await browser.close(); fs.unlinkSync(file);
})();
