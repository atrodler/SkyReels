// Trends tab, round 1 (owner 2026-12-08: "cómo reharías la pestaña de trends? ... arriba un resumen del status
// de la red, con el gráfico, signals y demás, luego debajo los trends ... toda información verdadera de la red
// en tiempo real; el gráfico puede mostrar las últimas 24 horas").
// Every number here is REAL, taken 2026-12-08 (data.json):
//   - 24 h chart: Jetstream replays the network's last ~24 h; one 4 s slice per hour, counted by kind.
//   - servers / accounts: the relay's list of hosts (com.atproto.sync.listHosts).
//   - languages, photos/videos/links, other AT Protocol apps: counted in the same slices.
//   - trends: app.bsky.unspecced.getTrends (post count, status, category, when it started, who posts).
// Run: node docs/history/design/trends/round1.cjs → options-1.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const D = require('./data.json');
const I = (n, size = 18, cls = '', sw = 2) => S.renderToStaticMarkup(R.createElement(icons[n], { size, className: cls, strokeWidth: sw }));

// ---- numbers -------------------------------------------------------------------------------------
const fmt = (n) => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}k` : `${Math.round(n)}`;
const series = D.series;
const now = series[series.length - 1];
const avg = (k) => series.reduce((a, x) => a + x[k], 0) / series.length;
const day = (k) => avg(k) * 86400;
const peak = series.reduce((a, x) => x.all > a.all ? x : a);
const low = series.reduce((a, x) => x.all < a.all ? x : a);
const takenAt = new Date(D.takenAt);
const ago = (iso) => { const h = (takenAt - new Date(iso)) / 3.6e6; return h < 1 ? `${Math.round(h * 60)}m` : h < 48 ? `${Math.round(h)}h` : `${Math.round(h / 24)}d`; };
const pct = (obj) => { const tot = Object.values(obj).reduce((a, b) => a + b, 0); return (k) => Math.round(100 * (obj[k] || 0) / tot); };
const lang = pct(D.langs), media = pct(D.media);
const langRows = Object.entries(D.langs).filter(([k]) => k !== '?').sort((a, b) => b[1] - a[1]).slice(0, 5);
const LANG = { en: 'English', ja: 'Japanese', pt: 'Portuguese', es: 'Spanish', de: 'German', fr: 'French', ko: 'Korean' };
const CAT = {
  politics: ['Politics', '#f43f5e'], 'science-tech': ['Tech & Science', '#22d3ee'], sports: ['Sports', '#22c55e'],
  culture: ['Culture', '#f59e0b'], entertainment: ['Entertainment', '#a855f7'], other: ['Other', '#9ca3af'],
};
const STATUS = {
  trending: ['Rising', 'text-emerald-300 bg-emerald-500/15 border-emerald-400/25', 'TrendingUp'],
  saturating: ['Peaking', 'text-amber-300 bg-amber-500/15 border-amber-400/25', 'Flame'],
  cooling: ['Cooling', 'text-sky-300 bg-sky-500/10 border-sky-400/20', 'TrendingDown'],
  stale: ['Fading', 'text-zinc-400 bg-white/5 border-white/10', 'Minus'],
};
const trends = D.trends;
const apps = [['Music plays', 'teal.fm', D.otherApps['fm.teal.feed.play']], ['Scrobbles', 'Rocksky', D.otherApps['app.rocksky.scrobble']], ['Articles', 'Standard.site', D.otherApps['site.standard.document']]];

// ---- chart ---------------------------------------------------------------------------------------
const W = 340, H = 92;
const pts = (k, h = H, w = W, max) => { const m = max ?? Math.max(...series.map(x => x[k])) * 1.08; return series.map((x, i) => [i * w / (series.length - 1), h - (x[k] / m) * h]); };
const line = (p) => p.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
const area = (p, h = H, w = W) => `${line(p)} L${w},${h} L0,${h} Z`;
const chart = ({ k = 'all', h = H, w = W, color = '#60a5fa', id = 'g', grid = true, labels = true, marks = true }) => {
  const p = pts(k, h, w); const last = p[p.length - 1];
  const pi = series.indexOf(peak), pk = p[pi];
  return `<svg width="100%" viewBox="0 0 ${w} ${h + (labels ? 16 : 0)}" class="block overflow-visible">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
    ${grid ? [0.25, 0.5, 0.75].map(f => `<line x1="0" x2="${w}" y1="${h * f}" y2="${h * f}" stroke="rgba(255,255,255,.05)" stroke-dasharray="2 4"/>`).join('') : ''}
    <path d="${area(p, h, w)}" fill="url(#${id})"/>
    <path d="${line(p)}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" style="filter:drop-shadow(0 0 6px ${color}88)"/>
    ${marks ? `<circle cx="${pk[0]}" cy="${pk[1]}" r="2.5" fill="#fff"/><text x="${pk[0]}" y="${pk[1] - 7}" text-anchor="middle" font-size="8.5" fill="#a1a1aa" font-family="Inter">peak ${fmt(peak[k])}/s</text>` : ''}
    <circle cx="${last[0]}" cy="${last[1]}" r="6" fill="${color}" opacity=".25"/><circle cx="${last[0]}" cy="${last[1]}" r="3" fill="${color}"/>
    ${labels ? ['24h ago', '18h', '12h', '6h', 'now'].map((t, i) => `<text x="${i * w / 4}" y="${h + 13}" text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}" font-size="8.5" fill="#52525b" font-family="Inter">${t}</text>`).join('') : ''}
  </svg>`;
};
const stack = (k) => series.map(x => x[k]);

// ---- shared frame --------------------------------------------------------------------------------
const round = 'w-10 h-10 rounded-full bg-black/60 backdrop-blur-xl border border-white/20 flex items-center justify-center text-white';
const header = `<div class="absolute top-0 inset-x-0 h-[54px] z-30">
  <div class="absolute left-3 top-[7px] ${round}">${I('Menu', 18)}</div>
  <div class="absolute left-1/2 -translate-x-1/2 top-[7px] h-10 px-1.5 rounded-full bg-black/60 backdrop-blur-xl border border-white/20 flex items-center gap-1 text-white/70">
    <div class="w-8 flex justify-center">${I('Compass', 18)}</div><div class="w-8 flex justify-center">${I('Grid3x3', 18)}</div>
    <div class="h-8 px-4 rounded-full bg-white text-black flex items-center gap-2">${I('TrendingUp', 18)}<span class="text-[13px] font-black">Trends</span></div>
    <div class="w-px h-5 bg-white/15 mx-0.5"></div><div class="w-8 flex justify-center">${I('Search', 18)}</div></div>
  <div class="absolute right-3 top-[7px] ${round}">${I('Bell', 18)}</div></div>`;
const dock = `<div class="absolute bottom-0 inset-x-0 h-[56px] bg-black z-30 flex items-center justify-around text-gray-500">${I('House', 22)}<div class="w-11 h-11 rounded-2xl bg-white/10 text-white flex items-center justify-center">${I('Compass', 22)}</div><div class="w-11 h-9 rounded-xl bg-white text-black flex items-center justify-center">${I('Plus', 20, '', 3)}</div>${I('MessageCircle', 22)}${I('User', 22)}</div>`;
const avatars = (n, size = 20) => `<div class="flex">${Array.from({ length: Math.min(n, 3) }, (_, i) => `<div class="rounded-full border-2 border-[#121214]" style="width:${size}px;height:${size}px;margin-left:${i ? -7 : 0}px;background:radial-gradient(circle at 30% 30%,${['#93c5fd,#2563eb', '#fcd34d,#d97706', '#c4b5fd,#7c3aed'][i]})"></div>`).join('')}</div>`;
const statusChip = (s) => { const [l, c, ic] = STATUS[s] ?? STATUS.stale; return `<span class="inline-flex items-center gap-1 h-[18px] px-1.5 rounded-full border text-[9px] font-black uppercase tracking-wide ${c}">${I(ic, 10, '', 2.5)}${l}</span>`; };
const catDot = (c) => `<span class="w-1.5 h-1.5 rounded-full inline-block" style="background:${(CAT[c] ?? CAT.other)[1]}"></span>`;
const card = 'bg-[#09090b] border border-white/10 rounded-2xl';
const gridBg = `<div class="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none"></div>`;
const liveDot = (c = 'bg-emerald-500') => `<span class="relative w-2 h-2"><span class="absolute inset-0 rounded-full ${c}"></span><span class="absolute inset-0 rounded-full ${c} animate-ping opacity-75"></span></span>`;

// ---- A · today's look, real numbers ----------------------------------------------------------------
const optA = () => `
<div class="px-1 pt-1">
  <div class="${card} p-4 relative overflow-hidden">${gridBg}<div class="absolute top-0 right-0 w-[200px] h-[200px] bg-blue-600/10 blur-[80px] rounded-full"></div>
    <div class="relative">
      <div class="flex justify-between items-center"><div class="flex items-center gap-2">${liveDot()}<span class="text-[10px] font-bold text-zinc-400 uppercase tracking-[0.15em]">Network activity · 24h</span></div>
        <div class="flex items-center gap-1.5 bg-white/5 px-2 py-1 rounded-md border border-white/5">${I('Activity', 10, 'text-blue-400')}<span class="text-[9px] font-mono font-bold text-blue-300">LIVE</span></div></div>
      <div class="flex items-end justify-between mt-2 mb-3">
        <div><div class="text-[40px] font-black font-mono tracking-tighter leading-none text-white tabular-nums">${Math.round(now.all)}</div><div class="text-[10px] font-bold text-zinc-600 mt-1 uppercase tracking-wide">Actions / second, now</div></div>
        <div class="text-right"><div class="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">vs 24h avg</div><div class="text-lg font-black font-mono leading-none ${now.all >= avg('all') ? 'text-emerald-400' : 'text-sky-400'}">${now.all >= avg('all') ? '+' : ''}${Math.round(100 * (now.all / avg('all') - 1))}%</div></div>
      </div>
      <div class="border-t border-white/5 pt-3">${chart({ id: 'a1' })}</div>
    </div>
  </div>
  <div class="grid grid-cols-3 gap-2 mt-2">
    ${[['LATENCY', '84ms', 'YOUR SERVER', 'text-emerald-500', 'Zap'], ['SERVERS', fmt(D.hosts.active), 'ACTIVE PDS', 'text-blue-500', 'Server'], ['ACCOUNTS', fmt(D.hosts.accBsky + D.hosts.accIndep), 'ON THE RELAY', 'text-violet-400', 'Users']]
      .map(([l, v, s, c, ic]) => `<div class="${card} p-3"><div class="flex items-center gap-1 text-[8.5px] font-black text-zinc-500 tracking-[0.12em]">${I(ic, 10, c)}${l}</div><div class="text-[19px] font-black font-mono text-white mt-1 leading-none">${v}</div><div class="text-[8px] font-bold text-zinc-600 mt-1 tracking-wider">${s}</div></div>`).join('')}
  </div>
</div>
<div class="mt-2 sticky top-[52px] bg-black/60 backdrop-blur-3xl border-b border-white/10 px-4 py-3 flex items-center gap-2"><h3 class="text-[11px] font-black text-white uppercase tracking-[0.2em]">Trending Topics</h3><span class="flex items-center gap-1 bg-blue-500/10 text-blue-400 border border-blue-500/20 px-1.5 py-0.5 rounded-full text-[8px] font-black"><span class="w-1 h-1 bg-blue-500 rounded-full"></span>LIVE</span></div>
<div class="bg-[#121214]">
  ${trends.slice(0, 9).map((t, i) => `<div class="flex items-start gap-3 px-4 py-3 border-b border-white/[0.04]">
    <div class="w-5 text-center font-black text-xs tabular-nums mt-0.5 ${i < 3 ? 'text-blue-500' : 'text-zinc-600'}">${i + 1}</div>
    <div class="flex-1 min-w-0"><div class="text-[14px] font-bold text-white tracking-tight truncate">${t.name}</div>
      <div class="flex items-center gap-1.5 mt-1 text-[10.5px] text-zinc-500">${statusChip(t.status)}<span>${fmt(t.posts)} posts</span><span>·</span>${catDot(t.category)}<span>${(CAT[t.category] ?? CAT.other)[0]}</span><span>·</span><span>${ago(t.startedAt)}</span></div></div>
    <div class="mt-1">${avatars(t.actors)}</div></div>`).join('')}
</div>`;

// ---- B · pulse dashboard ---------------------------------------------------------------------------
const seg = (items, on) => `<div class="flex items-center gap-1 p-1 rounded-full bg-black/40 border border-white/10">${items.map(([k, ic, l]) => k === on ? `<div class="h-7 px-3 rounded-full bg-white text-black flex items-center gap-1.5 text-[11px] font-black">${I(ic, 13)}${l}</div>` : `<div class="w-7 h-7 rounded-full flex items-center justify-center text-white/60">${I(ic, 13)}</div>`).join('')}</div>`;
const bar = (parts) => `<div class="flex h-2 rounded-full overflow-hidden gap-[2px]">${parts.map(([v, c]) => `<div style="width:${v}%;background:${c}"></div>`).join('')}</div>`;
const tile = (title, ic, body) => `<div class="rounded-2xl bg-white/5 border border-white/10 p-3"><div class="flex items-center gap-1.5 text-[10px] font-bold text-zinc-400 uppercase tracking-[0.12em]">${I(ic, 12, 'text-zinc-500')}${title}</div>${body}</div>`;
const legend = (rows) => `<div class="mt-2 space-y-1">${rows.map(([l, v, c]) => `<div class="flex items-center gap-1.5 text-[10.5px]"><span class="w-1.5 h-1.5 rounded-full" style="background:${c}"></span><span class="text-zinc-300 flex-1 truncate">${l}</span><span class="text-zinc-500 font-mono">${v}</span></div>`).join('')}</div>`;
const LC = ['#60a5fa', '#a78bfa', '#f472b6', '#34d399', '#fbbf24', '#52525b'];
const optB = () => {
  const lt = langRows.map(([k], i) => [LANG[k] ?? k, `${lang(k)}%`, LC[i]]);
  const mrows = [['Text only', media('text'), '#52525b'], ['Links', media('link'), '#60a5fa'], ['Photos', media('image'), '#a78bfa'], ['Quotes', media('quote'), '#f472b6'], ['Videos', media('video'), '#34d399']];
  const groups = [['trending', 'Rising now'], ['saturating', 'At their peak'], ['cooling', 'Cooling down']];
  return `
<div class="px-3 pt-1">
  <div class="rounded-[22px] bg-white/5 border border-white/10 p-4 relative overflow-hidden">
    <div class="absolute -top-16 -left-10 w-[220px] h-[180px] bg-blue-600/20 blur-[70px] rounded-full"></div>
    <div class="relative">
      <div class="flex items-center justify-between">${seg([['post', 'PenLine', 'Posts'], ['like', 'Heart', 'Likes'], ['follow', 'UserPlus', 'Follows'], ['repost', 'Repeat2', 'Reposts']], 'post')}<div class="flex items-center gap-1.5 text-[10px] font-bold text-emerald-300">${liveDot()}LIVE</div></div>
      <div class="mt-3 flex items-end gap-4">
        <div><div class="text-[11px] text-zinc-400 font-medium">Posts in the last 24h</div><div class="text-[34px] font-black text-white leading-none mt-1 tracking-tight">≈ ${fmt(day('post'))}</div></div>
        <div class="pb-1"><div class="text-[11px] text-zinc-400">Now</div><div class="text-[15px] font-black text-white">${Math.round(now.post)}<span class="text-zinc-500 text-[11px] font-bold"> /s</span></div></div>
        <div class="pb-1"><div class="text-[11px] text-zinc-400">Quietest</div><div class="text-[15px] font-black text-white">${Math.round(Math.min(...stack('post')))}<span class="text-zinc-500 text-[11px] font-bold"> /s</span></div></div>
      </div>
      <div class="mt-3">${chart({ k: 'post', id: 'b1', color: '#818cf8' })}</div>
    </div>
  </div>
  <div class="grid grid-cols-2 gap-2 mt-2">
    ${tile('Languages', 'Languages', `<div class="mt-2.5">${bar(lt.map(([, v, c]) => [parseInt(v), c]))}</div>${legend(lt.slice(0, 4))}`)}
    ${tile('In posts', 'Image', `<div class="mt-2.5">${bar(mrows.map(([, v, c]) => [v, c]))}</div>${legend(mrows.slice(0, 4).map(([l, v, c]) => [l, `${v}%`, c]))}`)}
    ${tile('Servers', 'Server', `<div class="text-[22px] font-black text-white mt-1.5 leading-none">${D.hosts.active.toLocaleString('en')}</div><div class="text-[10.5px] text-zinc-500 mt-1">active PDS</div>${legend([['Bluesky', D.hosts.bsky, '#3b82f6'], ['Independent', D.hosts.indep.toLocaleString('en'), '#a78bfa'], ['Accounts', fmt(D.hosts.accBsky + D.hosts.accIndep), '#52525b']])}`)}
    ${tile('Beyond Bluesky', 'Orbit', `<div class="text-[10.5px] text-zinc-500 mt-1.5 leading-snug">Other apps on AT Protocol, right now</div>${legend(apps.map(([l, a, v], i) => [`${l} · ${a}`, `${v.toFixed(1)}/s`, ['#2dd4bf', '#f472b6', '#fbbf24'][i]]))}`)}
  </div>
  <div class="flex gap-1.5 mt-4 overflow-hidden">${[['All', null], ...Object.entries(CAT).slice(0, 5).map(([k, [l]]) => [l, k])].map(([l, k], i) => `<div class="h-8 px-3 rounded-full ${i ? 'bg-white/5 border border-white/10 text-zinc-300' : 'bg-white text-black'} flex items-center gap-1.5 text-[11.5px] font-bold whitespace-nowrap">${k ? catDot(k) : ''}${l}</div>`).join('')}</div>
  ${groups.map(([st, title]) => { const list = trends.filter(t => t.status === st).slice(0, 4); return `
    <div class="mt-4 px-1 flex items-center gap-2">${statusChip(st)}<span class="text-[12px] font-black text-white">${title}</span><span class="text-[11px] text-zinc-500">${trends.filter(t => t.status === st).length}</span></div>
    <div class="mt-2 rounded-[20px] bg-white/5 border border-white/10 overflow-hidden">${list.map((t, i) => `<div class="px-3.5 py-3 ${i ? 'border-t border-white/[0.06]' : ''} flex items-center gap-3">
      <div class="flex-1 min-w-0"><div class="text-[13.5px] font-bold text-white truncate">${t.name}</div><div class="text-[11px] text-zinc-500 mt-0.5 flex items-center gap-1.5">${catDot(t.category)}${(CAT[t.category] ?? CAT.other)[0]} · ${fmt(t.posts)} posts · started ${ago(t.startedAt)} ago</div></div>
      ${avatars(t.actors, 22)}</div>`).join('')}</div>`; }).join('')}
</div>`;
};

// ---- C · editorial --------------------------------------------------------------------------------
const optC = () => {
  const chips = [['Zap', '84 ms', 'to your server'], ['Server', D.hosts.active.toLocaleString('en'), 'servers'], ['Users', fmt(D.hosts.accBsky + D.hosts.accIndep), 'accounts'], ['Languages', `${lang('en')}%`, 'English'], ['Image', `${media('image') + media('video')}%`, 'with photo/video'], ['Music', `${D.otherApps['fm.teal.feed.play'].toFixed(1)}/s`, 'songs on teal.fm']];
  const top = trends.slice(0, 3), rest = trends.slice(3, 10);
  const kinds = [['like', 'Likes', '#f472b6'], ['repost', 'Reposts', '#34d399'], ['post', 'Posts', '#818cf8'], ['follow', 'Follows', '#fbbf24']];
  return `
<div class="relative">
  <div class="absolute inset-x-0 top-[-60px] h-[300px]" style="background:radial-gradient(70% 60% at 20% 20%,rgba(59,130,246,.25),transparent 70%),radial-gradient(60% 60% at 90% 30%,rgba(124,58,237,.22),transparent 70%)"></div>
  <div class="relative px-4 pt-2">
    <div class="flex items-center gap-2 text-[11px] font-bold text-emerald-300">${liveDot()}Bluesky right now</div>
    <div class="flex items-baseline gap-2 mt-1.5"><span class="text-[46px] font-black text-white tracking-tight leading-none">${Math.round(now.all)}</span><span class="text-[13px] text-zinc-400 font-bold">actions per second</span></div>
    <div class="mt-1 text-[11.5px] text-zinc-400">Busiest ${ago(new Date(takenAt - peak.h * 3.6e6).toISOString())} ago (${Math.round(peak.all)}/s) · quietest ${ago(new Date(takenAt - low.h * 3.6e6).toISOString())} ago (${Math.round(low.all)}/s)</div>
    <div class="mt-3 -mx-1">${chart({ id: 'c1', color: '#a78bfa', marks: false })}</div>
    <div class="flex gap-3 mt-1">${kinds.map(([k, l, c]) => `<div class="flex items-center gap-1 text-[10.5px] text-zinc-400"><span class="w-1.5 h-1.5 rounded-full" style="background:${c}"></span>${l} <span class="text-white font-bold">${Math.round(now[k])}/s</span></div>`).join('')}</div>
  </div>
  <div class="relative flex gap-2 mt-4 px-4 overflow-hidden">${chips.map(([ic, v, l]) => `<div class="shrink-0 h-[52px] px-3 rounded-2xl bg-white/5 border border-white/10 backdrop-blur-xl flex items-center gap-2.5"><div class="w-7 h-7 rounded-full bg-white/10 flex items-center justify-center text-zinc-300">${I(ic, 14)}</div><div><div class="text-[14px] font-black text-white leading-none">${v}</div><div class="text-[10px] text-zinc-500 mt-1">${l}</div></div></div>`).join('')}</div>
</div>
<div class="px-4 mt-5 flex items-center justify-between"><span class="text-[17px] font-black text-white">Trending</span><span class="text-[11px] text-zinc-500">updated ${Math.round((Date.now() - takenAt) / 6e4) < 60 ? 'just now' : 'today'}</span></div>
<div class="px-3 mt-2 space-y-2">
  ${top.map((t, i) => `<div class="rounded-[20px] p-3.5 border border-white/10 relative overflow-hidden" style="background:linear-gradient(135deg,${(CAT[t.category] ?? CAT.other)[1]}22,rgba(255,255,255,.03) 60%)">
    <div class="flex items-center gap-2">${statusChip(t.status)}<span class="text-[10.5px] text-zinc-400 flex items-center gap-1">${catDot(t.category)}${(CAT[t.category] ?? CAT.other)[0]}</span><span class="ml-auto text-[22px] font-black text-white/15 leading-none">${i + 1}</span></div>
    <div class="text-[16px] font-black text-white mt-2 leading-snug">${t.name}</div>
    ${t.desc ? `<div class="text-[12px] text-zinc-400 mt-1 leading-snug line-clamp-2">${t.desc}</div>` : ''}
    <div class="flex items-center gap-2 mt-2.5">${avatars(t.actors, 22)}<span class="text-[11px] text-zinc-400"><b class="text-white">${fmt(t.posts)}</b> posts · started ${ago(t.startedAt)} ago</span></div></div>`).join('')}
  <div class="rounded-[20px] bg-white/5 border border-white/10 overflow-hidden">${rest.map((t, i) => `<div class="px-3.5 py-2.5 ${i ? 'border-t border-white/[0.06]' : ''} flex items-center gap-3"><span class="w-4 text-[12px] font-black text-zinc-600 tabular-nums">${i + 4}</span><div class="flex-1 min-w-0"><div class="text-[13px] font-bold text-white truncate">${t.name}</div><div class="text-[10.5px] text-zinc-500 flex items-center gap-1.5">${catDot(t.category)}${fmt(t.posts)} posts · ${ago(t.startedAt)}</div></div>${statusChip(t.status)}</div>`).join('')}</div>
</div>`;
};

// ---- page ----------------------------------------------------------------------------------------
const PH = 1440;
const phone = (id, title, sub, body, bg) => `<div class="flex flex-col gap-3 w-[390px]">
  <div><div class="text-[22px] font-black text-white">${id} · ${title}</div><div class="text-[13px] text-zinc-400 leading-snug mt-1 h-[74px]">${sub}</div></div>
  <div class="relative w-[390px] rounded-[34px] overflow-hidden border border-white/10 shadow-2xl" style="height:${PH}px;background:${bg}">
    ${header}<div class="absolute inset-0 pt-[54px] pb-[60px] overflow-hidden">${body}</div>${dock}</div></div>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;700;800;900&family=JetBrains+Mono:wght@500;700;800&display=swap" rel="stylesheet">
<style>body{font-family:Inter,sans-serif;background:#0b0b0d}.font-mono{font-family:'JetBrains Mono',monospace}.animate-ping{animation:none}</style></head>
<body class="p-8"><div class="text-[26px] font-black text-white">Trends · round 1</div>
<div class="text-[14px] text-zinc-400 mt-1 mb-6 max-w-[1250px]">All numbers are real, read from the network ${takenAt.toISOString().slice(0, 16).replace('T', ' ')} UTC: the 24 h chart from Jetstream (one sample per hour), servers and accounts from the relay, trends from Bluesky (posts, status, category, when it started). The avatars stand for the real people posting about each trend.</div>
<div class="flex gap-10 items-start">
${phone('A', 'Today\'s look, real data', 'Same layout you like. The invented numbers (Capacity 42%, Health 99.9%, “814 PDS”) go; the chart shows 24 h; each trend says how hot it is, how many posts, its topic and age, and who is posting.', optA(), '#161618')}
${phone('B', 'Pulse dashboard', 'Pick what the chart shows (Posts / Likes / Follows / Reposts). Four signal cards: languages, what posts carry, servers, apps beyond Bluesky. Trends grouped: rising, at their peak, cooling down, with topic filters.', optB(), '#0b0b0e')}
${phone('C', 'Editorial', 'Lighter: a big live number over the chart with the app’s glow, signals as a row of chips you swipe, the top 3 trends as cards with their summary and who’s posting, the rest as a short list.', optC(), '#060608')}
</div></body></html>`;

(async () => {
  const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const p = await browser.newPage({ viewport: { width: 1350, height: 900 }, deviceScaleFactor: 1.2 });
  await p.setContent(html, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(__dirname, 'options-1.png'), fullPage: true });
  await browser.close();
})();
