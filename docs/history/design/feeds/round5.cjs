// Feeds tab round 5 (owner 2026-12-31): between today's bands and round 4's "A" (titles in the open).
// Run: node docs/history/design/feeds/round5.cjs → options-5.png (phones), options-5-desktop.png
const path = require('path');
const ROOT = path.join(__dirname, '..', '..', '..', '..');
module.paths.unshift(path.join(ROOT, 'node_modules'));
const R = require('react');
const S = require('react-dom/server');
const L = require('lucide-react');
const { chromium } = require('playwright');
const I = (n, s = 18, extra = {}) => S.renderToStaticMarkup(R.createElement(L[n], { size: s, strokeWidth: 2, ...extra }));

const F = [
  ['Discover Art', 'Art from all over Bluesky, picked every day', 'artfeed.bsky.social', '12.4K', 'Palette', '#7c3aed', '#f0abfc'],
  ['Nature Photography', 'Landscapes, wildlife and more', 'nature.photos', '8.1K', 'Leaf', '#15803d', '#a7f3d0'],
  ['Science', 'Papers, labs and discoveries', 'scisky.social', '21K', 'FlaskConical', '#1d4ed8', '#93c5fd'],
  ['Birds!', 'All birds, all the time', 'birdwatch.bsky.social', '5.6K', 'Bird', '#c2410c', '#fdba74'],
  ['Film Photography', 'Analog, grain and light', 'filmshooters.net', '3.2K', 'Camera', '#a16207', '#fde68a'],
  ["What's Cooking", 'Home cooking and recipes', 'cooks.bsky.social', '9.9K', 'ChefHat', '#b91c1c', '#fca5a5'],
  ['Gaming', 'Screenshots and clips', 'gamers.social', '14K', 'Gamepad2', '#be185d', '#fbcfe8'],
  ['Astronomy', 'Telescopes and the night sky', 'astro.bsky.social', '4.4K', 'Telescope', '#0369a1', '#7dd3fc'],
  ['Book Club', 'What people are reading', 'books.bsky.social', '6.7K', 'BookOpen', '#4d7c0f', '#d9f99d'],
  ['Architecture', 'Buildings and cities', 'arch.photo', '2.9K', 'Building2', '#475569', '#cbd5e1'],
];
const SAVED = new Set([0, 3]);
const pic = (i, s, r = 12) => `<span class="pic" style="width:${s}px;height:${s}px;border-radius:${r}px;background:linear-gradient(140deg,${F[i][6]},${F[i][5]} 75%)">${I(F[i][4], Math.round(s * 0.52))}</span>`;
const save = (i, s = 36) => `<span class="save ${SAVED.has(i) ? 'on' : ''}" style="width:${s}px;height:${s}px">${I('Bookmark', s / 2, SAVED.has(i) ? { fill: '#fff' } : {})}</span>`;
const by = (i) => `<div class="by"><b>@${F[i][2]}</b> · ${F[i][3]} likes</div>`;
const row = (i, { cls = '', rank = 0, star = false } = {}) => `<div class="row ${cls} ${SAVED.has(i) ? 'saved' : ''}">${rank ? `<span class="rank">${rank}</span>` : ''}${pic(i, 40)}
  <div class="tx"><div class="nm">${F[i][0]}${star ? `<i class="star">${I('Sparkles', 11)}</i>` : ''}</div><div class="ds">${F[i][1]}</div>${by(i)}</div><span class="info">${I('Info', 18)}</span>${save(i)}</div>`;
const glowCard = (i, cls) => `<div class="glow ${cls}"><span class="light" style="background:radial-gradient(circle at 20% 0%,${F[i][6]}88,${F[i][5]}66 45%,transparent 78%)"></span>
  <div class="gtop">${pic(i, cls === 'tile' ? 40 : 52, 14)}${save(i, 34)}</div><div class="nm big">${F[i][0]}</div><div class="ds two">${F[i][1]}</div>${by(i)}</div>`;
const band = (t, n, c) => `<div class="band"><i style="background:${c}"></i>${t}<em>${n}</em><span>${I('ChevronUp', 14)}</span></div>`;
const title = (t, sub) => `<div class="title"><h2>${t}</h2>${sub ? `<p>${sub}</p>` : ''}</div>`;
const feat = [0, 1, 2, 3], pop = [6, 5, 8, 7, 4, 9];
const list = (l, o = {}) => `<div class="list">${l.map((i, k) => row(i, { ...o, rank: o.ranked ? k + 1 : 0 })).join('')}</div>`;

const CY = '#22d3ee', FU = '#e879f9';
const chev = I('ChevronUp', 17);
const head = {
  1: (t, n, c) => `<div class="h h1x"><i style="background:${c};box-shadow:0 0 10px ${c}88"></i><h2>${t}</h2><em>${n}</em><span>${chev}</span></div>`,
  2: (t, n, c) => `<div class="h h2x"><i style="background:${c};box-shadow:0 0 10px ${c}88"></i><b>${t}</b><em>${n}</em><u></u><span>${chev}</span></div>`,
  3: (t, n, c, ic) => `<div class="h h3x"><q style="color:${c};background:${c}1f">${I(ic, 17)}</q><div><h2>${t}</h2><p>${n} feeds · ${t === 'Featured' ? 'picked for this topic' : 'most liked first'}</p></div><span>${chev}</span></div>`,
  5: (t, n, c) => `<div class="h h5x"><i style="background:${c};box-shadow:0 0 10px ${c}88"></i><h2>${t}</h2><em>${n}</em><span>${chev}</span></div>`,
};
const both = (k) => () => head[k]('Featured', 4, CY, 'Sparkles') + list(feat) + head[k]('Popular', 46, FU, 'Flame') + list(pop);
const stuck = (t, n, c) => `<div class="h stuck"><i style="background:${c};box-shadow:0 0 10px ${c}88"></i><b>${t}</b><em>${n}</em><span>${chev}</span></div>`;
const OPT = {
  a1: ['1 · Título grande con su color', 'El título de la A, con la barrita de color, el número y la flecha de hoy, todo sin cajas. Se va con el scroll.', both(1)],
  a2: ['2 · Letra de hoy, sin barra', 'Las mayúsculas chicas de hoy, sin fondo: solo una línea fina que llega hasta la flecha. La que menos lugar ocupa.', both(2)],
  a3: ['3 · Con ícono', 'Un ícono de color en lugar de la barrita, y abajo cuántos feeds hay y con qué criterio.', both(3)],
  a4: ['4 · Se achica al bajar (arriba de todo)', 'En reposo es igual a la 1...', both(1)],
  a5: ['4 · Se achica al bajar (con scroll)', '...y al bajar el título se pega al encabezado, chico y en el mismo vidrio, para saber siempre en qué parte estás.',
    () => stuck('Popular', 46, FU) + `<div style="margin-top:-34px">${list([6, 5, 8, 7, 4, 9, 2, 1, 3])}</div>`],
  a6: ['5 · Barra redondeada', 'La barra de hoy, pero suelta: redondeada, con los mismos márgenes que las tarjetas y el título de la A.', both(5)],
};
const top = `<div class="top"><span class="rb">${I('Menu', 18)}</span><div class="pill">${I('Compass', 16)}<b>${I('LayoutGrid', 15)}Feeds</b>${I('TrendingUp', 16)}${I('Users', 16)}<u></u>${I('Search', 16)}</div><span class="rb">${I('Bell', 18)}</span></div>`;
const dock = `<div class="isl">${I('Sparkles', 14)}All</div><div class="dock">${I('House', 21)}<span class="act">${I('Compass', 21)}</span><span class="plus">${I('Plus', 22)}</span>${I('MessageCircle', 21)}${I('User', 21)}</div>`;
const phone = ([n, d, body]) => `<div class="opt"><div class="phone">${top}<div class="body">${body()}</div><div class="fade"></div>${dock}</div><h3>${n}</h3><p>${d}</p></div>`;
const desk = ([n, , body]) => `<div class="opt"><div class="desk"><div class="dtop"><div class="pill">${I('Compass', 16)}<b>${I('LayoutGrid', 15)}Feeds</b>${I('TrendingUp', 16)}${I('Users', 16)}<u></u>${I('Search', 16)}</div></div><div class="body">${body()}</div></div><h3>${n}</h3></div>`;

const css = `*{box-sizing:border-box;margin:0}body{background:#111214;color:#fff;font-family:Inter,'Liberation Sans',sans-serif;padding:48px}
h1{font-size:34px;font-weight:900;letter-spacing:-.02em}.lead{color:#9ca3af;font-size:16px;margin:10px 0 36px}
.grid{display:grid;grid-template-columns:repeat(3,390px);gap:44px 40px}.dgrid{display:grid;gap:36px}.opt h3{font-size:20px;font-weight:800;margin-top:18px}.opt>p{color:#9ca3af;font-size:14.5px;line-height:1.45;margin-top:6px}
.phone{position:relative;width:390px;height:800px;border-radius:38px;overflow:hidden;background:#000;border:1px solid #ffffff22}
.desk{position:relative;width:1180px;height:600px;border-radius:22px;overflow:hidden;background:#08090b;border:1px solid #ffffff22}
.top,.dtop{position:absolute;inset:0 0 auto;height:52px;z-index:5;display:flex;align-items:center;justify-content:space-between;padding:0 12px;background:#0a0c0edd;border-bottom:1px solid #ffffff22}.dtop{justify-content:center}
.rb{width:40px;height:40px;border-radius:50%;background:#0006;border:1px solid #ffffff1f;display:flex;align-items:center;justify-content:center}
.pill{height:40px;border-radius:20px;border:1px solid #ffffff1f;background:#0006;display:flex;align-items:center;gap:13px;padding:0 13px 0 13px;color:#d1d5db}.pill b{height:32px;border-radius:16px;background:#fff;color:#000;display:flex;align-items:center;gap:6px;padding:0 12px;font-size:13px}.pill u{width:1px;height:20px;background:#fff3}
.body{position:absolute;inset:52px 0 0;overflow:hidden}
.list{padding:8px 12px;display:flex;flex-direction:column;gap:6px}.row{display:flex;align-items:center;gap:12px;padding:10px;border-radius:12px;border:1px solid #ffffff0d;background:#0003}.row.saved{background:#ffffff0d;border-color:#ffffff1a}.row.flat{border:0;background:none;border-radius:0;padding:9px 10px}
.pic{display:flex;align-items:center;justify-content:center;flex-shrink:0;color:#fff;border:1px solid #ffffff1a}.tx{flex:1;min-width:0}.nm{font-size:13.5px;font-weight:700;line-height:1.2;display:flex;align-items:center;gap:5px;white-space:nowrap}.nm.big{font-size:15.5px;margin-top:12px}.ds{font-size:11px;color:#9ca3af;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.ds.two{white-space:normal;height:29px;line-height:1.3}
.by{font-size:10px;color:#8b919b;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.by b{color:#60a5fa;font-weight:600}.info{color:#6b7280;display:flex}.save{border-radius:9px;display:flex;align-items:center;justify-content:center;background:#ffffff0d;border:1px solid #ffffff12;color:#9ca3af;flex-shrink:0}.save.on{background:#2563eb;border-color:#3b82f6;color:#fff}
.band{height:43px;display:flex;align-items:center;gap:12px;padding:0 20px;background:#0a0c0e;border-bottom:1px solid #ffffff12;font-size:11px;font-weight:900;letter-spacing:.15em;text-transform:uppercase}.band i{width:4px;height:14px;border-radius:2px}.band em{font-style:normal;font-size:9px;background:#ffffff1a;border-radius:5px;padding:2px 6px;color:#d1d5db;letter-spacing:0}.band span{margin-left:auto;width:28px;height:28px;border-radius:8px;background:#ffffff0d;border:1px solid #ffffff0d;display:flex;align-items:center;justify-content:center;color:#9ca3af}
.title{padding:20px 18px 4px}.title h2{font-size:21px;font-weight:800;letter-spacing:-.02em}.title p{font-size:12px;color:#8b919b;margin-top:3px}
.rail{display:flex;gap:10px;padding:8px 14px}.glow{position:relative;overflow:hidden;border-radius:18px;border:1px solid #ffffff17;background:#0f1013;padding:14px}.glow .light{position:absolute;inset:0;opacity:.75}.glow>*:not(.light){position:relative}.glow.wide{width:236px;flex-shrink:0}.gtop{display:flex;justify-content:space-between;align-items:flex-start}
.tiles{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:8px 12px}.glow.tile{padding:12px}.rank{width:22px;text-align:center;font-size:15px;font-weight:800;color:#6b7280}
.block{margin:0 12px;border-radius:18px;background:#ffffff0a;border:1px solid #ffffff12;overflow:hidden}.block .row+.row{border-top:1px solid #ffffff0d}.star{color:#fde047;display:flex}
.fpill{position:absolute;z-index:4;top:10px;left:50%;transform:translateX(-50%);height:34px;border-radius:17px;background:#16181ccc;border:1px solid #ffffff1f;box-shadow:0 6px 18px #0009;display:flex;align-items:center;padding:3px;font-size:12px}.fpill>*{height:26px;border-radius:13px;display:flex;align-items:center;gap:5px;padding:0 12px;color:#9ca3af}.fpill b{background:#fff;color:#000}
.h{display:flex;align-items:center;gap:10px}.h i{width:4px;border-radius:2px;flex-shrink:0}.h em{font-style:normal;color:#8b919b}.h span{margin-left:auto;color:#8b919b;display:flex}.h h2{font-size:21px;font-weight:800;letter-spacing:-.02em}
.h1x{padding:20px 20px 6px 18px}.h1x i{height:19px}.h1x em{font-size:15px;font-weight:600;margin-top:4px}
.h2x{padding:18px 20px 4px 18px}.h2x i,.stuck i{height:13px}.h2x b,.stuck b{font-size:11.5px;font-weight:900;letter-spacing:.14em;text-transform:uppercase}.h2x em,.stuck em{font-size:11.5px;font-weight:600}.h2x u{flex:1;height:1px;background:#ffffff1c}.h2x span{margin-left:0}
.h3x{padding:18px 20px 6px 16px;gap:12px}.h3x q{quotes:none;width:36px;height:36px;border-radius:11px;display:flex;align-items:center;justify-content:center}.h3x h2{font-size:19px}.h3x p{font-size:12px;color:#8b919b;margin-top:2px}
.h5x{margin:10px 12px 2px;padding:0 14px;height:46px;border-radius:14px;background:#ffffff0f;border:1px solid #ffffff14}.h5x i{height:16px}.h5x h2{font-size:17px}.h5x em{font-size:13px;font-weight:600;margin-top:2px}
.stuck{position:relative;z-index:3;height:38px;padding:0 20px 0 18px;background:#0b0d10ee;border-bottom:1px solid #ffffff26;box-shadow:0 8px 18px #0009}.desk .h{padding-left:20px;padding-right:22px}.desk .h5x{margin:12px 18px 2px}
.fade{position:absolute;inset:auto 0 64px;height:40px;background:linear-gradient(transparent,#000)}.dock{position:absolute;inset:auto 0 0;height:64px;background:#000;border-top:1px solid #ffffff12;display:flex;align-items:center;justify-content:space-around;color:#9ca3af}.act{width:48px;height:38px;border-radius:12px;background:#ffffff1a;color:#fff;display:flex;align-items:center;justify-content:center}.plus{width:44px;height:34px;border-radius:11px;background:#fff;color:#000;display:flex;align-items:center;justify-content:center}
.isl{position:absolute;z-index:4;bottom:74px;left:50%;transform:translateX(-50%);height:38px;border-radius:19px;padding:0 16px;background:#101114e6;border:1px solid #ffffff1f;display:flex;align-items:center;gap:7px;font-size:13px;font-weight:700}
.desk .list{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:8px 18px}.desk .tiles{grid-template-columns:repeat(4,1fr);padding:8px 18px;gap:10px}.desk .rail{padding:8px 18px}.desk .glow.wide{width:278px}.desk .title{padding:18px 20px 4px}.desk .block{margin:0 18px;display:grid;grid-template-columns:repeat(2,1fr)}`;
const fs = require('fs');
const fonts = `<style>${fs.readFileSync(path.join(ROOT, 'public/fonts/fonts.css'), 'utf8').replace(/url\(\/fonts\//g, `url(file://${ROOT}/public/fonts/`)}</style>`;
const CLOUD = '/opt/pw-browsers/chromium';
(async () => {
  const b = await chromium.launch(fs.existsSync(CLOUD) ? { executablePath: CLOUD } : {});
  const p = await b.newPage({ deviceScaleFactor: 1.5 });
  const draw = async (html, w, out) => {
    const f = path.join(require('os').tmpdir(), 'feeds-round5.html');
    fs.writeFileSync(f, `<!doctype html><meta charset="utf-8">${fonts}<style>${css}</style>${html}`);
    await p.setViewportSize({ width: w, height: 800 });
    await p.goto('file://' + f); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(__dirname, out), fullPage: true });
  };
  await draw(`<h1>Feeds · entre hoy y la A</h1><p class="lead">El encabezado, la isla de temas y el dock no cambian. Los feeds son de ejemplo.</p><div class="grid">${Object.values(OPT).map(phone).join('')}</div>`, 1346, 'options-5.png');
  await draw(`<h1>Feeds · entre hoy y la A, en desktop</h1><p class="lead">Se reparten en columnas según el ancho de la ventana.</p><div class="dgrid">${['a1', 'a2', 'a3', 'a6'].map((k) => desk(OPT[k])).join('')}</div>`, 1276, 'options-5-desktop.png');
  await b.close();
})();
