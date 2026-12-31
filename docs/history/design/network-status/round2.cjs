// Round 2 (owner 2026-12-31): Trends from round 1's "B", and Network Status from its "2" but about the last 24 hours, with no
// chart that keeps moving. Real numbers read 2026-12-31 (day.json: 3 s of Jetstream for each hour and Bluesky's own list of
// incidents; data.json: the relay's servers, trends). Totals are those seconds carried to the whole hour. Faces, the fireworks and
// the quoted post are placeholders. Hours are shown at UTC-3.
// Run: node docs/history/design/network-status/round2.cjs → trends-2.png, status-2.png, desktop-2.png
const path = require('path'), fs = require('fs'), os = require('os');
const ROOT = path.join(__dirname, '..', '..', '..', '..');
module.paths.unshift(path.join(ROOT, 'node_modules'));
const R = require('react'), S = require('react-dom/server'), L = require('lucide-react');
const { chromium } = require('playwright');
const D = require('./data.json'), Y = require('./day.json');
const CSS1 = fs.readFileSync(path.join(__dirname, 'round1.cjs'), 'utf8').match(/const CSS = `([\s\S]*?)`;/)[1];
const I = (n, s = 18, x = {}) => S.renderToStaticMarkup(R.createElement(L[n], { size: s, strokeWidth: 2, ...x }));
const k = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(Math.round(n));

// ---- Trends
const CAT = { politics: ['Politics', '#f43f5e'], 'science-tech': ['Tech & Science', '#22d3ee'], sports: ['Sports', '#22c55e'], culture: ['Culture', '#f59e0b'], entertainment: ['Entertainment', '#a855f7'], business: ['Business', '#60a5fa'], other: ['Other', '#9ca3af'] };
const ST = { trending: ['Rising', '#6ee7b7', '#10b98126', 'TrendingUp'], saturating: ['Peaking', '#fcd34d', '#f59e0b26', 'Flame'], cooling: ['Cooling', '#7dd3fc', '#0ea5e91a', 'TrendingDown'], stale: ['Fading', '#a1a1aa', '#ffffff0d', 'Minus'] };
const age = (t) => { const h = (new Date(D.takenAt) - new Date(t)) / 36e5; return h < 1 ? Math.round(h * 60) + 'm' : h < 48 ? Math.round(h) + 'h' : Math.round(h / 24) + 'd'; };
const T = D.trends, NY = T.find((t) => /World welcomes/.test(t.displayName));
const face = (h, s) => `<i style="width:${s}px;height:${s}px;background:linear-gradient(140deg,hsl(${h % 360} 60% 68%),hsl(${(h + 40) % 360} 55% 38%))"></i>`;
const faces = (i) => `<span class="faces">${[0, 1, 2].map((j) => face(i * 67 + j * 110, 22)).join('')}</span>`;
const chip = (t) => { const s = ST[t.status]; return `<span class="chip" style="color:${s[1]};background:${s[2]}">${I(s[3], 11, { strokeWidth: 2.6 })}${s[0]}</span>`; };
const cat = (t) => `<span class="cat"><u style="background:${CAT[t.category][1]}"></u>${CAT[t.category][0]}</span>`;
const meta = (t) => `<div class="meta">${cat(t)}<span>${k(t.postCount)} posts</span><span>${age(t.startedAt)}</span></div>`;
const row = (t, n, o = {}) => `<div class="tr"><div class="rk2"><b>${n}</b><span style="color:${ST[t.status][1]}">${I(ST[t.status][3], 14, { strokeWidth: 2.6 })}</span></div><div class="tx"><h4>${t.displayName}</h4>${o.short ? '' : `<p>${t.description}</p>`}${meta(t)}</div>${faces(T.indexOf(t))}</div>`;
const rays = (x, y, r, c) => Array.from({ length: 22 }, (_, i) => { const a = i / 22 * 6.283, q = r * (.75 + (i % 3) * .14); return `<path d="M${x + Math.cos(a) * r * .22},${y + Math.sin(a) * r * .22}Q${x + Math.cos(a) * q * .7},${y + Math.sin(a) * q * .7} ${x + Math.cos(a) * q},${y + Math.sin(a) * q + r * .1}" stroke="${c}" stroke-width="1.6" stroke-linecap="round" fill="none" opacity=".85"/><circle cx="${x + Math.cos(a) * q}" cy="${y + Math.sin(a) * q + r * .1}" r="1.8" fill="#fff"/>`; }).join('');
const photo = `<svg class="ph" viewBox="0 0 366 260" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#0b1033"/><stop offset="1" stop-color="#5b2a5e"/></linearGradient></defs><rect width="366" height="260" fill="url(#s)"/>${rays(110, 72, 62, '#fbbf24')}${rays(250, 58, 50, '#f472b6')}${rays(190, 120, 38, '#67e8f9')}${Array.from({ length: 24 }, (_, i) => { const h = 34 + (i * 37 % 62); return `<rect x="${i * 16}" y="${260 - h - 40}" width="14" height="${h + 40}" fill="#0a0b1c"/><rect x="${i * 16 + 4}" y="${260 - h - 28}" width="2.5" height="3" fill="#fde68a"/>`; }).join('')}</svg>`;
const leadPhoto = (t, cls = '') => `<div class="lead2 ${cls}">${photo}<div class="sh2"></div><div class="lin"><div class="lt">${chip(t)}${faces(1)}</div><div><h3>${t.displayName}</h3><p>${t.description}</p>${meta(t)}</div></div></div>`;
const leadPost = (t) => { const c = CAT[t.category][1]; return `<div class="lead2 words" style="background:radial-gradient(120% 130% at 0% 0%,${c}40,transparent 62%),#ffffff0a"><div class="lt">${chip(t)}${faces(0)}</div><h3>${t.displayName}</h3><p>${t.description}</p>${meta(t)}
  <div class="q">${face(200, 30)}<div><b>Name <small>@handle</small></b><span>The most liked post about this topic, in its own words, up to three lines.</span><em>${I('Heart', 12)} 1.2k ${I('MessageCircle', 12)} 84</em></div></div></div>`; };
const tile = (t, n) => `<div class="tile2" style="background:radial-gradient(130% 120% at 0% 0%,${CAT[t.category][1]}38,transparent 65%),#ffffff0a"><div class="lt"><b class="n">${n}</b>${chip(t)}</div><h4>${t.displayName}</h4><div class="meta">${cat(t)}</div><div class="meta">${k(t.postCount)} posts<span>${age(t.startedAt)}</span></div></div>`;
const sect = (t, n, c) => `<div class="sect"><i style="background:${c};box-shadow:0 0 10px ${c}88"></i><h2>${t}</h2><em>${n}</em></div>`;
const rest = T.filter((t) => t !== NY && t.category !== 'politics' || ['trending'].includes(t.status)).filter((t) => t !== NY);
const TR = {
  B1: ['B1 · Destacado con foto', 'El número 1 con una foto o video de los posts de ese tema. En la lista, el estado pasa a ser un ícono de color bajo el número: hoy "Rising" se repite en cada fila.', () => `<div class="lw">${leadPhoto(NY)}</div>` + rest.slice(0, 6).map((t, i) => row(t, i + 2)).join('')],
  B2: ['B2 · Destacado con un post', 'El número 1 muestra el post con más likes sobre el tema: se ve qué dice la gente sin entrar. Es también lo que mostraría la B1 cuando no hay ninguna foto.', () => `<div class="lw">${leadPost(T[0])}</div>` + rest.slice(1, 6).map((t, i) => row(t, i + 2)).join('')],
  B3: ['B3 · Podio: 1 + 2 + lista', 'Los tres primeros destacados (uno grande y dos medianos), y los demás en filas más bajas, sin descripción. Entran más temas en la pantalla.', () => `<div class="lw">${leadPhoto(NY, 'low')}<div class="two">${tile(rest[0], 2)}${tile(rest[1], 3)}</div></div>` + rest.slice(2, 9).map((t, i) => row(t, i + 4, { short: 1 })).join('')],
};
const pill = `<div class="pill">${I('Compass', 16)}${I('LayoutGrid', 16)}<b>${I('TrendingUp', 15)}Trends</b>${I('Users', 16)}<u></u>${I('Search', 16)}</div>`;
const dock = `<div class="dock">${I('House', 21)}<span class="act">${I('Compass', 21)}</span><span class="plus">${I('Plus', 22)}</span>${I('MessageCircle', 21)}${I('User', 21)}</div>`;
const trendPhone = ([n, d, b]) => `<div class="opt"><h3>${n}</h3><p>${d}</p><div class="phone" style="height:844px"><div class="top"><span class="rb">${I('Menu', 18)}</span>${pill}<span class="rb">${I('Bell', 18)}</span></div>${b()}<div class="fade"></div>${dock}</div></div>`;

// ---- Network Status: the last 24 hours
const HS = Y.hours, per = Y.seconds, N = HS.length;
const at = (h) => { const x = new Date(h.at - 3 * 36e5).getUTCHours(); return `${x % 12 || 12} ${x < 12 ? 'AM' : 'PM'}`; };
const tot = (f) => HS.reduce((a, h) => a + f(h), 0) / per * 3600;
const rate = HS.map((h) => h.all / per), hi = rate.indexOf(Math.max(...rate)), lo = rate.indexOf(Math.min(...rate));
const vsY = Math.round((HS[N - 1].all / Y.yesterday.all - 1) * 100);
const KIND = [['Likes', 'like', '#3987e5'], ['Posts', 'post', '#d95926'], ['Reposts', 'repost', '#199e70'], ['Follows', 'follow', '#c98500']];
const total = tot((h) => h.all);
const ticks = (w, y, xAt) => [0, 6, 12, 18, 23].map((i) => `<text x="${xAt(i)}" y="${y}" fill="#8b8b94" font-size="9.5" text-anchor="${i === 0 ? 'start' : i === 23 ? 'end' : 'middle'}">${i === 23 ? 'now' : at(HS[i])}</text>`).join('');
const area = (w = 334, h = 118) => { const m = 600, X = (i) => i * w / (N - 1), V = (y) => h - y / m * h, p = rate.map((y, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${V(y).toFixed(1)}`).join('');
  const mark = (i, t, dy) => `<circle cx="${X(i)}" cy="${V(rate[i])}" r="4" fill="#3987e5" stroke="#15191b" stroke-width="2"/><text x="${X(i)}" y="${V(rate[i]) + dy}" fill="#e4e4e7" font-size="10" font-weight="600" text-anchor="middle">${t}</text>`;
  return `<svg viewBox="0 -6 ${w} ${h + 26}" width="100%">${[200, 400, 600].map((g) => `<line x1="0" x2="${w}" y1="${V(g)}" y2="${V(g)}" stroke="#ffffff12"/>`).join('')}<line x1="0" x2="${w}" y1="${h}" y2="${h}" stroke="#ffffff2a"/><path d="${p}L${w},${h}L0,${h}Z" fill="#3987e5" opacity=".12"/><path d="${p}" fill="none" stroke="#3987e5" stroke-width="2" stroke-linejoin="round"/>${mark(hi, `${Math.round(rate[hi])}/s`, -9)}${mark(lo, `${Math.round(rate[lo])}/s`, 17)}${ticks(w, h + 16, X)}</svg>`; };
const strip = (lab = true) => `<div class="strip">${HS.map(() => '<i></i>').join('')}</div>${lab ? `<div class="ax"><span>${at(HS[0])} yesterday</span><span>now</span></div>` : ''}`;
const stacked = (w = 334, h = 150, sel = hi) => { const m = 600, o = 28, b = (w - o) / N, V = (y) => y / per / m * h; let s = '';
  HS.forEach((x, i) => { let y = h; [...KIND.map((q) => [x[q[1]], q[2]]), [x.all - KIND.reduce((a, q) => a + x[q[1]], 0), '#6b7280']].forEach(([v, c]) => { const e = V(v); y -= e; if (e > 1.2) s += `<rect x="${o + i * b + 1}" y="${y}" width="${b - 2}" height="${Math.max(.8, e - 1.5)}" rx="1.5" fill="${c}" opacity="${i === sel ? 1 : .62}"/>`; }); });
  return `<svg viewBox="0 -4 ${w} ${h + 22}" width="100%">${[200, 400].map((g) => `<line x1="${o}" x2="${w}" y1="${h - g / m * h}" y2="${h - g / m * h}" stroke="#ffffff12"/><text x="0" y="${h - g / m * h + 3}" fill="#8b8b94" font-size="8.5">${g}/s</text>`).join('')}${s}<line x1="${o}" x2="${w}" y1="${h}" y2="${h}" stroke="#ffffff2a"/>${ticks(w, h + 15, (i) => i === 0 ? o : i === 23 ? w : o + (i + .5) * b)}</svg>`; };
const mini = (key, c, w = 128, h = 34) => { const v = HS.map((x) => x[key]), m = Math.max(...v) * 1.1, p = v.map((y, i) => `${i ? 'L' : 'M'}${(i * w / (N - 1)).toFixed(1)},${(h - y / m * h).toFixed(1)}`).join(''); return `<svg viewBox="0 -3 ${w} ${h + 4}" width="100%"><path d="${p}L${w},${h}L0,${h}Z" fill="${c}" opacity=".14"/><path d="${p}" fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round"/><line x1="0" x2="${w}" y1="${h}" y2="${h}" stroke="#ffffff22"/></svg>`; };
const card = (t, b, r = '') => `<div class="card">${t ? `<div class="ct"><b>${t}</b>${r ? `<small>${r}</small>` : ''}</div>` : ''}${b}</div>`;
const slim = `<div class="slim">${I('CircleCheck', 16)}Everything is working<span>Read at 5:45 PM ${I('RefreshCw', 13)}</span></div>`;
const big = `<div class="hero"><strong>${k(total)}</strong><div>actions in 24 hours<br><small>estimated from every hour</small></div></div>`;
const facts = `<div class="facts"><div><small>Busiest</small><b>${at(HS[hi])}</b></div><div><small>Quietest</small><b>${at(HS[lo])}</b></div><div><small>Now vs yesterday</small><b>${vsY > 0 ? '+' : ''}${vsY}%</b></div></div>`;
const hb = (rows, f) => { const m = Math.max(...rows.map((r) => r[1])); return rows.map((r) => `<div class="hb"><span>${r[0]}</span><div><i style="width:${r[1] / m * 100}%;background:${r[2] || '#3987e5'}"></i></div><b>${f(r[1])}</b></div>`).join(''); };
const kinds = hb(KIND.map((q) => [q[0], tot((h) => h[q[1]]), q[2]]), k);
const add = (key) => HS.reduce((a, h) => { for (const x in h[key]) a[x] = (a[x] || 0) + h[key][x]; return a; }, {});
const M = add('media'), G = add('langs'), sum = (o) => Object.values(o).reduce((a, b) => a + b, 0), pc = (n) => Math.round(n) + '%';
const media = hb([['Text only', M.text], ['Photos', (M.images || 0) + (M.gallery || 0)], ['Links', M.external], ['Quotes', M.record], ['Videos', M.video]].map((x) => [x[0], x[1] / sum(M) * 100]), pc);
const said = sum(G) - (G['?'] || 0), langs = hb(Object.entries(G).filter((x) => x[0] !== '?').sort((a, b) => b[1] - a[1]).slice(0, 5).map(([l, n]) => [new Intl.DisplayNames('en', { type: 'language' }).of(l), n / said * 100]), pc);
const H = D.hosts;
const tiles = `<div class="tiles">${[['Servers', H.active.toLocaleString('en'), 'active'], ['Accounts', k(H.accounts), 'on every server'], ['Independent', k(H.accounts - H.bskyAccounts), 'outside Bluesky']].map((t) => `<div><small>${t[0]}</small><b>${t[1]}</b><span>${t[2]}</span></div>`).join('')}</div>`;
const top = hb(H.top.slice(0, 5), k);
const SV = [['Your server', 160], ['Feeds and search', 132], ['Relay', 346], ['Accounts directory', 166], ['Live stream', 279]];
const services = SV.map((s) => `<div class="sv"><div><b>${s[0]}</b></div><span class="ok">${I('Check', 11, { strokeWidth: 3 })}OK</span><em>${s[1]} ms</em></div>`).join('');
const PAST = [['Dec 28', 'Service disruption', 'App, feeds, photos and videos', '3 h 1 min'], ['Dec 22', 'Delayed events on Jetstream', 'Relay and live stream', '6 h 11 min'], ['Dec 22', 'App instability', 'App, feeds, photos and videos', '49 min']];
const past = PAST.map((p) => `<div class="sv"><div><b>${p[1]}</b><small>${p[0]} · ${p[2]}</small></div><em style="width:auto">${p[3]}</em></div>`).join('');
const health = card('Service, hour by hour', strip() + `<div class="note">${I('Check', 13, { strokeWidth: 3 })}No problems in the last 24 hours</div>`);
const sel = HS[hi];
const detail = `<div class="det"><div class="dh"><b>${at(sel)}</b><span>${Math.round(rate[hi])} actions per second</span></div><div class="leg">${KIND.map((q) => `<div><u style="background:${q[2]}"></u><span>${q[0]}</span><b>${Math.round(sel[q[1]] / per)}/s</b></div>`).join('')}</div></div>`;
const legend = `<div class="lgr">${[...KIND.map((q) => [q[0], q[2]]), ['Other', '#6b7280']].map((q) => `<span><u style="background:${q[1]}"></u>${q[0]}</span>`).join('')}</div>`;
const multi = `<div class="mm">${KIND.map((q) => { const v = HS.map((h) => h[q[1]]), p = v.indexOf(Math.max(...v)); return `<div class="card"><div class="mt"><u style="background:${q[2]}"></u>${q[0]}</div><strong>${k(tot((h) => h[q[1]]))}</strong>${mini(q[1], q[2])}<small>most at ${at(HS[p])}</small></div>`; }).join('')}</div>`;
const tail = card('Bluesky’s last problems', past) + card('Services', services, 'answer time') + card('What was posted', media) + card('Languages', langs) + tiles + card('Biggest independent servers', top);
const NS = {
  '2A': ['2A · El día en una curva', 'Cuánto se movió la red en 24 horas, con la hora más activa y la más tranquila marcadas en la curva. Abajo, si hubo problemas hora por hora.', () => slim + card('Last 24 hours', big + area() + facts) + health + card('What people did', kinds) + tail],
  '2B': ['2B · Hora por hora', 'Una columna por hora, separada por lo que hizo la gente. Tocás una hora y abajo aparece su detalle. La franja verde de servicio usa las mismas horas.', () => slim + card('Last 24 hours', big + legend + stacked() + `<div style="padding-left:8.4%">${strip(false)}</div>` + detail, 'tap an hour') + facts + tail],
  '2C': ['2C · Cada cosa por separado', 'Likes, posts, reposts y follows, cada uno con su total y su propia curva del día. La más fácil de leer de un vistazo.', () => slim + card('', big + `<div class="gap"></div>` + strip() + `<div class="note">${I('Check', 13, { strokeWidth: 3 })}No problems in the last 24 hours</div>`) + multi + facts + tail],
};
const head = `<div class="sh"><span class="bk">${I('ChevronLeft', 20)}</span><h2>Network Status</h2><span class="done">DONE</span></div>`;
const statusPhone = ([n, d, b]) => `<div class="opt"><h3>${n}</h3><p>${d}</p><div class="phone set"><div class="grip"></div>${head}<div class="sbody">${b()}</div></div></div>`;

const CSS = CSS1 + `.opt>p{min-height:98px}.lw{padding:10px 12px 0}.lead2{position:relative;border:1px solid #ffffff1c;border-radius:22px;overflow:hidden}.lead2.words{padding:16px}.lead2 .ph{position:absolute;inset:0;width:100%;height:100%}.sh2{position:absolute;inset:0;background:linear-gradient(#0003 0%,#0000 30%,#000c 78%)}.lin{position:relative;height:268px;display:flex;flex-direction:column;justify-content:space-between;padding:14px}.low .lin{height:206px}
.lead2 h3{font-size:22px;font-weight:800;letter-spacing:-.02em;line-height:1.2}.lead2 p{font-size:13.5px;line-height:1.4;color:#e4e4e7;margin-top:5px}.words h3{margin-top:22px}.lin .meta{color:#d4d4d8}.lin .chip{backdrop-filter:blur(10px);background:#0009!important}.q{display:flex;gap:10px;margin-top:14px;background:#0005;border:1px solid #ffffff14;border-radius:16px;padding:12px}.q i{border-radius:50%;flex-shrink:0}.q b{font-size:12.5px}.q small{color:#8b8b94;font-weight:400}.q span{display:block;font-size:13px;line-height:1.4;color:#d4d4d8;margin:2px 0 7px}.q em{font-style:normal;font-size:11.5px;color:#a1a1aa;display:flex;gap:5px;align-items:center}.q em svg:nth-of-type(2){margin-left:8px}
.rk2{width:20px;text-align:center;flex-shrink:0}.rk2 b{font-size:13px;color:#a1a1aa;display:block;margin:1px 0 5px}.two{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}.tile2{border:1px solid #ffffff17;border-radius:18px;padding:12px;display:flex;flex-direction:column}.tile2 h4{margin:14px 0 auto;font-size:14.5px}.tile2 .n{font-size:13px;color:#d4d4d8}
.slim span{display:flex;gap:7px;align-items:center}.ct small{color:#8b8b94;font-size:11.5px}.facts{display:grid;grid-template-columns:1fr 1fr 1.25fr;gap:8px;margin-top:12px}.sbody>.facts{margin:0}.facts div{background:#ffffff0b;border-radius:13px;padding:10px 11px}.facts small{display:block;font-size:11px;color:#a1a1aa;margin-bottom:3px;white-space:nowrap}.facts b{font-size:15.5px}
.strip{display:flex;gap:2px}.strip i{flex:1;height:20px;border-radius:4px;background:#22a55a}.card .strip+.ax{margin:6px 0 10px}.note{display:flex;gap:7px;align-items:center;font-size:12.5px;color:#d4d4d8}.note svg{color:#4ade80}.det{background:#ffffff0b;border-radius:14px;padding:12px;margin-top:12px}.dh{display:flex;justify-content:space-between;font-size:13px}.dh span{color:#a1a1aa;font-size:12px}.lgr{display:flex;gap:12px;font-size:11.5px;color:#d4d4d8;margin-bottom:10px}.lgr span{display:flex;gap:5px;align-items:center}.lgr u,.mt u{width:8px;height:8px;border-radius:50%}
.mm{display:grid;grid-template-columns:1fr 1fr;gap:10px}.mt{display:flex;gap:6px;align-items:center;font-size:12.5px;color:#d4d4d8}.mm strong{display:block;font-size:25px;letter-spacing:-.03em;margin:4px 0 8px}.mm small{font-size:11px;color:#8b8b94}.gap{height:2px}.dl{display:grid;grid-template-columns:1.25fr 1fr;gap:12px;padding:14px 18px 0}.dl .lin{height:290px}.dl .two{grid-template-columns:1fr;margin:0}`;
const page = (h, s, b) => `<!doctype html><meta charset="utf8"><style>@font-face{font-family:Inter;src:url(file://${ROOT}/public/fonts/inter-latin-wght-normal.woff2);font-weight:100 900}${CSS}</style><h1>${h}</h1><div class="sub">${s}</div><div class="rowx">${b}</div>`;
const desk = `<div class="opt" style="width:1000px"><h3>Trends en desktop</h3><p style="min-height:0">Con la B3: el primero a la izquierda, el segundo y el tercero al lado, y los demás en dos columnas.</p><div class="desk"><div class="dt">${pill}</div><div class="dl">${leadPhoto(NY)}<div class="two">${tile(rest[0], 2)}${tile(rest[1], 3)}</div></div><div class="g2">${rest.slice(2, 10).map((t, i) => row(t, i + 4)).join('')}</div></div></div>
<div class="opt" style="width:1000px"><h3>Network Status en desktop</h3><p style="min-height:0">Con la 2B, en la misma ventana de Settings: el día a la izquierda, lo demás a la derecha.</p><div class="desk"><div class="win">${head}<div class="wg"><div>${slim}${card('Last 24 hours', big + legend + stacked() + `<div style="padding-left:8.4%">${strip(false)}</div>` + detail, 'click an hour')}${facts}${tiles}</div><div>${card('Bluesky’s last problems', past)}${card('Services', services, 'answer time')}${card('What was posted', media)}</div></div></div></div></div>`;
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}), p = await b.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 2 });
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ns-')), 'p.html');
  for (const [f, h] of [
    ['trends-2.png', page('Trends · segunda ronda, desde la B', 'Los temas y sus números son reales. La foto, las caritas y el post citado son de relleno; en B1 y B3 puse primero un tema con foto para mostrar cómo queda.', Object.values(TR).map(trendPhone).join(''))],
    ['status-2.png', page('Network Status · segunda ronda, desde la 2', 'Las últimas 24 horas, leídas una sola vez al entrar. Nada se mueve solo. Todos los números son reales.', Object.values(NS).map(statusPhone).join(''))],
    ['desktop-2.png', page('En desktop', '', desk)]]) {
    fs.writeFileSync(tmp, h); await p.setViewportSize({ width: 800, height: 600 }); await p.goto('file://' + tmp); await p.waitForTimeout(300);
    const s = await p.evaluate(() => [document.body.scrollWidth, document.documentElement.scrollHeight]); await p.setViewportSize({ width: s[0], height: s[1] });
    await p.screenshot({ path: path.join(__dirname, f) });
  }
  await b.close();
})();
