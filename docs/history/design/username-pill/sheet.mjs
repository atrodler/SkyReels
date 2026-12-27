// node docs/history/design/username-pill/sheet.mjs <W> (after shots.mjs) → options-1.png beside this file.
import { createRequire } from 'node:module'; import fs from 'node:fs';
import { PEOPLE, pillHtml } from './pill.mjs';
const { chromium } = createRequire(import.meta.url)('@playwright/test');
const W = process.argv[2], OUT = new URL('.', import.meta.url).pathname, w = 390;
const img = (n) => `<img src="data:image/png;base64,${fs.readFileSync(`${W}/u-${n}.png`).toString('base64')}" style="width:${w}px;display:block;border-radius:16px;border:1px solid #2c2c30;margin-top:14px">`;
const pill = (o, who, max) => `<span style="display:inline-flex;zoom:1.3;max-width:${max ?? 400}px"><span style="height:22px;display:inline-flex;align-items:center;min-width:0;border-radius:99px;border:1px solid #ffffff1a;background:#0009;overflow:hidden;font-size:11px;font-weight:700;letter-spacing:.025em">${pillHtml(o, PEOPLE[who])}</span></span>`;
const O = [
  ['Hoy', 'El servidor en verde, separado por una línea, y los signos en bloques de color.'],
  ['Servidor en gris', 'El nombre manda y el servidor acompaña. El color queda solo para los signos.'],
  ['Mariposa', 'bsky.social pasa a ser un dibujo chico. Los otros servidores se siguen leyendo enteros.'],
  ['Signos redondos', 'Sin bloques: el tick y el robot van sueltos, como en Bluesky. Es el más liviano.'],
  ['Nombre primero', 'El nombre de la persona y después el usuario. No muestra el servidor.'],
];
const ROWS = [['Verificada, en bsky.social', 'lena'], ['Automatizada', 'mira'], ['En otro servidor', 'other'], ['Dominio propio', 'kai'], ['Trusted source', 'nora'], ['Verificada y automatizada', 'storm'], ['Nombre largo, con poco lugar', 'long', 178]];
const body = `<div style="font-size:36px;font-weight:900;letter-spacing:-.02em">Username pill: hoy y cuatro mejoras</div>
<div style="font-size:18px;color:#b4b4bd;margin:9px 0 30px">Dibujadas sobre la app real. Las personas son inventadas.</div>
<div style="display:flex;gap:22px">${O.map(([t, d], i) => `<div style="width:${w}px"><div style="display:flex;gap:14px;height:104px"><span style="width:44px;height:44px;flex:none;border-radius:14px;background:${i ? '#fff' : '#3f3f46'};color:${i ? '#000' : '#fff'};font-size:22px;font-weight:900;display:flex;align-items:center;justify-content:center">${i || '·'}</span><div><div style="font-size:21px;font-weight:800">${t}</div><div style="font-size:14.5px;color:#b4b4bd;margin-top:5px;line-height:1.4">${d}</div></div></div>
<div style="background:#1b1b1e;border:1px solid #2c2c30;border-radius:16px;padding:4px 18px">${ROWS.map(([c, who, max], k) => `<div style="padding:11px 0;${k ? 'border-top:1px solid #2c2c30' : ''}"><div style="font-size:12.5px;color:#a1a1aa;font-weight:600;margin-bottom:7px">${c}</div>${pill(i, who, max)}</div>`).join('')}</div>${img(`post-${i}`)}${img(`com-${i}`)}${img(`bar-${i}`)}</div>`).join('')}</div>`;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }), p = await b.newPage({ viewport: { width: 2130, height: 900 }, deviceScaleFactor: 1.5 });
const pub = new URL('../../../../public', import.meta.url).pathname;
await p.route('http://mock.test/**', (r) => { const f = pub + new URL(r.request().url()).pathname; return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), headers: { 'access-control-allow-origin': '*' }, contentType: f.endsWith('.css') ? 'text/css' : 'font/woff2' }) : r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }); });
await p.goto('http://mock.test/x');
await p.setContent(`<link rel="stylesheet" href="http://mock.test/fonts/fonts.css"><style>*{box-sizing:border-box}body{margin:0;background:#141416;color:#fff;font-family:Inter,sans-serif}</style><div id="s" style="padding:40px;width:2118px">${body}</div>`, { waitUntil: 'networkidle' });
await p.evaluate(() => document.fonts.ready); await p.locator('#s').screenshot({ path: `${OUT}options-1.png` });
await b.close();
