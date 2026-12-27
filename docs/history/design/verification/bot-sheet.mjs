// node docs/history/design/verification/bot-sheet.mjs <W> (after bot-shots.mjs) → bot-options-1.png beside this file.
import { createRequire } from 'node:module'; import fs from 'node:fs';
import { bot, seg, TICK_SEG } from './bot-parts.mjs';
const { chromium } = createRequire(import.meta.url)('@playwright/test');
const W = process.argv[2], OUT = new URL('.', import.meta.url).pathname;
const img = (n, w) => `<img src="data:image/png;base64,${fs.readFileSync(`${W}/b-${n}.png`).toString('base64')}" style="width:${w}px;display:block;border-radius:16px;border:1px solid #2c2c30">`;
const pill = (name, server, { front = '', end = '', face = '' }) => `<span style="display:inline-flex;zoom:1.4;align-items:center">${face}<span style="height:22px;display:inline-flex;align-items:center;border-radius:99px;border:1px solid #ffffff1a;background:#0009;overflow:hidden;font-size:11px;font-weight:700;letter-spacing:.025em">${front}<span style="padding:0 ${server ? 6 : 10}px 1px 10px">${name}</span>${server ? `<span style="width:1px;height:100%;background:#ffffff1a"></span><span style="padding:0 10px 1px 6px;color:#34d399">${server}</span>` : ''}${end}</span></span>`;
const grey = '#52525b', face = `<span style="position:relative;width:24px;height:24px;border-radius:50%;background:linear-gradient(135deg,#6d8a9c,#3a4a58);margin-right:9px"><span style="position:absolute;right:-5px;bottom:-4px;width:15px;height:15px;border-radius:50%;background:${grey};box-shadow:0 0 0 2px #1b1b1e;display:flex;align-items:center;justify-content:center">${bot('#fff', 10)}</span></span>`;
const O = [
  ['Al final, en gris', 'El mismo lugar que el tick. Gris porque lo declara el dueño: no es un premio ni una advertencia.', { end: seg(grey, bot('#fff', 12)) }],
  ['Adelante del nombre', 'Se lee antes que el nombre y no compite con el tick, pero llama menos la atención.', { front: `<span style="display:flex;padding-left:8px;margin-right:-5px">${bot('#a1a1aa', 12)}</span>` }],
  ['Sobre la foto', 'El nombre queda libre. Contra: donde la foto es chica casi no se ve.', { face }],
  ['Robot + BOT', 'Se entiende sin conocer el dibujo. Contra: es el que más ocupa.', { end: seg(grey, `${bot('#fff', 11)}<b style="font-size:9.5px;letter-spacing:.04em;margin-left:3px">BOT</b>`) }],
];
const body = `<div style="font-size:36px;font-weight:900;letter-spacing:-.02em">Cuentas automatizadas: ¿dónde va el robot?</div>
<div style="font-size:18px;color:#b4b4bd;margin:9px 0 30px;line-height:1.45">Es el robot de Bluesky. Los nombres son inventados.</div>
<div style="display:flex;gap:24px">${O.map(([t, d, x], i) => `<div style="width:432px"><div style="display:flex;gap:14px;height:112px"><span style="width:44px;height:44px;flex:none;border-radius:14px;background:#fff;color:#000;font-size:22px;font-weight:900;display:flex;align-items:center;justify-content:center">${i + 1}</span><div><div style="font-size:21px;font-weight:800">${t}</div><div style="font-size:14.5px;color:#b4b4bd;margin-top:5px;line-height:1.4">${d}</div></div></div>
<div style="background:#1b1b1e;border:1px solid #2c2c30;border-radius:16px;padding:4px 18px;margin-bottom:16px">${[['Automatizada', pill('dailyviews', 'bsky.social', x)], ['Automatizada y verificada', pill('stormwatch.org', '', { ...x, end: TICK_SEG + (x.end ?? '') })]].map(([c, h], k) => `<div style="padding:13px 0;${k ? 'border-top:1px solid #2c2c30' : ''}"><div style="font-size:13px;color:#a1a1aa;font-weight:600;margin-bottom:8px">${c}</div>${h}</div>`).join('')}</div>${img(`post-${i + 1}`, 432)}<div style="height:16px"></div>${img(`com-${i + 1}`, 432)}</div>`).join('')}</div>
<div style="display:flex;gap:32px;align-items:center;margin-top:36px">${img('row', 560)}<div style="width:620px"><div style="font-size:21px;font-weight:800">En Network Identity, con cualquiera de las cuatro</div><div style="font-size:15.5px;color:#b4b4bd;margin-top:7px;line-height:1.5">Una fila lo explica con palabras. Solo aparece en cuentas automatizadas y es gris: es un dato, no un problema.</div></div></div>`;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }), p = await b.newPage({ viewport: { width: 1900, height: 900 }, deviceScaleFactor: 1.5 });
const pub = new URL('../../../../public', import.meta.url).pathname;
await p.route('http://mock.test/**', (r) => { const f = pub + new URL(r.request().url()).pathname; return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), headers: { 'access-control-allow-origin': '*' }, contentType: f.endsWith('.css') ? 'text/css' : 'font/woff2' }) : r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }); });
await p.goto('http://mock.test/x');
await p.setContent(`<link rel="stylesheet" href="http://mock.test/fonts/fonts.css"><style>*{box-sizing:border-box}body{margin:0;background:#141416;color:#fff;font-family:Inter,sans-serif}</style><div id="s" style="padding:40px;width:1880px">${body}</div>`, { waitUntil: 'networkidle' });
await p.evaluate(() => document.fonts.ready); await p.locator('#s').screenshot({ path: `${OUT}bot-options-1.png` });
await b.close();
