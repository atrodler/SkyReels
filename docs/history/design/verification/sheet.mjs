// node docs/history/design/verification/sheet.mjs <W> (after shots.mjs) → options-2.png beside this file. Round 1 (options-1*.png) was drawn with an earlier version of both.
import { createRequire } from 'node:module'; import fs from 'node:fs';
const { chromium } = createRequire(import.meta.url)('@playwright/test');
const W = process.argv[2], OUT = new URL('.', import.meta.url).pathname;
const img = (n, w) => `<img src="data:image/png;base64,${fs.readFileSync(`${W}/v-${n}.png`).toString('base64')}" style="width:${w}px;display:block;border-radius:16px;border:1px solid #2c2c30">`;
const TICK = '<path d="M20 6L9 17l-5-5"/>';
const svg = (inner, ink = '#fff', w = 12, box = '0 0 24 24') => `<svg width="${w}" height="12" viewBox="${box}" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
const mark = (shape, fill, ink) => `<svg width="14" height="14" viewBox="0 0 24 24"><path d="${shape}" fill="${fill}"/><path d="m8.5 12.1 2.4 2.4 4.6-4.8" fill="none" stroke="${ink}" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const WAVY = 'M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z';
const SHIELD = 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z';
const BLUE = '#2563eb', VIOLET = '#7c3aed', MIX = `linear-gradient(90deg,${BLUE},${VIOLET})`;
const seg = (bg, x) => `<span style="height:100%;padding:0 6px;background:${bg};display:flex;align-items:center">${x}</span>`;
const pill = (name, server, ...in_) => `<span style="display:inline-flex;zoom:1.4"><span style="height:22px;display:inline-flex;align-items:center;border-radius:99px;border:1px solid #ffffff1a;background:#0009;overflow:hidden;font-size:11px;font-weight:700;letter-spacing:.025em"><span style="padding:0 ${server ? 6 : 10}px 1px 10px">${name}</span>${server ? `<span style="width:1px;height:100%;background:#ffffff1a"></span><span style="padding:0 10px 1px 6px;color:#34d399">${server}</span>` : ''}${in_.join('')}</span></span>`;
const own = seg(BLUE, svg(TICK)), violet = seg(VIOLET, svg(TICK)), white = seg('#fff', svg(TICK, BLUE)), shield = seg(VIOLET, mark(SHIELD, '#fff', VIOLET));
const both = seg(MIX, svg(`${TICK}<path d="M31 6L20 17l-1.5-1.5"/>`, '#fff', 17, '0 0 35 24'));
const O = [
  ['Tick violeta', 'Cada color dice una sola cosa: azul es el dominio, violeta es la confianza. Con las dos, van juntos.', violet, [own, violet], [own, seg(VIOLET, mark(WAVY, '#fff', VIOLET))]],
  ['Tick invertido', 'Fondo blanco con el tick azul. No suma ningún color nuevo y resalta más que ninguno.', white, [own, white], [own, seg('#fff', mark(WAVY, BLUE, '#fff'))]],
  ['Doble tick', 'Con las dos verificaciones queda un solo bloque, de azul a violeta, con dos ticks. Es el más compacto.', violet, [both], [seg(MIX, mark(WAVY, '#fff', VIOLET))]],
  ['Escudo violeta', 'Además del color cambia el dibujo: se distingue también para quien no diferencia bien los colores.', shield, [own, shield], [own, seg(VIOLET, mark(WAVY, '#fff', VIOLET))]],
];
const WHAT = ['Solo dominio propio (igual que hoy)', 'Solo verificado de confianza', 'Dominio propio + verificado', 'Verificador: puede verificar a otros'];
const body = `<div style="font-size:36px;font-weight:900;letter-spacing:-.02em">El tick azul del dominio no cambia. ¿Cómo se ve el de confianza?</div>
<div style="font-size:18px;color:#b4b4bd;margin:9px 0 30px;line-height:1.45">Siempre dentro del nombre. Las personas y los nombres son inventados.</div>
<div style="display:flex;gap:24px">${O.map(([t, d, trusted, two, verifier], i) => `<div style="width:432px"><div style="display:flex;gap:14px;height:112px"><span style="width:44px;height:44px;flex:none;border-radius:14px;background:#fff;color:#000;font-size:22px;font-weight:900;display:flex;align-items:center;justify-content:center">${i + 1}</span><div><div style="font-size:21px;font-weight:800">${t}</div><div style="font-size:14.5px;color:#b4b4bd;margin-top:5px;line-height:1.4">${d}</div></div></div>
<div style="background:#1b1b1e;border:1px solid #2c2c30;border-radius:16px;padding:4px 18px;margin-bottom:16px">${[pill('kaimoreno.app', '', own), pill('lena', 'bsky.social', trusted), pill('ivopark.studio', '', ...two), pill('dailylens.news', '', ...verifier)].map((c, k) => `<div style="padding:13px 0;${k ? 'border-top:1px solid #2c2c30' : ''}"><div style="font-size:13px;color:#a1a1aa;font-weight:600;margin-bottom:8px">${WHAT[k]}</div>${c}</div>`).join('')}</div>${img(`post-${i + 1}`, 432)}<div style="height:16px"></div>${img(`com-${i + 1}`, 432)}</div>`).join('')}</div>`;
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium' }), p = await b.newPage({ viewport: { width: 1900, height: 900 }, deviceScaleFactor: 1.5 });
const pub = new URL('../../../../public', import.meta.url).pathname;
await p.route('http://mock.test/**', (r) => { const f = pub + new URL(r.request().url()).pathname; return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), headers: { 'access-control-allow-origin': '*' }, contentType: f.endsWith('.css') ? 'text/css' : 'font/woff2' }) : r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }); });
await p.goto('http://mock.test/x');
await p.setContent(`<link rel="stylesheet" href="http://mock.test/fonts/fonts.css"><style>*{box-sizing:border-box}body{margin:0;background:#141416;color:#fff;font-family:Inter,sans-serif}</style><div id="s" style="padding:40px;width:1880px">${body}</div>`, { waitUntil: 'networkidle' });
await p.evaluate(() => document.fonts.ready); await p.locator('#s').screenshot({ path: `${OUT}options-2.png` });
await b.close();
