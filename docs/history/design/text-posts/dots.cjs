// Mockups (2026-12-18): the post's ⋯ button, so it reads on light text posts. Shots of the real app with CSS injected.
const { chromium } = require('playwright');
const path = require('path');
const d = (f) => 'dots/' + f;
const cols = [['now', 'Ahora'], ['A', 'A · Sombra más fuerte'], ['B', 'B · Pastilla de vidrio'], ['C', 'C · Círculo como los demás']];
const html = `<body style="margin:0;background:#111;color:#fff;font-family:system-ui;padding:24px">
<div style="display:grid;grid-template-columns:repeat(4,300px);gap:20px">
${cols.map(([k, t]) => `<div style="font-weight:700;font-size:17px">${t}</div>`).join('')}
${['text', 'photo'].map((kind) => cols.map(([k]) => `<div style="height:470px;overflow:hidden;border-radius:16px;position:relative"><img src="${d(kind + '-' + k + '.png')}" style="width:600px;position:absolute;left:-300px;top:-${kind === "text" ? 740 : 740}px"></div>`).join('')).join('')}
</div></body>`;
(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
  const p = await b.newPage({ viewport: { width: 1305, height: 1080 }, deviceScaleFactor: 1 });
  const tmp = path.join(__dirname, '_dots.html'); require('fs').writeFileSync(tmp, html); await p.goto('file://' + tmp); require('fs').unlinkSync(tmp); await p.waitForTimeout(500);
  await p.screenshot({ path: path.join(__dirname, 'dots-options.png') });
  await b.close();
})();
