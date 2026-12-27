// The mockups: node docs/history/design/sidebars/sheets.mjs <OUT of capture.mjs> → *.jpg beside this file
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(import.meta.url); const { chromium } = require('@playwright/test'); const { I } = require('../../../design/kit.cjs');
const IN = process.argv[2], HERE = new URL('.', import.meta.url).pathname;
const src = (n) => `data:image/png;base64,${fs.readFileSync(`${IN}/${n}.png`).toString('base64')}`;
const url = Object.fromEntries(['profile', 'chat', 'messages', 'explore', 'search', 'one', 'one-0', 'two', 'page-profile'].map((n) => [n, src(n)]));
const at = (x, y, w, h, s, inner = '') => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${s}">${inner}</div>`;
const BLUE = '0 0 0 3px #3b82f6,0 0 26px rgba(59,130,246,.75)';
const round = (x, y, icon, { s = 40, mark = 0, bg = 'rgba(16,16,18,.92)', fg = '#fff', k = 18 } = {}) => at(x, y, s, s, `border-radius:50%;background:${bg};color:${fg};border:1px solid rgba(255,255,255,.16);display:flex;align-items:center;justify-content:center;${mark ? `box-shadow:${BLUE};` : ''}`, I(icon, k));
const cursor = (x, y) => `<svg style="position:absolute;left:${x}px;top:${y}px;filter:drop-shadow(0 2px 4px #000)" width="28" height="28" viewBox="0 0 24 24"><path d="M4 2l15 11.5-7 .8-3.6 6.4z" fill="#fff" stroke="#000" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
const tip = (x, y, t) => `<div style="position:absolute;left:${x}px;top:${y}px;height:34px;padding:0 13px;border-radius:11px;font-size:14px;font-weight:700;display:flex;align-items:center;white-space:nowrap;background:rgba(20,20,23,.98);border:1px solid rgba(255,255,255,.2);box-shadow:0 14px 40px #000">${t}</div>`;
/** A column: the phone's page, with the two buttons the app's columns already have in the corners. */
const column = (n, x, y, { mark = 0, over = '', dim = 0, pin = null } = {}) => at(x, y, 400, 876, `${dim ? 'filter:brightness(.42);' : ''}`, `<div style="position:absolute;inset:0;border-radius:28px;overflow:hidden;border:1px solid rgba(255,255,255,.12);background:#050506 url(${url[n]}) 0 0/400px 876px"></div>
  ${round(12, 7, 'Maximize2', { mark, k: 16 })}${round(348, 7, 'X')}${pin === null ? '' : round(-22, 62, 'Pin', { s: 44, k: 22, mark: 1, ...(pin ? { bg: '#fff', fg: '#000' } : {}) })}`) + (over ? at(x, y, 400, 876, '', over) : '');
const screen = (bg, w, inner, scale) => `<div style="width:${w * scale}px;height:${900 * scale}px;position:relative;overflow:hidden;border-radius:18px;border:1px solid #333"><div style="position:absolute;left:0;top:0;width:${w}px;height:900px;transform:scale(${scale});transform-origin:0 0;background:url(${url[bg]}) 0 0/${w}px 900px">${inner}</div></div>`;
const lab = (l, t, d) => `<div style="display:flex;gap:14px;margin-bottom:14px;min-height:62px">${l ? `<span style="flex:none;width:40px;height:40px;border-radius:13px;background:#3b82f6;font-size:21px;font-weight:900;display:flex;align-items:center;justify-content:center">${l}</span>` : ''}<div><div style="font-size:21px;font-weight:800">${t}</div><div style="font-size:16px;color:#c4c4cc;margin-top:4px;line-height:1.4">${d}</div></div></div>`;
// Where the two columns are at 1720 px (measured by capture.mjs)
const A = 896, B = 1308, Y = 12;
const say = (t, icon, color) => at(40, 380, 320, 116, `border-radius:26px;background:rgba(12,12,14,.97);border:1px solid rgba(255,255,255,.2);display:flex;flex-direction:column;gap:12px;align-items:center;justify-content:center;font-size:23px;font-weight:800;color:${color}`, `${I(icon, 28)}${t}`);
const two = (l, r, scale = 0.5) => screen('two', 1720, l + r, scale);
const SHEETS = {
  '1-columns': [2140, 'Cómo queda cada uno como columna', 'Es la misma pantalla del celular, en el ancho de una columna. Arriba, en las puntas: a la izquierda pasar a la página, a la derecha cerrar.',
    `<div style="display:flex;gap:16px">${[['profile', 'Perfil completo'], ['messages', 'Mensajes'], ['chat', 'Un chat (‹ vuelve a la lista)'], ['explore', 'Discover'], ['search', 'Search']].map(([n, t]) => `<div><div style="font-size:19px;font-weight:800;margin-bottom:12px">${t}</div><div style="position:relative;width:400px;height:876px">${column(n, 0, 0)}</div></div>`).join('')}</div>`],
  '2-move': [1760, 'Cómo pasa de la página a columna, y al revés', 'Un botón en cada pantalla la manda al costado. En la columna, el botón de la izquierda la devuelve a la página.',
    `<div style="display:flex;gap:24px"><div>${lab('', '1. En la página', 'El botón nuevo, al lado de los tres puntos.')}${screen('page-profile', 1440, round(1328, 21, 'PanelRight', { mark: 1 }) + cursor(1352, 46) + tip(1190, 76, 'Open at the side'), 0.575)}</div>
     <div>${lab('', '2. Queda al costado', 'En la página vuelve lo que había antes: acá, el post.')}${screen('one', 1440, column('profile', 1028, Y, { mark: 1 }) + cursor(1066, 42) + tip(1040, 66, 'Open in the page'), 0.575)}</div></div>
     <div style="margin-top:34px">${lab('', '3. Directo desde el menú, sin pasar por la página', 'Con el mouse sobre una fila aparece el botón. Un clic en la fila la abre donde la usaste la última vez.')}<div style="position:relative;width:720px;height:250px;border-radius:18px;overflow:hidden;border:1px solid #333;background:url(${url.one}) -20px -270px/2160px 1350px">${at(0, 53, 345, 54, 'background:rgba(255,255,255,.09)')}${round(292, 60, 'PanelRight', { mark: 1 })}${cursor(316, 88)}${tip(366, 63, 'Open at the side')}</div></div>`],
  '3-third': [2140, 'Con dos columnas abiertas, ¿cuál se va al abrir una tercera?', 'En el ejemplo: están abiertos un chat y un perfil. Recién escribiste en el chat, y abrís Search.',
    `<div style="display:flex;gap:26px">${[
      ['A', 'La que hace más que no usás', 'Automático. El chat se queda porque lo acabás de usar; el perfil se va.', two(column('chat', A, Y, { over: say('Se queda', 'Check', '#4ade80') }), column('profile', B, Y, { dim: 1, over: say('Se va', 'ArrowRight', '#fca5a5') }), 0.39)],
      ['B', 'Igual que A, más un alfiler', 'Un botoncito en el borde para fijar una columna. La fijada no se va nunca sola.', two(column('chat', A, Y, { pin: 0, dim: 1, over: say('Se va', 'ArrowRight', '#fca5a5') }), column('profile', B, Y, { pin: 1, over: say('Fijada: se queda', 'Pin', '#fff') }), 0.39)],
      ['C', 'La app te pregunta', 'Las dos se oscurecen y elegís cuál reemplazar. Más control, pero un clic más cada vez.', two(column('chat', A, Y, { dim: 1, over: say('Replace this one', 'ArrowLeftRight', '#fff') }), column('profile', B, Y, { dim: 1, over: say('Replace this one', 'ArrowLeftRight', '#fff') + cursor(250, 460) }), 0.39)],
    ].map(([l, t, d, s]) => `<div style="width:${1720 * 0.39}px">${lab(l, t, d)}${s}</div>`).join('')}</div>`],
  '4-screen': [1796, 'Pantalla ancha: el post con un chat y Discover al costado', 'Desde 1700 px entran dos columnas; en una notebook, una. El post sigue andando siempre en la página.', two(column('chat', A, Y), column('explore', B, Y), 1)],
};
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' });
await Promise.all(Object.entries(SHEETS).map(async ([file, [w, t, d, body]]) => {
  const p = await b.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1.25 });
  await p.route('http://mock.test/**', (r) => { const f = new URL('../../../../public' + new URL(r.request().url()).pathname, import.meta.url); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: String(f).endsWith('.css') ? 'text/css' : 'font/woff2' }) : r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }); });
  await p.goto('http://mock.test/x');
  await p.setContent(`<link rel="stylesheet" href="http://mock.test/fonts/fonts.css"><style>*{box-sizing:border-box}body{margin:0;background:#141416;color:#fff;font-family:Inter,sans-serif}</style><div id="s" style="padding:36px 38px 38px;width:${w}px"><div style="font-size:33px;font-weight:800">${t}</div><div style="font-size:19px;color:#c4c4cc;margin:9px 0 28px">${d}</div>${body}</div>`, { waitUntil: 'load' });
  await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300); await p.locator('#s').screenshot({ path: `${HERE}${file}.jpg`, type: 'jpeg', quality: 85 });
}));
await b.close();
