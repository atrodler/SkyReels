// Messages redesign mockups (owner-approved "final", 2026-12-05). Run: node docs/history/design/messages/mockup-final.cjs → final.png
module.paths.unshift('/home/user/SkyReels/node_modules');
const fs = require('fs');
const path = require('path');
const R = require('react');
const S = require('react-dom/server');
const { icons } = require('lucide-react');
const { chromium } = require('playwright');
const OUT = __dirname;

const I = (name, size = 20, cls = '', extra = {}) =>
  S.renderToStaticMarkup(R.createElement(icons[name], { size, className: cls, strokeWidth: 2, ...extra }));

// --- data ---
const people = [
  { n: 'Lucía Fernández', h: 'lucia.bsky.social', i: 'LF', g: ['#f472b6', '#8b5cf6'] },
  { n: 'Mateo', h: 'mateo.dev', i: 'M', g: ['#38bdf8', '#2563eb'] },
  { n: 'Cine Club', h: 'cine.club', i: 'CC', g: ['#f59e0b', '#ef4444'] },
  { n: 'Sofi R.', h: 'sofi.bsky.social', i: 'S', g: ['#34d399', '#0ea5e9'] },
  { n: 'Tomás Ibarra', h: 'tomas.bsky.social', i: 'TI', g: ['#a78bfa', '#6366f1'] },
  { n: 'Ana · ilustración', h: 'ana.art', i: 'A', g: ['#fb7185', '#f97316'] },
  { n: 'Diego', h: 'diego.bsky.social', i: 'D', g: ['#94a3b8', '#475569'] },
];
const convos = [
  { p: 0, t: '¿Viste el video que te mandé? 😂', at: '3 min', unread: 2 },
  { p: 1, t: 'Dale, mañana te paso los archivos', at: '25 min', unread: 1, me: false },
  { p: 2, t: 'Compartió un post', at: '1 h', post: ['#f59e0b', '#7c2d12'], me: false },
  { p: 3, t: 'jajaja no puede ser', at: '5 h', me: true },
  { p: 4, t: 'Te escribo cuando llegue', at: 'ayer' },
  { p: 5, t: 'Me encantó tu último post', at: 'lun', post: ['#fb7185', '#4c1d95'], me: true },
  { p: 6, t: 'ok 👍', at: '28 nov' },
];

const avatar = (p, size, extra = '') =>
  `<div class="rounded-full shrink-0 flex items-center justify-center font-black text-white/90 ${extra}" style="width:${size}px;height:${size}px;background:linear-gradient(135deg,${p.g[0]},${p.g[1]});font-size:${Math.round(size * 0.36)}px">${p.i}</div>`;

// --- shared chrome (same as the app: top grid + dock) ---
const topBtn = (icon, extra = '') =>
  `<div class="w-[40px] h-[40px] rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 flex items-center justify-center text-white shrink-0 ${extra}">${I(icon, 20)}</div>`;
const bell = `<div class="absolute top-[7px] right-[12px] z-50">${topBtn('Bell')}<div class="absolute top-[9px] right-[10px] w-[7px] h-[7px] rounded-full bg-red-500"></div></div>`;
const menu = `<div class="absolute top-[7px] left-[12px] z-50">${topBtn('Menu')}</div>`;
const dock = `
<div class="absolute bottom-0 left-0 right-0 h-[56px] z-40 flex items-center justify-around px-4 bg-black/80 backdrop-blur-xl">
  <span class="text-gray-400">${I('House', 22)}</span>
  <span class="text-gray-400">${I('Compass', 22)}</span>
  <span class="w-[48px] h-[34px] rounded-[10px] bg-white text-black flex items-center justify-center shadow-[0_0_18px_rgba(255,255,255,0.35)]">${I('Plus', 22, '', { strokeWidth: 3 })}</span>
  <span class="w-[52px] h-[52px] rounded-[16px] bg-white/10 text-white flex items-center justify-center">${I('MessageCircle', 26)}</span>
  <span class="text-gray-400">${I('User', 22)}</span>
</div>`;
const phone = (inner, bg = 'bg-black') =>
  `<div class="relative w-[390px] h-[844px] ${bg} overflow-hidden rounded-[28px] border border-white/10 shrink-0">${inner}${dock}</div>`;

// L1-style segment (as in Settings / post menu)
const segment = (items, active) => `
<div class="flex gap-[3px] p-[3px] rounded-[12px] bg-black/70 border border-white/[0.06]">
  ${items.map(([icon, label, count], i) => i === active
    ? `<div class="flex-[1.6] h-[34px] rounded-[9px] bg-white/[0.12] border border-white/10 flex items-center justify-center gap-1.5 text-white text-[12px] font-bold">${I(icon, 15)}${label}${count ? `<span class="ml-0.5 px-1.5 rounded-full bg-blue-500 text-[10px] leading-[16px] shadow-[0_0_10px_rgba(59,130,246,0.6)]">${count}</span>` : ''}</div>`
    : `<div class="flex-1 h-[34px] rounded-[9px] flex items-center justify-center gap-1 text-gray-400 text-[12px] font-semibold">${I(icon, 15)}${count ? `<span class="px-1.5 rounded-full bg-white/10 text-[10px] leading-[16px] text-gray-300">${count}</span>` : ''}</div>`).join('')}
</div>`;

const search = (ph = 'Search messages') => `
<div class="h-[40px] rounded-[12px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-3.5 text-gray-500 text-[14px]">${I('Search', 16)}${ph}</div>`;

const sectionLabel = (t) => `<div class="px-1 pt-4 pb-2 text-[11px] font-black uppercase tracking-[0.14em] text-gray-500">${t}</div>`;

const composer = (glass = true) => `
<div class="absolute left-0 right-0 bottom-[56px] px-3 pb-2 pt-2 z-30">
  <div class="flex items-center gap-1 h-[48px] rounded-[24px] ${glass ? 'bg-white/[0.07] backdrop-blur-2xl border border-white/10' : 'bg-[#1a1a1a] border border-white/10'} pl-1.5 pr-1.5">
    <span class="w-9 h-9 rounded-full bg-white/[0.06] text-gray-300 flex items-center justify-center">${I('Plus', 18)}</span>
    <span class="w-9 h-9 rounded-full text-gray-400 flex items-center justify-center">${I('Smile', 19)}</span>
    <span class="flex-1 text-[14px] text-gray-500 pl-1">Message…</span>
    <span class="w-9 h-9 rounded-full bg-blue-500 text-white flex items-center justify-center shadow-[0_0_16px_rgba(59,130,246,0.55)]">${I('ArrowUp', 18, '', { strokeWidth: 3 })}</span>
  </div>
</div>`;

const chatHeader = (p, glass = true) => `
<div class="absolute top-0 left-0 right-0 h-[56px] z-40 ${glass ? 'bg-gradient-to-b from-black/70 to-transparent' : 'bg-black border-b border-white/5'}"></div>
<div class="absolute top-[7px] left-[60px] right-[60px] z-50 flex items-center gap-2">
  ${topBtn('ChevronLeft')}
  <div class="h-[40px] flex items-center gap-2 pl-1 pr-3 rounded-full bg-black/40 backdrop-blur-2xl border border-white/10 min-w-0">
    ${avatar(p, 32)}
    <div class="min-w-0 leading-tight">
      <div class="text-[13px] font-bold text-white truncate">${p.n}</div>
      <div class="text-[10px] text-gray-400 truncate">@${p.h}</div>
    </div>
  </div>
</div>`;

// --- bubbles ---
const bubbleGroup = (who, lines, { time, style = 'glass', reaction, peer } = {}) => {
  const mine = who === 'me';
  const n = lines.length;
  const radius = (i) => {
    const big = '20px', small = '6px';
    const first = i === 0, last = i === n - 1;
    if (mine) return `border-radius:${big} ${first ? big : small} ${last ? small : small} ${big};` + (last ? `border-bottom-right-radius:${big};` : '');
    return `border-radius:${first ? big : small} ${big} ${big} ${last ? big : small};`;
  };
  const mineCls = style === 'solid'
    ? 'bg-blue-600 text-white'
    : 'text-white shadow-[0_6px_24px_-6px_rgba(59,130,246,0.6)]';
  const mineStyle = style === 'solid' ? '' : 'background:linear-gradient(135deg,#3b82f6,#2563eb);';
  const theirCls = style === 'solid'
    ? 'bg-[#1f1f1f] text-gray-100 border border-white/5'
    : 'bg-white/[0.08] backdrop-blur-xl text-gray-100 border border-white/10';
  return `
  <div class="flex ${mine ? 'justify-end' : 'justify-start'} items-end gap-2">
    ${!mine && peer ? `<div class="w-[26px] shrink-0">${avatar(peer, 26)}</div>` : ''}
    <div class="flex flex-col ${mine ? 'items-end' : 'items-start'} gap-[3px] max-w-[76%]">
      ${lines.map((l, i) => `<div class="relative px-3.5 py-[9px] text-[14.5px] leading-snug ${mine ? mineCls : theirCls}" style="${radius(i)}${mine ? mineStyle : ''}">${l}${reaction && i === n - 1 ? `<span class="absolute -bottom-3 ${mine ? 'left-2' : 'right-2'} px-1.5 h-[22px] rounded-full bg-[#111]/90 backdrop-blur border border-white/15 text-[12px] flex items-center gap-0.5 text-white">${reaction}</span>` : ''}</div>`).join('')}
      ${time ? `<div class="text-[10px] text-gray-500 px-1 ${reaction ? 'mt-3' : ''}">${time}</div>` : ''}
    </div>
  </div>`;
};

const dayPill = (t) => `<div class="flex justify-center"><span class="px-3 h-[24px] rounded-full bg-white/5 border border-white/10 text-[11px] font-semibold text-gray-400 flex items-center">${t}</span></div>`;

const sharedPost = (g, author, caption, mine, w = 150, h = 230) => `
<div class="flex ${mine ? 'justify-end' : 'justify-start'}">
  <div class="rounded-[18px]" style="width:${w}px;height:${h}px;flex-shrink:0"><div class="w-full h-full rounded-[18px] overflow-hidden relative border border-white/10 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.8)]" style="background:linear-gradient(160deg,${g[0]},${g[1]})">
    <div class="absolute inset-0" style="background:radial-gradient(circle at 70% 30%,rgba(255,255,255,0.35),transparent 45%)"></div>
    <div class="absolute top-2 left-2 px-2 h-[22px] rounded-full bg-black/40 backdrop-blur text-[10px] font-bold text-white flex items-center gap-1">${I('Play', 11, '', { fill: 'white' })} 0:24</div>
    <div class="absolute inset-0 flex items-center justify-center"><span class="w-12 h-12 rounded-full bg-black/35 backdrop-blur-md border border-white/20 flex items-center justify-center text-white">${I('Play', 22, 'ml-0.5', { fill: 'white' })}</span></div>
    <div class="absolute bottom-0 left-0 right-0 p-2.5 bg-gradient-to-t from-black/85 to-transparent">
      <div class="flex items-center gap-1.5 mb-1">${avatar(author, 18)}<span class="text-[11px] font-bold text-white truncate">${author.n}</span></div>
      <div class="text-[11px] text-white/80 leading-tight line-clamp-2">${caption}</div>
    </div>
  </div></div>
</div>`;

// =====================================================================
// M1 — "Vidrio": the post menu / Settings glass, grouped like Settings
// =====================================================================
const m1Row = (c, last) => {
  const p = people[c.p];
  const u = c.unread > 0;
  return `
  <div class="flex items-center gap-3 px-3.5 py-3 ${last ? '' : 'border-b border-white/[0.06]'}">
    <div class="relative">${avatar(p, 48)}${u ? `<span class="absolute -right-0.5 -bottom-0.5 w-[14px] h-[14px] rounded-full bg-blue-500 border-[2.5px] border-[#0c0c0c] shadow-[0_0_10px_rgba(59,130,246,0.9)]"></span>` : ''}</div>
    <div class="flex-1 min-w-0">
      <div class="flex items-baseline justify-between gap-2">
        <span class="text-[15px] font-bold truncate ${u ? 'text-white' : 'text-gray-200'}">${p.n}</span>
        <span class="text-[11px] shrink-0 ${u ? 'text-blue-400 font-bold' : 'text-gray-500'}">${c.at}</span>
      </div>
      <div class="flex items-center justify-between gap-2 mt-0.5">
        <span class="text-[13px] truncate ${u ? 'text-white font-medium' : 'text-gray-500'}">${c.me ? '<span class="text-gray-500">Tú: </span>' : ''}${c.post ? `<span class="inline-flex align-[-2px] mr-1 text-gray-400">${I('Clapperboard', 13)}</span>` : ''}${c.t}</span>
        ${u ? `<span class="shrink-0 min-w-[20px] h-[20px] px-1.5 rounded-full bg-blue-500 text-[11px] font-black text-white flex items-center justify-center shadow-[0_0_12px_rgba(59,130,246,0.6)]">${c.unread}</span>` : ''}
      </div>
    </div>
  </div>`;
};
const m1List = phone(`
  <div class="absolute inset-0" style="background:radial-gradient(120% 50% at 50% -10%,rgba(59,130,246,0.16),transparent 60%)"></div>
  ${menu}${bell}
  <div class="absolute top-[7px] left-[72px] h-[40px] flex items-center text-[22px] font-black tracking-tighter text-white">Messages</div>
  <div class="absolute top-[7px] right-[60px] z-50">${topBtn('SquarePen')}</div>
  <div class="absolute top-[60px] left-0 right-0 bottom-[56px] px-3 overflow-hidden">
    ${segment([['Inbox', 'Todos', ''], ['MailOpen', '', '2'], ['UserPlus', '', '1']], 0)}
    <div class="mt-2.5">${search()}</div>
    ${sectionLabel('Hoy')}
    <div class="rounded-[20px] bg-white/5 border border-white/10 backdrop-blur-xl overflow-hidden">
      ${convos.slice(0, 4).map((c, i, a) => m1Row(c, i === a.length - 1)).join('')}
    </div>
    ${sectionLabel('Esta semana')}
    <div class="rounded-[20px] bg-white/5 border border-white/10 backdrop-blur-xl overflow-hidden">
      ${convos.slice(4).map((c, i, a) => m1Row(c, i === a.length - 1)).join('')}
    </div>
  </div>`);

const lucia = people[0];
const m1Chat = phone(`
  <div class="absolute inset-0" style="background:radial-gradient(90% 40% at 50% 0%,${lucia.g[1]}55,transparent 70%),radial-gradient(70% 30% at 100% 70%,rgba(59,130,246,0.12),transparent 70%),#050505"></div>
  ${menu}${bell}${chatHeader(lucia)}
  <div class="absolute top-[64px] left-0 right-0 bottom-[112px] px-3 flex flex-col justify-end gap-3 overflow-hidden">
    ${dayPill('Hoy')}
    ${bubbleGroup('them', ['Holaa! cómo va?'], { time: '14:02' })}
    ${bubbleGroup('me', ['Bien! recién llego de viaje', 'vos?'], { time: '14:04' })}
    ${bubbleGroup('them', ['¿Viste el video que te mandé? 😂'], {})}
    ${sharedPost(['#f472b6', '#1e1b4b'], people[2], 'El plano secuencia más largo del año 🎬', false)}
    ${bubbleGroup('me', ['jajaja sí, lo vi tres veces'], { time: '14:37', reaction: '😂 1' })}
    ${bubbleGroup('them', ['Es buenísimo'], { time: '14:38' })}
  </div>
  ${composer(true)}`, 'bg-[#050505]');

// =====================================================================
// M2 — "Historias": stories-style strip + shared posts as mini reels
// =====================================================================
const ring = (p, size, unread) => `
  <div class="rounded-full p-[2.5px] shrink-0" style="background:${unread ? 'conic-gradient(from 200deg,#60a5fa,#a78bfa,#f472b6,#60a5fa)' : 'rgba(255,255,255,0.12)'};${unread ? 'box-shadow:0 0 18px rgba(96,165,250,0.45)' : ''}">
    <div class="rounded-full p-[2.5px] bg-black">${avatar(p, size)}</div>
  </div>`;
const m2Row = (c) => {
  const p = people[c.p];
  const u = c.unread > 0;
  return `
  <div class="flex items-center gap-3 py-2.5">
    ${ring(p, 46, u)}
    <div class="flex-1 min-w-0">
      <div class="text-[15px] font-bold truncate ${u ? 'text-white' : 'text-gray-200'}">${p.n}</div>
      <div class="text-[13px] truncate mt-0.5 ${u ? 'text-white font-medium' : 'text-gray-500'}">${c.me ? 'Tú: ' : ''}${c.t} <span class="${u ? 'text-blue-400 font-bold' : 'text-gray-600'}">· ${c.at}</span></div>
    </div>
    ${c.post ? `<div class="w-[40px] h-[56px] rounded-[8px] shrink-0 relative border border-white/10 overflow-hidden" style="background:linear-gradient(160deg,${c.post[0]},${c.post[1]})"><span class="absolute inset-0 flex items-center justify-center text-white/90">${I('Play', 14, '', { fill: 'white' })}</span></div>`
      : u ? `<span class="w-[10px] h-[10px] rounded-full bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.9)] shrink-0 mr-1"></span>` : ''}
  </div>`;
};
const m2List = phone(`
  ${menu}${bell}
  <div class="absolute top-[7px] left-[72px] h-[40px] flex items-center text-[22px] font-black tracking-tighter text-white">Messages</div>
  <div class="absolute top-[7px] right-[60px] z-50">${topBtn('SquarePen')}</div>
  <div class="absolute top-[60px] left-0 right-0 bottom-[56px] overflow-hidden">
    <div class="px-3">${search('Search people and messages')}</div>
    <div class="flex gap-3.5 px-3 pt-4 pb-3 overflow-hidden">
      ${[0, 1, 3, 4, 5].map((k, i) => `<div class="flex flex-col items-center gap-1.5 w-[64px]">${ring(people[k], 54, i < 2)}<span class="text-[11px] ${i < 2 ? 'text-white font-semibold' : 'text-gray-400'} truncate w-full text-center">${people[k].n.split(' ')[0]}</span></div>`).join('')}
    </div>
    <div class="mx-3 mb-1 flex items-center gap-2.5 h-[48px] px-3 rounded-[14px] bg-white/5 border border-white/10">
      <div class="flex -space-x-2">${avatar(people[6], 26, 'border-2 border-black')}${avatar(people[2], 26, 'border-2 border-black')}</div>
      <span class="flex-1 text-[13px] font-semibold text-white">Solicitudes de mensaje</span>
      <span class="px-2 h-[20px] rounded-full bg-white/10 text-[11px] font-bold text-gray-200 flex items-center">2</span>
      <span class="text-gray-500">${I('ChevronRight', 16)}</span>
    </div>
    <div class="px-3">
      ${convos.map(m2Row).join('')}
    </div>
  </div>`);

const m2Chat = phone(`
  ${menu}${bell}${chatHeader(lucia, false)}
  <div class="absolute top-[52px] left-0 right-0 bottom-[112px] px-3 flex flex-col gap-3 overflow-hidden">
    <div class="flex flex-col items-center pt-5 pb-2">
      ${ring(lucia, 72, false)}
      <div class="mt-2 text-[17px] font-black text-white">${lucia.n}</div>
      <div class="text-[12px] text-blue-400">@${lucia.h}</div>
      <div class="mt-1 text-[12px] text-gray-500">Se siguen mutuamente · 1,2 mil seguidores</div>
      <div class="mt-2.5 px-4 h-[30px] rounded-full bg-white/10 border border-white/10 text-[12px] font-bold text-white flex items-center">Ver perfil</div>
    </div>
    ${dayPill('Hoy · 14:02')}
    ${bubbleGroup('me', ['Bien! recién llego de viaje', 'vos?'], { style: 'solid' })}
    ${bubbleGroup('them', ['¿Viste el video que te mandé? 😂'], { style: 'solid', peer: lucia })}
    <div class="pl-[34px] -mt-1">${sharedPost(['#f472b6', '#1e1b4b'], people[2], 'El plano secuencia más largo del año 🎬', false, 130, 200)}</div>
    ${bubbleGroup('me', ['jajaja sí, lo vi tres veces'], { style: 'solid', reaction: '😂' })}
  </div>
  ${composer(false)}`);

// =====================================================================
// M3 — "Tarjetas": every conversation its own glass card + reaction menu
// =====================================================================
const m3Card = (c) => {
  const p = people[c.p];
  const u = c.unread > 0;
  return `
  <div class="flex items-start gap-3 p-3 rounded-[18px] ${u ? 'bg-blue-500/[0.08] border border-blue-400/25 shadow-[0_0_24px_-8px_rgba(59,130,246,0.6)]' : 'bg-white/[0.04] border border-white/[0.07]'}">
    ${avatar(p, 44)}
    <div class="flex-1 min-w-0">
      <div class="flex items-baseline gap-1.5">
        <span class="text-[14.5px] font-bold truncate ${u ? 'text-white' : 'text-gray-200'}">${p.n}</span>
        <span class="text-[11px] text-gray-500 truncate">@${p.h.split('.')[0]}</span>
        <span class="ml-auto text-[11px] shrink-0 ${u ? 'text-blue-400 font-bold' : 'text-gray-500'}">${c.at}</span>
      </div>
      <div class="text-[13px] leading-snug mt-0.5 line-clamp-2 ${u ? 'text-gray-100' : 'text-gray-500'}">${c.me ? 'Tú: ' : ''}${c.t}</div>
    </div>
  </div>`;
};
const chip = (t, on, n) => `<span class="h-[32px] px-3.5 rounded-full text-[12.5px] font-bold flex items-center gap-1.5 shrink-0 ${on ? 'bg-white text-black' : 'bg-white/5 border border-white/10 text-gray-300'}">${t}${n ? `<span class="${on ? 'bg-black/10' : 'bg-blue-500 text-white'} px-1.5 rounded-full text-[10px] leading-[16px]">${n}</span>` : ''}</span>`;
const m3List = phone(`
  <div class="absolute inset-0" style="background:radial-gradient(100% 35% at 0% 0%,rgba(139,92,246,0.14),transparent 70%),radial-gradient(100% 35% at 100% 15%,rgba(59,130,246,0.12),transparent 70%)"></div>
  ${menu}${bell}
  <div class="absolute top-[7px] right-[60px] z-50">${topBtn('Search')}</div>
  <div class="absolute top-[60px] left-0 right-0 bottom-[56px] px-3 overflow-hidden">
    <div class="flex items-end justify-between px-1 pt-1">
      <div>
        <div class="text-[30px] font-black tracking-tighter text-white leading-none">Messages</div>
        <div class="text-[12px] text-gray-500 mt-1.5">2 sin leer · 1 solicitud</div>
      </div>
      <div class="h-[40px] px-4 rounded-full text-[13px] font-bold text-white flex items-center gap-1.5 shadow-[0_0_20px_rgba(59,130,246,0.5)]" style="background:linear-gradient(135deg,#3b82f6,#2563eb)">${I('SquarePen', 16)} Nuevo</div>
    </div>
    <div class="flex gap-2 mt-4 mb-3 overflow-hidden">${chip('Todos', true)}${chip('Sin leer', false, 2)}${chip('Solicitudes', false, 1)}${chip('Silenciados', false)}</div>
    <div class="flex flex-col gap-2">${convos.slice(0, 6).map(m3Card).join('')}</div>
  </div>`);

const m3Chat = phone(`
  <div class="absolute inset-0" style="background:radial-gradient(90% 40% at 50% 0%,${lucia.g[0]}40,transparent 70%),#050505"></div>
  ${menu}${bell}${chatHeader(lucia)}
  <div class="absolute top-[64px] left-0 right-0 bottom-[112px] px-3 flex flex-col justify-end gap-3 overflow-hidden">
    ${dayPill('Hoy')}
    ${bubbleGroup('them', ['Holaa! cómo va?'], { peer: lucia, time: '14:02' })}
    ${bubbleGroup('me', ['Bien! recién llego de viaje', 'vos?'], { time: '14:04' })}
    ${bubbleGroup('them', ['Todo tranqui', '¿Viste el video que te mandé? 😂'], { peer: lucia })}
  </div>
  <!-- long-press on a message: glass reaction bar + actions, like the post menu -->
  <div class="absolute inset-0 bg-black/55 backdrop-blur-[6px] z-[45]"></div>
  <div class="absolute left-3 right-3 bottom-[124px] z-[46] flex flex-col items-end gap-2.5">
    <div class="flex items-center gap-1 px-2 h-[52px] rounded-full bg-[#0a0a0a]/80 backdrop-blur-3xl border border-white/10 text-[26px]">
      ${['❤️', '😂', '😮', '😢', '👍', '🔥'].map((e, i) => `<span class="w-[42px] h-[42px] rounded-full flex items-center justify-center ${i === 1 ? 'bg-white/15 scale-110' : ''}">${e}</span>`).join('')}
      <span class="w-[36px] h-[36px] rounded-full bg-white/10 text-gray-300 flex items-center justify-center text-[14px]">${I('Plus', 18)}</span>
    </div>
    <div class="w-full">${bubbleGroup('me', ['jajaja sí, lo vi tres veces'], {})}</div>
    <div class="w-[220px] rounded-[18px] bg-[#0a0a0a]/80 backdrop-blur-3xl border border-white/10 overflow-hidden text-[14px]">
      ${[['Reply', 'Responder'], ['Copy', 'Copiar texto'], ['Languages', 'Traducir'], ['Trash2', 'Eliminar para mí', 'text-red-400']].map(([ic, t, c], i, a) => `<div class="flex items-center justify-between px-4 h-[44px] ${i < a.length - 1 ? 'border-b border-white/[0.06]' : ''} ${c || 'text-white'}"><span class="font-semibold">${t}</span>${I(ic, 17)}</div>`).join('')}
    </div>
  </div>
  ${composer(true)}`, 'bg-[#050505]');

// --- now (reference screenshots) ---
const img = (f) => `data:image/png;base64,${fs.readFileSync(path.join(OUT, f)).toString('base64')}`;
const nowPhone = (f) => `<div class="w-[390px] h-[844px] rounded-[28px] overflow-hidden border border-white/10 shrink-0"><img src="${img(f)}" class="w-full h-full"></div>`;

const sheetOld = (title, subtitle, a, b) => `<!doctype html><html><head><meta charset="utf-8">
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet">
<link href="https://fonts.googleapis.com/css2?family=Noto+Color+Emoji&display=swap" rel="stylesheet">
<style>body{font-family:Inter,'Noto Color Emoji',sans-serif;background:#111;margin:0}</style></head>
<body><div id="sheet" class="inline-flex flex-col gap-5 p-8 bg-[#111]">
<div><div class="text-white text-[30px] font-black tracking-tight">${title}</div><div class="text-gray-400 text-[15px] mt-1 max-w-[800px]">${subtitle}</div></div>
<div class="flex gap-6">${a}${b}</div></div></body></html>`;


// =====================================================================
// C — combined: M1 list + M1 chat background + M3 long press, plus new ideas
// =====================================================================
const glassMenu = (rows, w = 240) => `
<div class="rounded-[18px] bg-[#0a0a0a]/80 backdrop-blur-3xl border border-white/10 overflow-hidden text-[14px]" style="width:${w}px">
  ${rows.map(([ic, t, c], i, a) => `<div class="flex items-center justify-between px-4 h-[44px] ${i < a.length - 1 ? 'border-b border-white/[0.06]' : ''} ${c || 'text-white'}"><span class="font-semibold">${t}</span>${I(ic, 17)}</div>`).join('')}
</div>`;
const listHeader = `
  <div class="absolute inset-0" style="background:radial-gradient(120% 50% at 50% -10%,rgba(59,130,246,0.16),transparent 60%)"></div>
  ${menu}${bell}
  <div class="absolute top-[7px] left-[72px] h-[40px] flex items-center text-[22px] font-black tracking-tighter text-white">Messages</div>
  <div class="absolute top-[7px] right-[60px] z-50">${topBtn('SquarePen')}</div>`;

// Swiped row: actions revealed on the right
const swipedRow = (c) => `
  <div class="relative overflow-hidden border-b border-white/[0.06]">
    <div class="absolute inset-y-0 right-0 flex items-center gap-1.5 pr-2.5">
      ${[['MailOpen', 'Leído', 'bg-blue-500/90 shadow-[0_0_14px_rgba(59,130,246,0.6)]'], ['BellOff', 'Silenciar', 'bg-white/15'], ['Trash2', 'Borrar', 'bg-red-500/85']].map(([ic, t, bg]) => `<div class="w-[54px] h-[54px] rounded-[14px] ${bg} text-white flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-bold">${I(ic, 17)}${t}</div>`).join('')}
    </div>
    <div class="relative bg-[#0f0f10]" style="transform:translateX(-186px)">${m1Row(c, true)}</div>
  </div>`;

const c1List = phone(`${listHeader}
  <div class="absolute top-[60px] left-0 right-0 bottom-[56px] px-3 overflow-hidden">
    ${segment([['Inbox', 'Todos', ''], ['MailOpen', '', '2'], ['UserPlus', '', '1']], 0)}
    <div class="mt-2.5">${search()}</div>
    ${sectionLabel('Hoy')}
    <div class="rounded-[20px] bg-white/5 border border-white/10 backdrop-blur-xl overflow-hidden">
      ${m1Row(convos[0])}
      ${swipedRow(convos[1])}
      ${m1Row(convos[2])}
      ${m1Row(convos[3], true)}
    </div>
    ${sectionLabel('Esta semana')}
    <div class="rounded-[20px] bg-white/5 border border-white/10 backdrop-blur-xl overflow-hidden">
      ${convos.slice(4).map((c, i, a) => m1Row(c, i === a.length - 1)).join('')}
    </div>
  </div>`);

// Long press on a conversation: peek of the last messages + glass menu
const c1Peek = phone(`${listHeader}
  <div class="absolute top-[60px] left-0 right-0 bottom-[56px] px-3 overflow-hidden">
    ${segment([['Inbox', 'Todos', ''], ['MailOpen', '', '2'], ['UserPlus', '', '1']], 0)}
    <div class="mt-2.5">${search()}</div>
    ${sectionLabel('Hoy')}
    <div class="rounded-[20px] bg-white/5 border border-white/10 overflow-hidden">${convos.slice(0, 4).map((c, i, a) => m1Row(c, i === a.length - 1)).join('')}</div>
  </div>
  <div class="absolute inset-0 bg-black/55 backdrop-blur-[8px] z-[45]"></div>
  <div class="absolute left-3 right-3 top-[150px] z-[46] flex flex-col gap-2.5">
    <div class="rounded-[22px] overflow-hidden border border-white/10 shadow-[0_20px_50px_-10px_rgba(0,0,0,0.9)]" style="background:radial-gradient(90% 60% at 50% 0%,${lucia.g[1]}55,transparent 75%),#0a0a0a">
      <div class="flex items-center gap-2.5 px-3.5 pt-3 pb-2.5 border-b border-white/[0.06]">${avatar(lucia, 34)}<div class="leading-tight"><div class="text-[14px] font-bold text-white">${lucia.n}</div><div class="text-[11px] text-gray-400">@${lucia.h}</div></div></div>
      <div class="flex flex-col gap-2 p-3.5">
        ${bubbleGroup('me', ['Bien! recién llego de viaje', 'vos?'], {})}
        ${bubbleGroup('them', ['¿Viste el video que te mandé? 😂'], {})}
        ${bubbleGroup('them', ['Es buenísimo'], {})}
      </div>
    </div>
    ${glassMenu([['MailOpen', 'Marcar como leída'], ['BellOff', 'Silenciar conversación'], ['User', 'Ver perfil'], ['LogOut', 'Salir de la conversación', 'text-red-400']], 250)}
  </div>`);

// Chat with: peer accent, double-tap heart, jump to latest
const heart = `<svg width="92" height="92" viewBox="0 0 24 24" fill="#ef4444" style="filter:drop-shadow(0 0 15px rgba(239,68,68,0.8)) drop-shadow(0 0 35px rgba(239,68,68,0.4))"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`;
const accentBubble = (lines, { time, reaction } = {}) => {
  // peer bubbles tinted with the peer's avatar color
  const n = lines.length;
  return `<div class="flex justify-start"><div class="flex flex-col items-start gap-[3px] max-w-[76%]">
    ${lines.map((l, i) => `<div class="relative px-3.5 py-[9px] text-[14.5px] leading-snug text-gray-100 backdrop-blur-xl" style="background:linear-gradient(135deg,${lucia.g[0]}26,${lucia.g[1]}1f);border:1px solid ${lucia.g[0]}40;border-radius:${i === 0 ? 20 : 6}px 20px 20px ${i === n - 1 ? 20 : 6}px">${l}${reaction && i === n - 1 ? `<span class="absolute -bottom-3 right-2 px-1.5 h-[22px] rounded-full bg-[#111]/90 backdrop-blur border border-white/15 text-[12px] flex items-center gap-0.5 text-white">${reaction}</span>` : ''}</div>`).join('')}
    ${time ? `<div class="text-[10px] text-gray-500 px-1 ${reaction ? 'mt-3' : ''}">${time}</div>` : ''}
  </div></div>`;
};
const chatBg = `<div class="absolute inset-0" style="background:radial-gradient(90% 40% at 50% 0%,${lucia.g[1]}55,transparent 70%),radial-gradient(70% 30% at 100% 70%,rgba(59,130,246,0.12),transparent 70%),#050505"></div>`;
const c2Chat = phone(`${chatBg}
  ${menu}${bell}${chatHeader(lucia)}
  <div class="absolute top-[64px] left-0 right-0 bottom-[112px] px-3 flex flex-col justify-end gap-3 overflow-hidden">
    ${dayPill('Hoy')}
    <div class="relative">${accentBubble(['Holaa! cómo va?'], { time: '14:02', reaction: '❤️' })}
      <div class="absolute left-[40px] -top-[96px]">${heart}</div>
    </div>
    ${bubbleGroup('me', ['Bien! recién llego de viaje', 'vos?'], { time: '14:04' })}
    ${accentBubble(['¿Viste el video que te mandé? 😂'])}
    ${sharedPost(['#f472b6', '#1e1b4b'], people[2], 'El plano secuencia más largo del año 🎬', false)}
  </div>
  <div class="absolute right-3 bottom-[120px] z-30 h-[32px] px-3.5 rounded-full bg-[#0a0a0a]/80 backdrop-blur-2xl border border-white/10 text-[12px] font-bold text-white flex items-center gap-1.5 shadow-[0_0_18px_rgba(59,130,246,0.35)]">${I('ArrowDown', 14)} 2 nuevos</div>
  ${composer(true)}`, 'bg-[#050505]');

// Long press on a message (M3) over the M1 background
const c2Press = phone(`${chatBg}
  ${menu}${bell}${chatHeader(lucia)}
  <div class="absolute top-[64px] left-0 right-0 bottom-[112px] px-3 flex flex-col justify-end gap-3 overflow-hidden">
    ${dayPill('Hoy')}
    ${accentBubble(['Holaa! cómo va?'], { time: '14:02' })}
    ${bubbleGroup('me', ['Bien! recién llego de viaje', 'vos?'], { time: '14:04' })}
    ${sharedPost(['#f472b6', '#1e1b4b'], people[2], 'El plano secuencia más largo del año 🎬', false)}
  </div>
  ${composer(true)}
  <div class="absolute inset-0 bg-black/50 backdrop-blur-[8px] z-[45]"></div>
  <div class="absolute left-3 right-3 bottom-[150px] z-[46] flex flex-col items-start gap-2.5">
    <div class="flex items-center gap-1 px-2 h-[52px] rounded-full bg-[#0a0a0a]/80 backdrop-blur-3xl border border-white/10 text-[26px]">
      ${['❤️', '😂', '😮', '😢', '👍', '🔥'].map((e, i) => `<span class="w-[42px] h-[42px] rounded-full flex items-center justify-center ${i === 1 ? 'bg-white/15 scale-110' : ''}">${e}</span>`).join('')}
      <span class="w-[36px] h-[36px] rounded-full bg-white/10 text-gray-300 flex items-center justify-center">${I('Plus', 18)}</span>
    </div>
    <div class="w-full">${accentBubble(['¿Viste el video que te mandé? 😂'], { time: 'Hoy, 14:35' })}</div>
    ${glassMenu([['Copy', 'Copiar texto'], ['Languages', 'Traducir'], ['Trash2', 'Eliminar para mí'], ['Flag', 'Denunciar mensaje', 'text-red-400']], 230)}
  </div>`, 'bg-[#050505]');

// Requests + new message
const reqCard = (p, text, mutual) => `
  <div class="rounded-[20px] bg-white/5 border border-white/10 p-3.5">
    <div class="flex items-center gap-3">${avatar(p, 44)}<div class="flex-1 min-w-0"><div class="text-[15px] font-bold text-white truncate">${p.n}</div><div class="text-[11.5px] text-gray-500 truncate">@${p.h} · ${mutual}</div></div><span class="text-[11px] text-gray-500">2 h</span></div>
    <div class="mt-2.5 px-3 py-2 rounded-[14px] bg-black/40 text-[13.5px] text-gray-200 leading-snug">${text}</div>
    <div class="flex gap-2 mt-2.5">
      <div class="flex-1 h-[36px] rounded-[12px] bg-white text-black text-[13px] font-bold flex items-center justify-center">Aceptar</div>
      <div class="flex-1 h-[36px] rounded-[12px] bg-white/10 text-white text-[13px] font-bold flex items-center justify-center">Eliminar</div>
      <div class="w-[44px] h-[36px] rounded-[12px] bg-red-500/15 text-red-400 flex items-center justify-center">${I('Ban', 16)}</div>
    </div>
  </div>`;
const c3Req = phone(`${listHeader}
  <div class="absolute top-[60px] left-0 right-0 bottom-[56px] px-3 overflow-hidden flex flex-col gap-2.5">
    ${segment([['Inbox', '', ''], ['MailOpen', '', '2'], ['UserPlus', 'Solicitudes', '2']], 2)}
    <div class="px-1 text-[12px] text-gray-500 leading-snug">Personas que no seguís. No saben si leíste su mensaje hasta que lo aceptás.</div>
    ${reqCard(people[6], 'Hola! Vi tu video del recital, ¿lo filmaste vos? Me gustaría compartirlo en mi página.', 'te sigue')}
    ${reqCard(people[2], 'Te invitamos a la proyección del viernes 🎬', '3 amigos en común')}
  </div>`);

const c3New = phone(`${listHeader}
  <div class="absolute inset-0 bg-black/50 backdrop-blur-[6px] z-[45]"></div>
  <div class="absolute left-0 right-0 bottom-0 top-[90px] z-[46] rounded-t-[28px] bg-[#0a0a0a]/75 backdrop-blur-3xl border-t border-white/10 px-3 pt-2">
    <div class="mx-auto w-10 h-1.5 rounded-full bg-white/20 mb-3"></div>
    <div class="flex items-center justify-between px-1 mb-3"><span class="text-[17px] font-black text-white">Nuevo mensaje</span><span class="bg-white text-black text-[10px] font-black uppercase tracking-wider px-3.5 py-1.5 rounded-full">Listo</span></div>
    ${search('Buscar personas')}
    ${sectionLabel('Frecuentes')}
    <div class="grid grid-cols-4 gap-y-3">
      ${[0, 1, 3, 4, 5, 6, 2, 1].slice(0, 8).map((k) => `<div class="flex flex-col items-center gap-1.5">${avatar(people[k], 56)}<span class="text-[11px] text-gray-300 truncate w-[70px] text-center">${people[k].n.split(' ')[0]}</span></div>`).join('')}
    </div>
    ${sectionLabel('Seguidos')}
    <div class="rounded-[20px] bg-white/5 border border-white/10 overflow-hidden">
      ${[4, 5, 3].map((k, i) => `<div class="flex items-center gap-3 px-3.5 py-2.5 ${i < 2 ? 'border-b border-white/[0.06]' : ''}">${avatar(people[k], 38)}<div class="flex-1 min-w-0"><div class="text-[14px] font-bold text-white truncate">${people[k].n}</div><div class="text-[11.5px] text-gray-500">@${people[k].h}</div></div>${k === 5 ? `<span class="text-[11px] text-gray-500 flex items-center gap-1">${I('Lock', 12)} solo seguidos</span>` : `<span class="text-gray-500">${I('ChevronRight', 16)}</span>`}</div>`).join('')}
    </div>
  </div>`);

const sheet = (title, subtitle, a, b) => `<!doctype html><html><head><meta charset="utf-8">
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet">
<link href="https://fonts.googleapis.com/css2?family=Noto+Color+Emoji&display=swap" rel="stylesheet">
<style>body{font-family:Inter,'Noto Color Emoji',sans-serif;background:#111;margin:0}</style></head>
<body><div id="sheet" class="inline-flex flex-col gap-5 p-8 bg-[#111]">
<div><div class="text-white text-[30px] font-black tracking-tight">${title}</div><div class="text-gray-400 text-[15px] mt-1 max-w-[800px]">${subtitle}</div></div>
<div class="flex gap-6">${a}${b}</div></div></body></html>`;


const mateo = people[1];
const confirmPhone = phone(`${listHeader}
  <div class="absolute top-[60px] left-0 right-0 bottom-[56px] px-3 overflow-hidden">
    ${segment([['Inbox', 'Todos', ''], ['MailOpen', '', '2'], ['UserPlus', '', '1']], 0)}
    <div class="mt-2.5">${search()}</div>
    ${sectionLabel('Hoy')}
    <div class="rounded-[20px] bg-white/5 border border-white/10 overflow-hidden">${convos.slice(0, 4).map((c, i, a) => m1Row(c, i === a.length - 1)).join('')}</div>
    ${sectionLabel('Esta semana')}
    <div class="rounded-[20px] bg-white/5 border border-white/10 overflow-hidden">${convos.slice(4).map((c, i, a) => m1Row(c, i === a.length - 1)).join('')}</div>
  </div>
  <div class="absolute inset-0 bg-black/55 backdrop-blur-[6px] z-[45]"></div>
  <div class="absolute left-0 right-0 bottom-0 z-[46] rounded-t-[28px] bg-[#0a0a0a]/80 backdrop-blur-3xl border-t border-white/10 px-4 pt-2 pb-[76px]">
    <div class="mx-auto w-10 h-1.5 rounded-full bg-white/20 mb-5"></div>
    <div class="flex flex-col items-center text-center">
      <div class="relative">${avatar(mateo, 64)}<span class="absolute -right-1 -bottom-1 w-[28px] h-[28px] rounded-full bg-red-500 border-[3px] border-[#0a0a0a] text-white flex items-center justify-center">${I('Trash2', 13)}</span></div>
      <div class="mt-3 text-[18px] font-black text-white">¿Borrar la conversación con ${mateo.n}?</div>
      <div class="mt-1.5 text-[13px] text-gray-400 leading-snug max-w-[300px]">Se borra de tu lista. ${mateo.n} la conserva y, si te vuelve a escribir, aparece de nuevo.</div>
    </div>
    <div class="mt-5 flex flex-col gap-2">
      <div class="h-[48px] rounded-[14px] bg-red-500 text-white text-[15px] font-bold flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(239,68,68,0.35)]">${I('Trash2', 17)} Borrar</div>
      <div class="h-[48px] rounded-[14px] bg-white/[0.08] border border-white/10 text-white text-[15px] font-bold flex items-center justify-center">Cancelar</div>
    </div>
  </div>`);

const row = (label, text, a, b) => `
<div class="flex flex-col gap-3">
  <div><div class="text-white text-[20px] font-black tracking-tight">${label}</div><div class="text-gray-400 text-[14px] mt-0.5 max-w-[800px]">${text}</div></div>
  <div class="flex gap-6">${a}${b}</div>
</div>`;
const finalSheet = `<!doctype html><html><head><meta charset="utf-8">
<script src="https://cdn.tailwindcss.com"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap" rel="stylesheet">
<link href="https://fonts.googleapis.com/css2?family=Noto+Color+Emoji&display=swap" rel="stylesheet">
<style>body{font-family:Inter,'Noto Color Emoji',sans-serif;background:#111;margin:0}</style></head>
<body><div id="sheet" class="inline-flex flex-col gap-10 p-8 bg-[#111]">
<div class="text-white text-[32px] font-black tracking-tight">Mensajes · versión final</div>
${row('1 · La lista', 'Agrupada por día en tarjetas de vidrio. Al deslizar una conversación a la izquierda: Leído, Silenciar y Borrar. Borrar pide confirmación.', c1List, confirmPhone)}
${row('2 · El chat', 'Fondo y mensajes con el color de su foto, los tuyos en azul con brillo, posts como mini reels, doble toque = ❤️, botón "2 nuevos". Mantener apretado: reacciones y menú de vidrio.', c2Chat, c2Press)}
${row('3 · Solicitudes y nuevo mensaje', 'Solicitudes como tarjetas con Aceptar / Eliminar / Bloquear. "Nuevo mensaje" como panel de vidrio con contactos frecuentes.', c3Req, c3New)}
</div></body></html>`;
const sheets = { final: finalSheet };

(async () => {
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--headless', '--no-sandbox'] });
  const page = await b.newPage({ viewport: { width: 900, height: 1000 }, deviceScaleFactor: 2 });
  for (const [k, html] of Object.entries(sheets)) {
    const f = path.join(OUT, `${k}.html`);
    fs.writeFileSync(f, html);
    await page.goto('file://' + f);
    await page.waitForTimeout(2500);
    await page.locator('#sheet').screenshot({ path: path.join(OUT, `${k}.png`) });
    console.log('ok', k);
  }
  await b.close();
})();
