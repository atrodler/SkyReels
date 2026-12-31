// Network Status, round 4 (owner 2026-12-31): "condensing is not removing": everything of round 2 is back in sight (services, biggest
// independent servers, problems), each thing once, with more play in the shapes; the last hour is chosen when the page opens.
// Real numbers: day.json, data.json, incidents.json (Bluesky's own list). Run: node docs/history/design/network-status/round4.cjs → status-4.png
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
const T = D.trends, NY = T.find((t) => /wet New Year/.test(t.displayName));
const face = (h, s) => `<i style="width:${s}px;height:${s}px;background:linear-gradient(140deg,hsl(${h % 360} 60% 68%),hsl(${(h + 40) % 360} 55% 38%))"></i>`;
const faces = (i) => `<span class="faces">${[0, 1, 2].map((j) => face(i * 67 + j * 110, 22)).join('')}</span>`;
const chip = (t) => { const s = ST[t.status]; return `<span class="chip" style="color:${s[1]};background:${s[2]}">${I(s[3], 11, { strokeWidth: 2.6 })}${s[0]}</span>`; };
const cat = (t) => `<span class="cat"><u style="background:${CAT[t.category][1]}"></u>${CAT[t.category][0]}</span>`;
const meta = (t) => `<div class="meta">${cat(t)}<span>${k(t.postCount)} posts</span><span>${age(t.startedAt)}</span></div>`;
const row = (t, n, o = {}) => `<div class="tr"><div class="rk2"><b>${n}</b><span style="color:${ST[t.status][1]}">${I(ST[t.status][3], 14, { strokeWidth: 2.6 })}</span></div><div class="tx"><h4>${t.displayName}</h4>${o.short ? '' : `<p>${t.description}</p>`}${meta(t)}</div>${faces(T.indexOf(t))}</div>`;
const house = (x, y, w, c) => `<path d="M${x},${y}h${w}v${w * .7}h-${w}z" fill="${c}"/><path d="M${x - 4},${y}L${x + w / 2},${y - w * .5}L${x + w + 4},${y}z" fill="#eef4fb"/><rect x="${x + w * .2}" y="${y + w * .2}" width="${w * .18}" height="${w * .22}" fill="#fcd34d"/><rect x="${x + w * .6}" y="${y + w * .2}" width="${w * .18}" height="${w * .22}" fill="#fcd34d"/>`;
const photo = `<svg class="ph" viewBox="0 0 366 290" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="#5b7391"/><stop offset="1" stop-color="#c3cfdd"/></linearGradient></defs><rect width="366" height="290" fill="url(#s)"/><path d="M0,120Q90,50 180,105T366,80V290H0z" fill="#9fb1c5"/><path d="M0,165Q120,105 230,150T366,135V290H0z" fill="#d7e1ec"/><path d="M0,215Q160,165 366,205V290H0z" fill="#eef4fb"/>${[[30, 150, 30, '#8a6f62'], [78, 141, 26, '#6d5a55'], [128, 150, 34, '#94786a'], [190, 158, 28, '#705d58'], [240, 152, 32, '#8a6f62'], [300, 156, 30, '#6d5a55'], [64, 190, 36, '#7c655c'], [214, 196, 38, '#94786a']].map((h) => house(...h)).join('')}${Array.from({ length: 60 }, (_, i) => `<circle cx="${i * 83 % 366}" cy="${i * 47 % 280}" r="${1 + i % 3 * .6}" fill="#fff" opacity=".8"/>`).join('')}</svg>`;
const leadPhoto = (t, cls = '') => `<div class="lead2 ${cls}">${photo}<div class="sh2"></div><div class="lin"><div class="lt">${chip(t)}${faces(1)}</div><div><h3>${t.displayName}</h3><p>${t.description}</p><div class="mrow">${meta(t)}<span class="src">${I('Newspaper', 11)}Sky News</span></div></div></div></div>`;
const leadPost = (t) => { const c = CAT[t.category][1]; return `<div class="lead2 words" style="background:radial-gradient(120% 130% at 0% 0%,${c}40,transparent 62%),#ffffff0a"><div class="lt">${chip(t)}${faces(0)}</div><h3>${t.displayName}</h3><p>${t.description}</p>${meta(t)}</div>`; };
const tile = (t, n) => `<div class="tile2" style="background:radial-gradient(130% 120% at 0% 0%,${CAT[t.category][1]}38,transparent 65%),#ffffff0a"><div class="lt"><b class="n">${n}</b>${chip(t)}</div><h4>${t.displayName}</h4><div class="meta">${cat(t)}</div><div class="meta">${k(t.postCount)} posts<span>${age(t.startedAt)}</span></div></div>`;
const sect = (t, n, c) => `<div class="sect"><i style="background:${c};box-shadow:0 0 10px ${c}88"></i><h2>${t}</h2><em>${n}</em></div>`;
const rest = T.filter((t) => t !== NY && t.category !== 'politics' || ['trending'].includes(t.status)).filter((t) => t !== NY);
const TR = {
  1: ['Con portada', 'La foto es la portada de una nota periodística que la gente compartió en ese tema, y dice de qué medio es.', () => `<div class="lw">${leadPhoto(NY)}</div>` + rest.slice(0, 6).map((t, i) => row(t, i + 2)).join('')],
  2: ['Sin portada', 'Si ninguna nota sirve, no se inventa nada: queda la tarjeta con el color de la categoría, como en la B que elegiste.', () => `<div class="lw">${leadPost(T[0])}</div>` + rest.slice(1, 7).map((t, i) => row(t, i + 2)).join('')],
};
const pill = `<div class="pill">${I('Compass', 16)}${I('LayoutGrid', 16)}<b>${I('TrendingUp', 15)}Trends</b>${I('Users', 16)}<u></u>${I('Search', 16)}</div>`;
const dock = `<div class="dock">${I('House', 21)}<span class="act">${I('Compass', 21)}</span><span class="plus">${I('Plus', 22)}</span>${I('MessageCircle', 21)}${I('User', 21)}</div>`;
const trendPhone = ([n, d, b]) => `<div class="opt"><h3>${n}</h3><p>${d}</p><div class="phone" style="height:844px"><div class="top"><span class="rb">${I('Menu', 18)}</span>${pill}<span class="rb">${I('Bell', 18)}</span></div>${b()}<div class="fade"></div>${dock}</div></div>`;

// ---- Network Status: the last 24 hours
const INC = require('./incidents.json');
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
  HS.forEach((x, i) => { let y = h; [...KIND.map((q) => [x[q[1]], q[2]]), [x.all - KIND.reduce((a, q) => a + x[q[1]], 0), '#6b7280']].forEach(([v, c]) => { const e = V(v); y -= e; if (e > 1.2) s += `<rect x="${o + i * b + 1}" y="${y}" width="${b - 2}" height="${Math.max(.8, e - 1.5)}" rx="1.5" fill="${c}" opacity="${sel < 0 || i === sel ? 1 : .4}"/>`; }); });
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
const sel = HS[N - 1];
const detail = `<div class="det"><div class="dh"><b>${at(sel)}</b><span>${Math.round(rate[hi])} actions per second</span></div><div class="leg">${KIND.map((q) => `<div><u style="background:${q[2]}"></u><span>${q[0]}</span><b>${Math.round(sel[q[1]] / per)}/s</b></div>`).join('')}</div></div>`;
const legend = `<div class="lgr">${[...KIND.map((q) => [q[0], q[2]]), ['Other', '#6b7280']].map((q) => `<span><u style="background:${q[1]}"></u>${q[0]}</span>`).join('')}</div>`;
const multi = `<div class="mm">${KIND.map((q) => { const v = HS.map((h) => h[q[1]]), p = v.indexOf(Math.max(...v)); return `<div class="card"><div class="mt"><u style="background:${q[2]}"></u>${q[0]}</div><strong>${k(tot((h) => h[q[1]]))}</strong>${mini(q[1], q[2])}<small>most at ${at(HS[p])}</small></div>`; }).join('')}</div>`;
const tail = card('Bluesky’s last problems', past) + card('Services', services, 'answer time') + card('What was posted', media) + card('Languages', langs) + tiles + card('Biggest independent servers', top);
const day = KIND.map((q) => `<div><u style="background:${q[2]}"></u><span>${q[0]}</span><b>${k(tot((h) => h[q[1]]))}</b></div>`).join('');
const hour = KIND.map((q) => `<div><u style="background:${q[2]}"></u><span>${q[0]}</span><b>${Math.round(sel[q[1]] / per)}/s</b></div>`).join('');
const stripRow = `<div style="padding-left:8.4%">${strip(false)}</div>`;
const lastP = `<div class="lastp">${I('Check', 13, { strokeWidth: 3 })}<span>No problems today</span><small>Last one: Dec 28, for 3 h</small>${I('ChevronRight', 14)}</div>`;
const chart = () => card('', `<div class="two4"><div><small>Last hour</small><strong>${Math.round(rate[N - 1])}<i>/s</i></strong><em class="dn">${vsY}% vs yesterday</em></div><div><small>Last 24 hours</small><strong>${k(total)}</strong><em>estimated</em></div></div>` + stacked(334, 132, N - 1) + stripRow + `<div class="leg key k4">${hour}</div>`);
const seg = (t, l) => { const s = l.reduce((a, x) => a + x[1], 0); return `<div class="seg"><div class="sg"><b>${t}</b></div><div class="stack">${l.map((x, i) => `<i style="flex:${x[1]};background:${['#3987e5', '#2f6db8', '#28568d', '#234569', '#3a3f45'][i]}"></i>`).join('')}</div><p>${l.map((x) => `${x[0]} <b>${Math.round(x[1] / s * 100)}%</b>`).join('<span>·</span>')}</p></div>`; };
const ml = [['Text', M.text], ['Photos', (M.images || 0) + (M.gallery || 0)], ['Links', M.external], ['Quotes', M.record], ['Videos', M.video]];
const gl = Object.entries(G).filter((x) => x[0] !== '?').sort((a, b) => b[1] - a[1]), nm = (l) => new Intl.DisplayNames('en', { type: 'language' }).of(l);
const ll = [...gl.slice(0, 3).map(([l, n]) => [nm(l), n]), ['Other', gl.slice(3).reduce((a, x) => a + x[1], 0)]];
const posts = card('', seg('What people posted', ml) + seg('In which language', ll));
const NAMES = [['Your server', 'bsky.social', 'Server'], ['Feeds and search', 'AppView', 'Search'], ['Relay', 'joins every server', 'Waypoints'], ['Accounts', 'plc.directory', 'IdCard'], ['Live data', 'Jetstream', 'Radio']];
const MAXMS = 500, okc = '#4ade80';
// 4A: a ring that fills with the time each one takes.
const ring = (ms) => { const c = 2 * Math.PI * 19; return `<svg width="46" height="46" viewBox="0 0 46 46"><circle cx="23" cy="23" r="19" fill="none" stroke="#ffffff14" stroke-width="4"/><circle cx="23" cy="23" r="19" fill="none" stroke="#22a55a" stroke-width="4" stroke-linecap="round" stroke-dasharray="${c * Math.min(1, ms / MAXMS)} ${c}" transform="rotate(-90 23 23)"/></svg>`; };
const rings = card('Services', `<div class="rings">${SV.map((x, i) => `<div><span class="rg">${ring(x[1])}<q>${I(NAMES[i][2], 17)}</q></span><b>${x[1]}<small> ms</small></b><span>${NAMES[i][0].replace(' and search', '')}</span></div>`).join('')}</div>`, 'all 5 answering');
// 4B: a list with a line up to the time each one takes.
const lanes = card('Services', SV.map((x, i) => `<div class="lane"><span class="ib">${I(NAMES[i][2], 15)}</span><div><div class="ln"><b>${NAMES[i][0]}</b><small>${NAMES[i][1]}</small><em>${x[1]} ms</em></div><div class="lt4"><i style="width:${x[1] / MAXMS * 100}%"></i><u style="left:${x[1] / MAXMS * 100}%"></u></div></div></div>`).join(''), 'all 5 answering');
// Independent servers: the biggest five and the rest, areas by accounts.
const ind = H.accounts - H.bskyAccounts, t5 = H.top.slice(0, 5), restN = ind - t5.reduce((a, x) => a + x[1], 0);
const BL = ['#2a78d6', '#2568bb', '#2059a1', '#1c4a86', '#183c6d'];
const cell = (n, v, c, st) => `<div class="tc" style="background:${c};${st}"><b>${k(v)}</b><span>${n}</span></div>`;
const tree = card('Independent servers', `<div class="tree">${[t5.slice(0, 2), t5.slice(2)].map((l, r) => `<div class="tr4" style="flex:${l.reduce((a, x) => a + x[1], 0)}">${l.map((x, i) => cell(x[0], x[1], BL[r * 2 + i], `flex:${x[1]}`)).join('')}</div>`).join('')}<div class="tr4" style="flex:${restN}">${cell(`the other ${(H.active - H.bsky - 5).toLocaleString('en')} servers`, restN, '#ffffff12', 'flex:1')}</div></div><p class="cap"><b>${k(ind)}</b> accounts live outside Bluesky’s own servers, out of <b>${k(H.accounts)}</b></p>`, `${H.active.toLocaleString('en')} servers`);
const rank = card('Biggest independent servers', t5.map((x, i) => `<div class="rk4"><i style="width:${x[1] / t5[0][1] * 100}%"></i><em>${i + 1}</em><span>${x[0]}</span><b>${k(x[1])}</b></div>`).join('') + `<p class="cap"><b>${k(ind)}</b> accounts live outside Bluesky’s own servers, out of <b>${k(H.accounts)}</b></p>`, `${H.active.toLocaleString('en')} servers`);
// Problems: the last 14 days, one square a day.
const now = new Date(Y.takenAt), prob = INC.filter((x) => x.type === 'Incident'), D14 = Array.from({ length: 14 }, (_, i) => new Date(+now - (13 - i) * 864e5));
const same = (a, b) => a.toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
const days = `<div class="days">${D14.map((d) => { const n = prob.filter((x) => same(new Date(x.at), d)).length; return `<div><i class="${n ? 'bad' : ''}">${n || ''}</i><span>${d.getUTCDate()}</span></div>`; }).join('')}</div>`;
const short = (t) => t.replace(/ hours?/, ' h').replace(/ minutes?/, ' min').replace(' and ', ' ');
const lastTwo = prob.slice(0, 2).map((x) => `<div class="pb"><u></u><b>${x.title}</b><small>${new Date(x.at).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })}</small><em>${short(x.duration)}</em></div>`).join('');
const problems = card('Problems', days + lastTwo, 'last 14 days');
// What was posted: a hundred posts.
const P100 = ml.map((x) => [x[0], x[1] / sum(M) * 100]); { const f = P100.map((x) => Math.floor(x[1])); let left = 100 - f.reduce((a, b) => a + b); P100.map((x, i) => [i, x[1] - f[i]]).sort((a, b) => b[1] - a[1]).forEach(([i]) => { if (left-- > 0) f[i]++; }); P100.forEach((x, i) => { x[1] = f[i]; }); }
const PC = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181'], PI = ['Type', 'Image', 'Link', 'Quote', 'Play'];
const waffle = card('Of every 100 posts', `<div class="wf"><div class="dots">${P100.flatMap((x, i) => Array(x[1]).fill(PC[i])).map((c) => `<i style="background:${c}"></i>`).join('')}</div><div class="wl">${P100.map((x, i) => `<div><u style="background:${PC[i]}"></u><span>${x[0]}</span><b>${x[1]}</b></div>`).join('')}</div></div>`);
const five = gl.slice(0, 5).map(([l, n]) => [nm(l), n / said * 100]);
const lang4 = card('Languages', `<div class="lg4">${five.map((x) => `<div><i style="height:${Math.max(3, x[1] / five[0][1] * 74)}px"></i><b>${Math.round(x[1])}%</b><span>${x[0]}</span></div>`).join('')}</div>`);
const NS = {
  1: ['4A · Formas', 'Cada tema tiene su propia forma: anillos para los servicios, un mapa por tamaño para los servidores, y puntos para "de cada 100 posts".', () => slim + chart() + rings + problems + waffle + lang4 + tree],
  2: ['4B · Líneas', 'Los mismos datos, más sobria y en listas: una línea por servicio, un ranking con los servidores y barras divididas para lo publicado.', () => slim + chart() + lanes + problems + rank + posts],
};
const head = `<div class="sh"><span class="bk">${I('ChevronLeft', 20)}</span><h2>Network Status</h2><span class="done">DONE</span></div>`;
const statusPhone = ([n, d, b]) => `<div class="opt"><h3>${n}</h3><p>${d}</p><div class="phone set"><div class="grip"></div>${head}<div class="sbody">${b()}</div></div></div>`;

const CSS = CSS1 + `.opt>p{min-height:98px}.lw{padding:10px 12px 0}.lead2{position:relative;border:1px solid #ffffff1c;border-radius:22px;overflow:hidden}.lead2.words{padding:16px}.lead2 .ph{position:absolute;inset:0;width:100%;height:100%}.sh2{position:absolute;inset:0;background:linear-gradient(#0003 0%,#0000 25%,#000b 58%,#000e 88%)}.lin{position:relative;height:268px;display:flex;flex-direction:column;justify-content:space-between;padding:14px}.low .lin{height:206px}
.lead2 h3{font-size:22px;font-weight:800;letter-spacing:-.02em;line-height:1.2}.lead2 p{font-size:13.5px;line-height:1.4;color:#e4e4e7;margin-top:5px}.words h3{margin-top:22px}.lin .meta{color:#d4d4d8}.lin .chip{backdrop-filter:blur(10px);background:#0009!important}.q{display:flex;gap:10px;margin-top:14px;background:#0005;border:1px solid #ffffff14;border-radius:16px;padding:12px}.q i{border-radius:50%;flex-shrink:0}.q b{font-size:12.5px}.q small{color:#8b8b94;font-weight:400}.q span{display:block;font-size:13px;line-height:1.4;color:#d4d4d8;margin:2px 0 7px}.q em{font-style:normal;font-size:11.5px;color:#a1a1aa;display:flex;gap:5px;align-items:center}.q em svg:nth-of-type(2){margin-left:8px}
.rk2{width:20px;text-align:center;flex-shrink:0}.rk2 b{font-size:13px;color:#a1a1aa;display:block;margin:1px 0 5px}.two{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px}.tile2{border:1px solid #ffffff17;border-radius:18px;padding:12px;display:flex;flex-direction:column}.tile2 h4{margin:14px 0 auto;font-size:14.5px}.tile2 .n{font-size:13px;color:#d4d4d8}
.slim span{display:flex;gap:7px;align-items:center}.ct small{color:#8b8b94;font-size:11.5px}.facts{display:grid;grid-template-columns:1fr 1fr 1.25fr;gap:8px;margin-top:12px}.sbody>.facts{margin:0}.facts div{background:#ffffff0b;border-radius:13px;padding:10px 11px}.facts small{display:block;font-size:11px;color:#a1a1aa;margin-bottom:3px;white-space:nowrap}.facts b{font-size:15.5px}
.strip{display:flex;gap:2px}.strip i{flex:1;height:20px;border-radius:4px;background:#22a55a}.card .strip+.ax{margin:6px 0 10px}.note{display:flex;gap:7px;align-items:center;font-size:12.5px;color:#d4d4d8}.note svg{color:#4ade80}.det{background:#ffffff0b;border-radius:14px;padding:12px;margin-top:12px}.dh{display:flex;justify-content:space-between;font-size:13px}.dh span{color:#a1a1aa;font-size:12px}.lgr{display:flex;gap:12px;font-size:11.5px;color:#d4d4d8;margin-bottom:10px}.lgr span{display:flex;gap:5px;align-items:center}.lgr u,.mt u{width:8px;height:8px;border-radius:50%}
.mm{display:grid;grid-template-columns:1fr 1fr;gap:10px}.mt{display:flex;gap:6px;align-items:center;font-size:12.5px;color:#d4d4d8}.mm strong{display:block;font-size:25px;letter-spacing:-.03em;margin:4px 0 8px}.mm small{font-size:11px;color:#8b8b94}.gap{height:2px}.dl{display:grid;grid-template-columns:1.25fr 1fr;gap:12px;padding:14px 18px 0}.dl .lin{height:290px}.dl .two{grid-template-columns:1fr;margin:0}.opt>p{min-height:64px}
.top3{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:12px}.top3 small{font-size:12px;color:#a1a1aa;display:block}.top3 strong{font-size:42px;font-weight:800;letter-spacing:-.04em;line-height:1.05;display:block}.vs{text-align:right}.vs b{font-size:17px}.back{display:flex;gap:5px;align-items:center;font-size:12px;font-weight:600;background:#ffffff14;border-radius:99px;padding:7px 12px}.key{margin:0 0 12px}.stk{display:block}
.lastp{display:flex;gap:7px;align-items:center;font-size:12.5px;margin-top:12px;color:#fff}.lastp>svg:first-child{color:#4ade80}.lastp small{margin-left:auto;color:#a1a1aa;font-size:12px}.lastp>svg:last-child{color:#71717a}
.seg+.seg{margin-top:14px;padding-top:13px;border-top:1px solid #ffffff0f}.sg b{font-size:13px}.seg .stack{margin:9px 0 8px}.seg p{font-size:11px;color:#a1a1aa;white-space:nowrap}.seg p b{color:#fff;font-weight:600}.seg p span{margin:0 3px;color:#52525b}
.sp{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}.sp b{font-size:16px;font-weight:700;display:block}.sp b small{font-size:10px;color:#8b8b94;font-weight:500}.sp span{font-size:10.5px;color:#a1a1aa;white-space:nowrap}.netl{display:flex;gap:9px;align-items:center;font-size:12px;color:#a1a1aa;padding:4px 6px;line-height:1.45}.netl b{color:#fff}.netl svg{flex-shrink:0}
.mrow{display:flex;justify-content:space-between;align-items:flex-end}.src{display:flex;gap:5px;align-items:center;font-size:11px;color:#e4e4e7;background:#0008;border-radius:99px;padding:4px 9px;white-space:nowrap}.lead2.words{padding:16px}
.two4{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:8px}.two4>div+div{border-left:1px solid #ffffff14;padding-left:14px}.two4 small{font-size:12px;color:#a1a1aa;display:block}.two4 strong{font-size:36px;font-weight:800;letter-spacing:-.04em;line-height:1.15;display:block}.two4 strong i{font-style:normal;font-size:18px;color:#a1a1aa;font-weight:600;letter-spacing:0}.two4 em{font-style:normal;font-size:11.5px;color:#a1a1aa}.k4{margin:14px 0 0!important}
.rings{display:grid;grid-template-columns:repeat(5,1fr);text-align:center}.rg{position:relative;display:inline-block;width:46px;height:46px}.rg q{quotes:none;position:absolute;inset:0;display:grid;place-items:center;color:#e4e4e7}.rings b{display:block;font-size:14px;margin-top:6px}.rings b small{font-size:10px;color:#8b8b94;font-weight:500}.rings>div>span:last-child{font-size:10.5px;color:#a1a1aa;white-space:nowrap}
.lane{display:flex;gap:11px;align-items:center;padding:7px 0}.lane>div{flex:1}.ln{display:flex;align-items:baseline;gap:7px}.ln b{font-size:13.5px;font-weight:600}.ln small{font-size:11px;color:#8b8b94}.ln em{font-style:normal;margin-left:auto;font-size:12.5px;font-weight:600}.lt4{position:relative;height:2px;background:#ffffff17;margin-top:9px;border-radius:2px}.lt4 i{position:absolute;left:0;height:2px;background:#22a55a}.lt4 u{position:absolute;top:-3px;width:8px;height:8px;margin-left:-4px;border-radius:50%;background:#22a55a;box-shadow:0 0 0 2px #191d1f}
.tree{display:flex;flex-direction:column;gap:3px;height:204px}.tr4{display:flex;gap:3px;min-height:0}.tr4 .tc{min-width:0;padding:4px 9px}.col{display:flex;flex-direction:column;gap:3px;min-width:0}.tc{border-radius:8px;padding:7px 9px;min-height:0;overflow:hidden;display:flex;flex-direction:column;justify-content:center}.tc b{font-size:14px;line-height:1.15}.tc span{font-size:10px;color:#ffffffd0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cap{font-size:12px;color:#a1a1aa;margin-top:11px;line-height:1.45}.cap b{color:#fff}
.rk4{position:relative;display:flex;gap:10px;align-items:center;font-size:13px;padding:9px 11px;margin-top:4px;border-radius:9px;overflow:hidden;background:#ffffff08}.rk4 i{position:absolute;inset:0 auto 0 0;background:#2a78d64d;border-radius:0 6px 6px 0}.rk4>*:not(i){position:relative}.rk4 em{font-style:normal;color:#a1a1aa;width:10px}.rk4 span{flex:1}
.days{display:flex;gap:4px;margin-bottom:12px}.days div{flex:1;text-align:center}.days i{display:grid;place-items:center;height:22px;border-radius:6px;background:#22a55a;font-style:normal;font-size:11px;font-weight:800}.days i.bad{background:#e0a106;color:#1a1300}.days span{font-size:9px;color:#8b8b94}.pb{display:flex;gap:8px;align-items:center;font-size:12.5px;padding:5px 0}.pb u{width:8px;height:8px;border-radius:3px;background:#e0a106}.pb b{font-weight:600}.pb small{color:#8b8b94;font-size:11.5px}.pb em{font-style:normal;margin-left:auto;color:#d4d4d8}
.wf{display:flex;gap:18px;align-items:center}.dots{display:grid;grid-template-columns:repeat(10,1fr);gap:4px;width:158px;flex-shrink:0}.dots i{aspect-ratio:1;border-radius:3px}.wl{flex:1}.wl div{display:flex;gap:8px;align-items:center;font-size:12.5px;padding:4.5px 0}.wl u{width:8px;height:8px;border-radius:3px}.wl span{flex:1;color:#d4d4d8}
.lg4{display:grid;grid-template-columns:repeat(5,1fr);align-items:end;text-align:center;gap:8px}.lg4 i{display:block;max-width:24px;margin:0 auto 7px;background:#3987e5;border-radius:4px 4px 0 0}.lg4 b{display:block;font-size:13px}.lg4 span{font-size:10.5px;color:#a1a1aa}`;
const page = (h, s, b) => `<!doctype html><meta charset="utf8"><style>@font-face{font-family:Inter;src:url(file://${ROOT}/public/fonts/inter-latin-wght-normal.woff2);font-weight:100 900}${CSS}</style><h1>${h}</h1><div class="sub">${s}</div><div class="rowx">${b}</div>`;
const desk = `<div class="opt" style="width:1080px"><h3>En desktop</h3><p>Acá con la 4A: la misma ventana de Settings, en dos columnas.</p><div class="desk" style="width:1080px;height:1010px"><div class="win" style="inset:26px 50px">${head}<div class="wg"><div>${slim}${chart()}${problems}</div><div>${rings}${waffle}${tree}</div></div><div style="padding:10px 18px">${lang4}</div></div></div></div>`;
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {}), p = await b.newPage({ viewport: { width: 800, height: 600 }, deviceScaleFactor: 2 });
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ns-')), 'p.html');
  for (const [f, h] of [
    ['status-4.png', page('Network Status · cuarta ronda', 'Vuelve todo lo que faltaba, cada dato una sola vez. Al abrir ya está elegida la última hora; tocar otra columna cambia los números. Todos son reales.', Object.values(NS).map(statusPhone).join('') + desk)]]) {
    fs.writeFileSync(tmp, h); await p.setViewportSize({ width: 800, height: 600 }); await p.goto('file://' + tmp); await p.waitForTimeout(300);
    const s = await p.evaluate(() => [document.body.scrollWidth, document.documentElement.scrollHeight]); await p.setViewportSize({ width: s[0], height: s[1] });
    await p.screenshot({ path: path.join(__dirname, f) });
  }
  await b.close();
})();
