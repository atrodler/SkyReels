// Puts the captures (captures.spec.txt) together: node docs/history/design/signed-out/sheets.cjs <folder with the PNGs>
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..', '..', '..'), dir = path.resolve(process.argv[2]);
const fonts = path.join(ROOT, 'public', 'fonts');
const css = fs.readFileSync(path.join(fonts, 'fonts.css'), 'utf8').replace(/url\((['"]?)\/?fonts\//g, `url($1file://${fonts}/`);
const img = (n, w, h, r) => `<img src="data:image/png;base64,${fs.readFileSync(path.join(dir, n + '.png')).toString('base64')}" style="width:${w}px;height:${h}px;border-radius:${r}px;border:1px solid rgba(255,255,255,.14);display:block">`;
const cell = (t, d, i, w, pick) => `<div style="width:${w}px"><div style="font-size:19px;font-weight:800">${t}${pick ? '<span style="margin-left:10px;font-size:12px;background:#fff;color:#000;border-radius:99px;padding:3px 10px;vertical-align:3px">La que elegiría</span>' : ''}</div><div style="font-size:14px;line-height:20px;color:#a1a1aa;margin:4px 0 14px;min-height:60px">${d}</div>${i}</div>`;
const M = (t, d, n, p) => cell(t, d, img(n, 390, 844, 30), 390, p), D = (t, d, n, p) => cell(t, d, img(n, 960, 600, 18), 960, p);
const sheets = {
  '1-mobile': [3 * 390 + 2 * 36, 'Sin cuenta · mobile', [M('A · Solo el post', 'Ocupa toda la pantalla, con "Sign in" arriba. Lo demás de la app no está.', 'mA'), M('B · Barra abajo', 'La barra dice qué es SkyReels e invita a entrar. Lo demás de la app no está.', 'mB'), M('C · La app abierta', 'Home, Explore y Search funcionan. "Sign in" va donde están crear, mensajes y perfil.', 'mC', true)]],
  '2-desktop': [2 * 960 + 36, 'Sin cuenta · desktop', [D('A · Solo el post', 'Logo a la izquierda y "Sign in" a la derecha. Sin menú.', 'dA'), D('B · Tarjeta', 'La invitación queda en una tarjeta abajo a la izquierda. Sin menú.', 'dB'), D('C · La app abierta', 'El menú de siempre, solo con lo que se puede ver sin cuenta, y la invitación abajo.', 'dC', true)]],
  '3-common': [3 * 390 + 2 * 36, 'Igual en las tres opciones (dibujado con la C)', [M('Al tocar Like', 'También al comentar, repostear, seguir o guardar. Después se vuelve al mismo post.', 'mLike'), M('Un perfil', 'Con sus posts y pestañas. "Follow" y el mensaje piden entrar.', 'mProfile'), M('Autor que eligió ocultarse', 'Bluesky tiene una opción para no mostrarse a quien no inició sesión. Se respeta.', 'mHidden')]],
  '4-common-desktop': [2 * 960 + 36, 'Lo mismo en desktop (dibujado con la C)', [D('Al tocar Like', 'Una ventana en el centro.', 'dLike'), D('Un perfil', 'El de siempre, con el menú reducido.', 'dProfile')]],
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const [n, [w, t, c]] of Object.entries(sheets)) {
    const p = await b.newPage({ viewport: { width: w + 80, height: 900 }, deviceScaleFactor: w > 1500 ? 1.4 : 1.6 });
    await p.setContent(`<style>${css} body{margin:0;background:#0b0b0c;color:#fff;font-family:Inter,sans-serif;padding:36px 40px}</style><div style="font-size:28px;font-weight:900;letter-spacing:-.02em;margin-bottom:24px">${t}</div><div style="display:flex;flex-wrap:wrap;gap:36px">${c.join('')}</div>`);
    await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(__dirname, n + '.jpg'), type: 'jpeg', quality: 86, fullPage: true });
  }
  await b.close();
})();
