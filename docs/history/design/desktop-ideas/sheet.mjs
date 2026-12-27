// The ideas with their titles: node docs/history/design/desktop-ideas/sheet.mjs <W> → idea-<n>.jpg beside this file
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(import.meta.url); const { chromium } = require('@playwright/test');
const W = process.argv[2], OUT = new URL('.', import.meta.url).pathname;
const T = {
  1: ['Menús al lado del botón', 'Hoy se abren como en el celular: abajo, oscureciendo toda la pantalla. Acá salen junto a los tres puntos y el post se sigue viendo. Igual para compartir y repostear.'],
  2: ['Tarjeta de perfil al pasar el mouse', 'Aparece sola al dejar el mouse medio segundo sobre un usuario, y se va al salir. Los botones dicen su nombre y su tecla.'],
  3: ['Volumen y vista previa del video', 'Hoy el sonido solo se prende o se apaga. Acá se regula, y la barra de tiempo muestra qué hay en cada momento.'],
  4: ['El video sigue en una ventanita', 'Al ir a otra página, el video que estabas mirando no se corta. Un clic lo vuelve a abrir entero.'],
  5: ['Lupa para las fotos', 'Doble clic para acercar, arrastrar para moverse. El mapita muestra qué parte estás viendo.'],
  6: ['Ir a cualquier lado escribiendo', 'Ctrl + K desde cualquier página: tus feeds, personas y secciones, sin buscar en el menú.'],
  7: ['Soltar o pegar una foto', 'Hoy no pasa nada al arrastrar una foto o pegarla. Acá se abre el composer de siempre con la foto puesta.'],
  8: ['Dos columnas a la vez en pantallas grandes', 'Desde 1700 px de ancho entran comentarios y notificaciones juntos. En pantallas más chicas queda una sola, como hoy.'],
  9: ['Grillas con vida', 'El video se reproduce al pasar el mouse. El clic derecho abre las acciones del post sin entrar en él.'],
  10: ['Mejor integrado con el navegador', 'Cantidad sin leer en la pestaña, una dirección propia para cada post y perfil, y avisos del sistema.'],
};
const src = (n) => `data:image/jpeg;base64,${fs.readFileSync(`${W}/i-${n}.jpg`).toString('base64')}`;
const icon = 'data:image/png;base64,' + fs.readFileSync(new URL('../../../../public/icon-192.png', import.meta.url)).toString('base64');
const img = (n, w) => `<img src="${src(n)}" style="width:${w}px;display:block;border-radius:18px;border:1px solid #2c2c30">`;
const half = (n) => img(n, 748).replace('display:block', 'display:block;height:700px;object-fit:cover;object-position:72% 50%');
const lab = (t) => `<div style="font-size:15px;font-weight:700;color:#a1a1aa;margin-bottom:10px">${t}</div>`;
const browserBar = `<div style="background:#202124;border-radius:18px 18px 0 0;border:1px solid #2c2c30;border-bottom:0;font-size:14px;color:#e8eaed"><div style="display:flex;gap:6px;padding:9px 14px 0"><div style="background:#35363a;border-radius:12px 12px 0 0;height:40px;width:270px;display:flex;align-items:center;gap:10px;padding:0 14px"><span style="position:relative;display:flex"><img src="${icon}" style="width:20px;height:20px;border-radius:5px"><i style="position:absolute;right:-4px;top:-4px;width:9px;height:9px;border-radius:5px;background:#ef4444"></i></span>(6) Lena Fox · SkyReels</div></div><div style="background:#35363a;height:50px;display:flex;align-items:center;gap:20px;padding:0 20px;font-size:19px">‹ <span style="opacity:.4">›</span> ⟳ <div style="flex:1;height:34px;border-radius:17px;background:#202124;display:flex;align-items:center;padding:0 18px;font-size:14px;color:#bdc1c6">…/#/<span style="color:#fff">profile/lena.skyreels.social/post/cabin</span></div></div></div>`;
const body = async (n) => {
  if (n === 1) return `<div style="display:flex;gap:28px"><div>${lab('Hoy')}${half('1a')}</div><div>${lab('Propuesta')}${half('1b')}</div></div>`;
  if (n === 8) return `<div style="display:flex;border-radius:18px;overflow:hidden;border:1px solid #2c2c30;background:#0a0505"><img src="${src('8a')}" style="height:798px"><div style="width:328px;height:798px;overflow:hidden;position:relative"><img src="${src('8b')}" style="height:798px;position:absolute;right:0"></div></div>`;
  if (n === 10) return browserBar + img(10, 1524).replace('border-radius:18px', 'border-radius:0 0 18px 18px');
  return img(n, 1524);
};
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }); const p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.25 });
await p.route('http://mock.test/**', (r) => { const f = new URL('../../../../public' + new URL(r.request().url()).pathname, import.meta.url); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), headers: { 'access-control-allow-origin': '*' }, contentType: String(f).endsWith('.css') ? 'text/css' : 'font/woff2' }) : r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html>' }); });
await p.goto('http://mock.test/x');
for (const n of Object.keys(T).map(Number)) {
  const [t, d] = T[n];
  await p.setContent(`<link rel="stylesheet" href="http://mock.test/fonts/fonts.css"><style>*{box-sizing:border-box}body{margin:0;background:#141416;color:#fff;font-family:Inter,sans-serif}</style><div id="s" style="padding:36px 38px 38px;width:1600px"><div style="display:flex;gap:22px;align-items:flex-start;margin-bottom:28px"><span style="width:58px;height:58px;flex:none;border-radius:18px;background:#fff;color:#000;font-size:27px;font-weight:900;display:flex;align-items:center;justify-content:center">${n}</span><div><div style="font-size:31px;font-weight:800;line-height:1.1">${t}</div><div style="font-size:18px;color:#c4c4cc;margin-top:9px;line-height:1.45;max-width:1380px">${d}</div></div></div>${await body(n)}</div>`, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready); await p.locator('#s').screenshot({ path: `${OUT}idea-${n}.jpg`, type: 'jpeg', quality: 84 });
}
await b.close();
