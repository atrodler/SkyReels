// Feeds tab round 4 (owner 2026-12-31): the "Featured" / "Popular" bands look dated. Ways to do without them.
// Run: node docs/history/design/feeds/round4.cjs → options-4.png (phones), options-4-desktop.png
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

const OPT = {
  today: ['Hoy', 'Dos barras de lado a lado, con contador y flecha.', () => band('Featured', 4, '#22d3ee') + list(feat) + band('Popular', 46, '#d946ef') + list(pop)],
  a: ['A · Títulos al aire', 'Sin barras. Un título grande que se va con el scroll, sin contador ni flecha. Lo más parecido a hoy, pero limpio.',
    () => title('Featured', 'Picked for this topic') + list(feat) + title('Popular', 'Most liked first') + list(pop)],
  b: ['B · Vitrina', 'Los destacados son tarjetas grandes que se deslizan de costado, con la luz del color de cada feed. Abajo, la lista de siempre.',
    () => title('Featured') + `<div class="rail">${feat.map((i) => glowCard(i, 'wide')).join('')}</div>` + title('Popular') + list(pop)],
  c: ['C · Mosaico y ranking', 'Destacados en 2 × 2, todos a la vista sin deslizar. Los populares van numerados, como una tabla de posiciones.',
    () => title('Featured') + `<div class="tiles">${feat.map((i) => glowCard(i, 'tile')).join('')}</div>` + title('Popular') + list(pop, { ranked: true, cls: 'flat' })],
  d: ['D · Una sola lista', 'Sin categorías: todo seguido, los destacados primero y con una chispa al lado del nombre. Entran más feeds por pantalla.',
    () => `<div style="height:10px"></div><div class="block">${[...feat, ...pop].map((i, k) => row(i, { cls: 'flat', star: k < 4 })).join('')}</div>`],
  e: ['E · Píldora flotante', 'Una píldora de vidrio chica dice en qué parte estás y cambia sola al bajar, como la fecha en un chat. Tocarla salta a la otra.',
    () => `<div class="fpill"><b>${I('Sparkles', 13)}Featured</b><span>${I('Flame', 13)}Popular</span></div><div style="height:54px"></div>` + list(feat) + `<div style="height:16px"></div>` + list(pop)],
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
    const f = path.join(require('os').tmpdir(), 'feeds-round4.html');
    fs.writeFileSync(f, `<!doctype html><meta charset="utf-8">${fonts}<style>${css}</style>${html}`);
    await p.setViewportSize({ width: w, height: 800 });
    await p.goto('file://' + f); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(__dirname, out), fullPage: true });
  };
  await draw(`<h1>Feeds · sin las barras de categorías</h1><p class="lead">El encabezado, la isla de temas y el dock no cambian. Los feeds son de ejemplo.</p><div class="grid">${Object.values(OPT).map(phone).join('')}</div>`, 1346, 'options-4.png');
  await draw(`<h1>Feeds · las mismas opciones en desktop</h1><p class="lead">Se reparten en columnas según el ancho de la ventana.</p><div class="dgrid">${['a', 'b', 'c', 'd'].map((k) => desk(OPT[k])).join('')}</div>`, 1276, 'options-4-desktop.png');
  await b.close();
})();
