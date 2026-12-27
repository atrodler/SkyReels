// node docs/history/design/verification/sheet.mjs <W> (after shots.mjs) → options-1.png and options-1-drawer.png beside this file
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('@playwright/test');
const W = process.argv[2], OUT = new URL('.', import.meta.url).pathname;
const img = (n, w) => `<img src="data:image/png;base64,${fs.readFileSync(`${W}/v-${n}.png`).toString('base64')}" style="width:${w}px;display:block;border-radius:18px;border:1px solid #2c2c30">`;
const tick = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>';
const SCALLOP = 'M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z';
const seal = (fill, ink, size) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"><path d="${SCALLOP}" fill="${fill}"/><path d="m8.5 12.2 2.3 2.3 4.7-4.8" stroke="${ink}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const seg = (bg, x = tick) => `<span style="height:100%;padding:0 6px;background:${bg};display:flex;align-items:center">${x}</span>`;
const pill = (name, server, inside = '', after = '') => `<span style="display:inline-flex;align-items:center;zoom:1.35"><span style="height:22px;display:inline-flex;align-items:center;border-radius:99px;border:1px solid #ffffff1a;background:#0009;overflow:hidden;font-size:11px;font-weight:700;letter-spacing:.025em"><span style="padding:0 ${server ? 6 : 10}px 1px 10px">${name}</span>${server ? `<span style="width:1px;height:100%;background:#ffffff1a"></span><span style="padding:0 10px 1px 6px;color:#34d399">${server}</span>` : ''}${inside}</span>${after}</span>`;
const BLUE = '#2563eb', GREY = 'rgba(255,255,255,.18)', round = `<span style="margin-left:5px;width:17px;height:17px;border-radius:50%;background:${BLUE};display:inline-flex;align-items:center;justify-content:center">${tick.replace(/"12"/g, '"10"')}</span>`;
const big = `<span style="margin-left:5px;display:inline-flex">${seal('#2563eb', '#fff', 19)}</span>`;
const cases = {
  A: [pill('kaimoreno.app', '', seg(BLUE)), pill('lena', 'bsky.social'), pill('ivopark.studio', '', seg(BLUE)), pill('dailylens.news', '', seg(BLUE))],
  B: [pill('kaimoreno.app', '', seg(GREY)), pill('lena', 'bsky.social', seg(BLUE)), pill('ivopark.studio', '', seg(BLUE)), pill('dailylens.news', '', seg(BLUE, seal('#fff', BLUE, 15)))],
  C: [pill('kaimoreno.app', '', seg(BLUE)), pill('lena', 'bsky.social', '', round), pill('ivopark.studio', '', seg(BLUE), round), pill('dailylens.news', '', seg(BLUE), big)],
};
const WHAT = ['Solo dominio propio', 'Verificado de confianza', 'Las dos cosas', 'Es un verificador (elegido por Bluesky)'];
const T = {
  A: ['Los ticks quedan como hoy', 'Lo de confianza se ve solo al tocar el nombre, en Network Identity.'],
  B: ['Azul = de confianza', 'El azul pasa a decir lo mismo que en Bluesky. El dominio propio conserva su tick, en gris.'],
  C: ['Se suma un sello redondo', 'El tick azul del dominio no cambia. El de confianza aparece afuera, al lado del nombre.'],
};
const head = (t, d) => `<div style="font-size:36px;font-weight:900;letter-spacing:-.02em">${t}</div><div style="font-size:18px;color:#b4b4bd;margin:9px 0 28px;line-height:1.45">${d}</div>`;
const one = head('¿Cómo se ve quién está verificado?', 'Hoy el tick azul solo significa “tiene dominio propio”. En Bluesky, el tick azul significa que una organización de confianza verificó a esa persona. Nombres inventados.')
  + `<div style="display:flex;gap:26px">${Object.entries(T).map(([k, [t, d]]) => `<div style="width:480px"><div style="display:flex;gap:14px;height:104px"><span style="width:44px;height:44px;flex:none;border-radius:14px;background:#fff;color:#000;font-size:22px;font-weight:900;display:flex;align-items:center;justify-content:center">${k}</span><div><div style="font-size:21px;font-weight:800">${t}</div><div style="font-size:15px;color:#b4b4bd;margin-top:5px;line-height:1.4">${d}</div></div></div>
  <div style="background:#1b1b1e;border:1px solid #2c2c30;border-radius:18px;padding:6px 18px;margin-bottom:16px">${cases[k].map((c, i) => `<div style="padding:13px 0;${i ? 'border-top:1px solid #2c2c30' : ''}"><div style="font-size:13px;color:#a1a1aa;font-weight:600;margin-bottom:8px">${WHAT[i]}</div>${c}</div>`).join('')}</div>${img('post-' + k, 480)}<div style="height:16px"></div>${img('com-' + k, 480)}</div>`).join('')}</div>`;
const lab = (t, d) => `<div style="font-size:19px;font-weight:800">${t}</div><div style="font-size:15px;color:#b4b4bd;margin:5px 0 14px;line-height:1.4">${d}</div>`;
const two = head('En Network Identity, para cualquiera de las tres', 'Una fila nueva, la primera. Quien no tiene ninguna verificación no ve la fila: no es algo malo no tenerla.')
  + `<div style="display:flex;gap:44px"><div>${img('drawer-yes', 440)}</div><div style="width:560px;padding-top:6px;display:flex;flex-direction:column;gap:34px"><div>${lab('Verificado', 'Se abre al tocarla: quién lo verificó y cuándo.')}${img('row-yes', 520)}</div><div>${lab('Es un verificador', 'Organizaciones que Bluesky eligió para verificar a otros.')}${img('row-verifier', 520)}</div><div>${lab('Dejó de valer', 'La persona cambió su nombre o su usuario después: Bluesky le saca el tick hasta que la verifiquen de nuevo.')}${img('row-old', 520)}</div></div></div>`;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }), p = await b.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1.5 });
const pub = new URL('../../../../public', import.meta.url).pathname;
await p.route('http://mock.test/**', (r) => { const f = pub + new URL(r.request().url()).pathname; return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), headers: { 'access-control-allow-origin': '*' }, contentType: f.endsWith('.css') ? 'text/css' : 'font/woff2' }) : r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }); });
await p.goto('http://mock.test/x');
for (const [name, body, w] of [['options-1', one, 1572], ['options-1-drawer', two, 1124]]) {
  await p.setContent(`<link rel="stylesheet" href="http://mock.test/fonts/fonts.css"><style>*{box-sizing:border-box}body{margin:0;background:#141416;color:#fff;font-family:Inter,sans-serif}</style><div id="s" style="padding:40px;width:${w}px">${body}</div>`, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready); await p.locator('#s').screenshot({ path: `${OUT}${name}.png` });
}
await b.close();
