// Puts the captures (captures.spec.txt) together: node docs/history/design/signed-out/sheets.cjs <folder with the PNGs>
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..', '..', '..', '..'), dir = path.resolve(process.argv[2]);
const fonts = path.join(ROOT, 'public', 'fonts');
const css = fs.readFileSync(path.join(fonts, 'fonts.css'), 'utf8').replace(/url\((['"]?)\/?fonts\//g, `url($1file://${fonts}/`);
const img = (n, w, h, r) => `<img src="data:image/png;base64,${fs.readFileSync(path.join(dir, n + '.png')).toString('base64')}" style="width:${w}px;height:${h}px;border-radius:${r}px;border:1px solid rgba(255,255,255,.14);display:block">`;
const cell = (t, d, i, w, pick) => `<div style="width:${w}px"><div style="font-size:19px;font-weight:800">${t}${pick ? '<span style="margin-left:10px;font-size:12px;background:#fff;color:#000;border-radius:99px;padding:3px 10px;vertical-align:3px">La que elegiría</span>' : ''}</div><div style="font-size:14px;line-height:20px;color:#a1a1aa;margin:4px 0 14px;min-height:60px">${d}</div>${i}</div>`;
const M = (t, d, n, p) => cell(t, d, img(n, 390, 844, 30), 390, p), D = (t, d, n, p) => cell(t, d, img(n, 960, 600, 18), 960, p);
const G = 36, W3 = 3 * 390 + 2 * G, W4 = 4 * 390 + 3 * G, W2 = 2 * 960 + G;
const sheets = {
  'round2-1-mobile': [W4, 'Sin cuenta · mobile', [
    M('Home', 'Crear, mensajes y perfil apagados. El logo redondo va donde estaban las notificaciones.', 'm1'),
    M('Lista de feeds', 'Discover fijo a la izquierda y seis feeds de prueba. "Manage feeds" apagado.', 'm2'),
    M('Menú lateral', 'Solo lo que se puede ver, y la invitación arriba de Settings.', 'm3'),
    M('Al tocar algo apagado', 'El mismo drawer para todo; cambia el título según lo que se tocó.', 'm4')]],
  'round2-2-mobile-settings': [W3, 'Sin cuenta · Settings y comentarios', [
    M('Settings', '"Sign in" en lugar de la cuenta. Lo que depende de ella, apagado. Sin "Log Out".', 'm5'),
    M('Una página de Settings', 'Funciona lo que se guarda en el teléfono; lo que se guarda en la cuenta, apagado.', 'm6'),
    M('Comentarios', 'Se leen todos. Para escribir, responder o dar like hay que entrar.', 'm7')]],
  'round2-3-mobile-other': [2 * 390 + G, 'Sin cuenta · lo que faltaba definir', [
    M('Menú ⋯ de un post', 'Sigue lo que no necesita cuenta. Guardar, silenciar, bloquear y reportar, apagados.', 'm8'),
    M('Search', 'Personas y feeds sí. Bluesky no deja buscar posts sin cuenta, y se explica.', 'm9')]],
  'round2-4-desktop': [W2, 'Sin cuenta · desktop', [
    D('Home y la lista de feeds', 'Menú reducido, con la invitación arriba de Settings.', 'd1'),
    D('Discover', 'Completo: Explore, Feeds, Trends y People.', 'd4'),
    D('Settings', 'Se abre en Display, porque Account está apagada.', 'd2'),
    D('Al comentar', 'La ventana aparece en el centro y después se vuelve al mismo lugar.', 'd3')]],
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
