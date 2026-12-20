// Shared pieces for the final mockups of SkyReels 1.0 (owner 2026-12-19: one set with the final approved design,
// redrawn by hand; the design rounds are in docs/history/design/). Each area's `final.cjs` uses this kit:
//   node docs/design/<area>/final.cjs   → docs/design/<area>/*.png
// Every sheet is HTML rendered with Playwright: Tailwind 3 classes (the app's classes keep v3's meaning), the
// app's own fonts (public/fonts), lucide icons. Content is invented for the drawings (people, photos, numbers):
// it never goes into the app.
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');
module.paths.unshift(path.join(ROOT, 'node_modules'));
const R = require('react');
const S = require('react-dom/server');
const L = require('lucide-react');
const { chromium } = require('playwright');
const fs = require('fs');

/** A lucide icon as SVG markup. */
const I = (n, size = 20, sw = 2, cls = '', extra = {}) => {
  if (!L[n]) throw new Error('icon ' + n);
  return S.renderToStaticMarkup(R.createElement(L[n], { size, strokeWidth: sw, className: cls, ...extra }));
};

// ── Invented people and pictures ────────────────────────────────────────────
const P = {
  me: { name: 'Lena Ortiz', handle: 'lena.bsky.social', g: ['#67e8f9', '#0e7490'], ini: 'LO' },
  lucia: { name: 'Lucía Fernández', handle: 'luciaf.bsky.social', g: ['#f0abfc', '#a21caf'], ini: 'LF' },
  mateo: { name: 'Mateo Ruiz', handle: 'mateoruiz.bsky.social', g: ['#93c5fd', '#1d4ed8'], ini: 'MR' },
  cine: { name: 'Cine Club', handle: 'cineclub.bsky.social', g: ['#fdba74', '#c2410c'], ini: 'CC' },
  sofi: { name: 'Sofi R.', handle: 'sofir.bsky.social', g: ['#86efac', '#15803d'], ini: 'S' },
  tomas: { name: 'Tomás Ibarra', handle: 'tomasi.bsky.social', g: ['#c4b5fd', '#6d28d9'], ini: 'TI' },
  ana: { name: 'Ana · ilustración', handle: 'ana.ilustra.art', g: ['#fde047', '#ea580c'], ini: 'A' },
  nora: { name: 'Nora Walks', handle: 'nora.walks.social', g: ['#5eead4', '#0f766e'], ini: 'NW' },
  kai: { name: 'Kai Mendes', handle: 'kai.photo', g: ['#fca5a5', '#b91c1c'], ini: 'KM' },
  diego: { name: 'Diego', handle: 'diego.bsky.social', g: ['#cbd5e1', '#475569'], ini: 'D' },
  galeria: { name: 'Galería Norte', handle: 'galerianorte.art', g: ['#f9a8d4', '#be185d'], ini: 'GN' },
};
/** A round photo: a soft gradient with the person's initials (like the generic avatar). */
const av = (p, s = 36, ring = '') => `<span class="relative inline-flex items-center justify-center rounded-full flex-shrink-0 font-bold text-white ${ring}"
  style="width:${s}px;height:${s}px;font-size:${Math.round(s * 0.36)}px;background:radial-gradient(circle at 30% 25%,${p.g[0]},${p.g[1]})">${p.ini}</span>`;

/** Invented photos, drawn as SVG scenes (a full-screen post is 390×844). */
const SCENES = {
  sunset: (w, h) => `<defs><linearGradient id="s1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e1b4b"/><stop offset=".45" stop-color="#db2777"/><stop offset=".7" stop-color="#fb923c"/><stop offset="1" stop-color="#fde68a"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#s1)"/><circle cx="${w * 0.55}" cy="${h * 0.62}" r="${w * 0.17}" fill="#fff7ed" opacity=".9"/>
    <path d="M0 ${h * 0.7} L${w * 0.2} ${h * 0.58} L${w * 0.38} ${h * 0.68} L${w * 0.6} ${h * 0.55} L${w * 0.82} ${h * 0.66} L${w} ${h * 0.6} V${h} H0Z" fill="#3b0764" opacity=".85"/>
    <path d="M0 ${h * 0.8} L${w * 0.3} ${h * 0.72} L${w * 0.55} ${h * 0.8} L${w * 0.8} ${h * 0.74} L${w} ${h * 0.79} V${h} H0Z" fill="#1e0533"/>`,
  ocean: (w, h) => `<defs><linearGradient id="o1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7dd3fc"/><stop offset=".5" stop-color="#e0f2fe"/><stop offset=".52" stop-color="#0369a1"/><stop offset="1" stop-color="#082f49"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#o1)"/><circle cx="${w * 0.25}" cy="${h * 0.3}" r="${w * 0.09}" fill="#fff" opacity=".85"/>
    ${[0.58, 0.66, 0.75, 0.86].map((y, i) => `<path d="M0 ${h * y} Q${w * 0.25} ${h * y - 10} ${w * 0.5} ${h * y} T${w} ${h * y}" stroke="#bae6fd" stroke-opacity="${0.5 - i * 0.1}" stroke-width="3" fill="none"/>`).join('')}`,
  forest: (w, h) => `<defs><linearGradient id="f1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9f99d"/><stop offset=".5" stop-color="#4d7c0f"/><stop offset="1" stop-color="#052e16"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#f1)"/>
    ${[0.05, 0.22, 0.4, 0.58, 0.76, 0.92].map((x, i) => `<path d="M${w * x} ${h * (0.3 + (i % 2) * 0.08)} L${w * x + 50} ${h * 0.75} H${w * x - 50}Z" fill="#14532d" opacity="${0.7 + (i % 3) * 0.1}"/>`).join('')}
    <rect y="${h * 0.74}" width="${w}" height="${h * 0.26}" fill="#052e16"/>`,
  city: (w, h) => `<defs><linearGradient id="c1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f172a"/><stop offset=".6" stop-color="#4c1d95"/><stop offset="1" stop-color="#f472b6"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#c1)"/>
    ${[0, 0.12, 0.22, 0.36, 0.48, 0.6, 0.74, 0.86].map((x, i) => { const top = h * (0.38 + ((i * 37) % 23) / 100); return `<rect x="${w * x}" y="${top}" width="${w * 0.11}" height="${h - top}" fill="#020617"/>` + [0, 1, 2, 3, 4, 5].map((r) => `<rect x="${w * x + 8}" y="${top + 14 + r * 22}" width="6" height="8" fill="#fde68a" opacity="${(r + i) % 3 ? 0.8 : 0.15}"/>`).join(''); }).join('')}`,
  desert: (w, h) => `<defs><linearGradient id="d1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fef3c7"/><stop offset=".55" stop-color="#fdba74"/><stop offset="1" stop-color="#9a3412"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#d1)"/><path d="M0 ${h * 0.62} Q${w * 0.35} ${h * 0.5} ${w * 0.7} ${h * 0.64} T${w} ${h * 0.6} V${h} H0Z" fill="#c2410c" opacity=".7"/>
    <path d="M0 ${h * 0.78} Q${w * 0.4} ${h * 0.68} ${w} ${h * 0.8} V${h} H0Z" fill="#7c2d12"/>`,
  aurora: (w, h) => `<defs><linearGradient id="a1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#020617"/><stop offset="1" stop-color="#0f172a"/></linearGradient>
    <linearGradient id="a2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#22d3ee" stop-opacity="0"/><stop offset=".5" stop-color="#4ade80"/><stop offset="1" stop-color="#a78bfa" stop-opacity="0"/></linearGradient><filter id="ab"><feGaussianBlur stdDeviation="18"/></filter></defs>
    <rect width="${w}" height="${h}" fill="url(#a1)"/><path d="M-20 ${h * 0.35} Q${w * 0.3} ${h * 0.15} ${w * 0.6} ${h * 0.32} T${w + 20} ${h * 0.25}" stroke="url(#a2)" stroke-width="70" fill="none" filter="url(#ab)" opacity=".9"/>
    ${Array.from({ length: 40 }, (_, i) => `<circle cx="${(i * 137.5 + (i * i * 29) % 61) % w}" cy="${(i * i * 31 + i * 17) % (h * 0.5)}" r="1.2" fill="#fff" opacity=".7"/>`).join('')}
    <path d="M0 ${h * 0.78} L${w * 0.25} ${h * 0.62} L${w * 0.45} ${h * 0.74} L${w * 0.7} ${h * 0.58} L${w} ${h * 0.72} V${h} H0Z" fill="#020617"/>`,
  coffee: (w, h) => `<rect width="${w}" height="${h}" fill="#78350f"/><circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) * 0.32}" fill="#fef3c7"/>
    <circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) * 0.26}" fill="#92400e"/><path d="M${w / 2 - 30} ${h / 2} q30 -40 60 0 q-30 40 -60 0" fill="#fde68a" opacity=".8"/>`,
  snow: (w, h) => `<defs><linearGradient id="n1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfdbfe"/><stop offset="1" stop-color="#f8fafc"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#n1)"/><path d="M0 ${h * 0.6} L${w * 0.35} ${h * 0.3} L${w * 0.55} ${h * 0.48} L${w * 0.75} ${h * 0.34} L${w} ${h * 0.55} V${h} H0Z" fill="#64748b"/>
    <path d="M${w * 0.35} ${h * 0.3} L${w * 0.27} ${h * 0.4} L${w * 0.43} ${h * 0.38}Z M${w * 0.75} ${h * 0.34} L${w * 0.68} ${h * 0.42} L${w * 0.82} ${h * 0.41}Z" fill="#fff"/>
    <rect y="${h * 0.7}" width="${w}" height="${h * 0.3}" fill="#e2e8f0"/>`,
};
const scene = (name, w = 390, h = 844, extra = '') => `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" class="absolute inset-0 w-full h-full ${extra}">${SCENES[name](w, h)}</svg>`;
/** A box filled with a photo. */
const pic = (name, cls = '', w = 200, h = 260) => `<div class="relative overflow-hidden ${cls}">${scene(name, w, h)}</div>`;

// ── The app's shared pieces ─────────────────────────────────────────────────
const glassBtn = (icon, cls = '', size = 40) => `<span class="w-[${size}px] h-[${size}px] rounded-full bg-black/40 backdrop-blur-xl border border-white/10 flex items-center justify-center text-white flex-shrink-0 ${cls}">${icon}</span>`;
const bell = (dot = true) => `<span class="relative">${glassBtn(I('Bell', 19))}${dot ? '<span class="absolute top-[9px] right-[10px] w-[7px] h-[7px] rounded-full bg-red-500 ring-2 ring-black/60"></span>' : ''}</span>`;
/** The top row: menu at the left, bell at the right, `middle` between them. */
const topBar = (middle, { left = glassBtn(I('Menu', 20)), right = bell() } = {}) => `<div class="absolute top-2 inset-x-3 h-[44px] flex items-center gap-2 z-30">${left}<div class="flex-1 min-w-0 flex justify-center">${middle}</div>${right}</div>`;
/** Home's header pill: Following | the chosen feed | bolt. */
const homePill = (feed = 'Photos', following = false) => `<div class="h-[40px] rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 flex items-center p-1 gap-1 text-[13px] font-bold">
  <span class="px-3 h-full rounded-full flex items-center gap-1 ${following ? 'bg-white text-black' : 'text-white/70'}">Following${following ? I('ChevronDown', 10, 2, 'opacity-70') : ''}</span>
  <span class="px-3 h-full rounded-full flex items-center gap-1 ${following ? 'text-white/70' : 'bg-white text-black'}">${feed}${following ? '' : I('ChevronDown', 10, 2, 'opacity-70')}</span>
  <span class="w-[42px] h-full flex items-center justify-center text-zinc-300">${I('Zap', 18)}</span></div>`;
/** Explore's header pill: Explore · Feeds · Trends · People | Search. */
const explorePill = (active = 'Explore') => {
  const items = [['Explore', 'Compass'], ['Feeds', 'Grid3x3'], ['Trends', 'TrendingUp'], ['People', 'Users']];
  return `<div class="h-[42px] rounded-full bg-black/40 backdrop-blur-xl border border-white/10 flex items-center p-1 gap-0.5 text-[14px] font-bold">
  ${items.map(([n, ic]) => n === active ? `<span class="px-3 h-[34px] rounded-full bg-white text-black flex items-center gap-1.5">${I(ic, 17, 2.25)}${n}</span>` : `<span class="w-[34px] h-[34px] flex items-center justify-center text-zinc-300">${I(ic, 17)}</span>`).join('')}
  <span class="w-px h-5 bg-white/15 mx-1"></span>${active === 'Search' ? `<span class="px-3 h-[34px] rounded-full bg-white text-black flex items-center gap-1.5">${I('Search', 17, 2.25)}Search</span>` : `<span class="w-[34px] h-[34px] flex items-center justify-center text-zinc-300">${I('Search', 17)}</span>`}</div>`;
};
/** The dock at the bottom: Home, Explore, +, Messages, Profile. */
const dock = (active = 0, { chatDot = true } = {}) => {
  const items = ['House', 'Compass', null, 'MessageCircle', 'User'];
  return `<div class="absolute bottom-0 inset-x-0 h-[64px] bg-black z-40 flex items-center justify-between px-6">
  ${items.map((ic, i) => ic === null
    ? '<span class="w-[48px] h-[40px] rounded-[14px] bg-white text-black flex items-center justify-center shadow-[0_0_18px_rgba(255,255,255,.25)]">' + I('Plus', 24, 2.5) + '</span>'
    : `<span class="relative w-[52px] h-[52px] rounded-[18px] flex items-center justify-center ${i === active ? 'bg-white/10 text-white' : 'text-zinc-400'}">${i === active && ic === 'Compass' ? I(ic, 24, 1.75, '', { fill: '#fff', stroke: '#000' }) : I(ic, 22, i === active ? 2.25 : 1.75, '', i === active ? { fill: 'currentColor' } : {})}${i === 3 && chatDot ? '<span class="absolute top-[13px] right-[13px] w-[7px] h-[7px] rounded-full bg-red-500"></span>' : ''}</span>`).join('')}</div>`;
};
/** A page above the dock, with the dock's rounded corners at its bottom. */
const page = (inner, bg = 'bg-black') => `<div class="absolute inset-x-0 top-0 bottom-[64px] ${bg} overflow-hidden rounded-b-[28px]">${inner}</div>`;
/** The column of round buttons at the right of a post. */
const actions = ({ likes = '345', liked = false, comments = '28', reposts = '12', bottom = 26 } = {}) => {
  const b = (ic, n, on = '') => `<div class="flex flex-col items-center gap-[3px]"><span class="w-[44px] h-[44px] rounded-full bg-black/30 backdrop-blur-md border border-white/15 flex items-center justify-center ${on}">${ic}</span>${n ? `<span class="text-[11px] font-bold text-white">${n}</span>` : ''}</div>`;
  return `<div class="absolute right-[10px] bottom-[${bottom}px] w-[44px] flex flex-col items-center gap-[12px] z-20">
  <span class="w-[32px] h-[20px] rounded-full bg-white/15 backdrop-blur flex items-center justify-center">${I('Ellipsis', 16)}</span>
  ${b(I('Heart', 21, 2, '', liked ? { fill: '#fff' } : {}), liked ? String(Number(likes) + 1) : likes, liked ? 'bg-red-500/70 border-red-300/30' : '')}${b(I('MessageCircle', 20), comments)}${b(I('Repeat', 20), reposts)}${b(I('Share2', 19), '')}</div>`;
};
const verified = '<span class="w-[22px] h-[18px] rounded-[6px] bg-blue-600 flex items-center justify-center -ml-2.5">' + I('Check', 12, 3) + '</span>';
/** The author, text and social pill at the bottom left of a post. */
const postInfo = (p, text, { time = '30m', social = '2,468 followers', quote = '', bottom = 26, check = true } = {}) => `<div class="absolute left-3 right-[66px] bottom-[${bottom}px] z-20 text-white">
  <div class="flex items-center gap-2.5">${av(p, 36, 'ring-2 ring-black/30')}<span class="h-[22px] px-2.5 rounded-full bg-black/45 backdrop-blur text-[12px] font-bold flex items-center">${p.handle}</span>${check ? verified : ''}<span class="text-[12px] text-white/60">${time}</span></div>
  ${quote}<div class="mt-2 text-[14px] leading-[20px]">${text}</div>
  ${social ? `<div class="mt-2 inline-flex items-center gap-1.5 h-[24px] px-2.5 rounded-full bg-white/10 backdrop-blur text-[11px] font-bold">${I('Users', 12)}${social}</div>` : ''}</div>`;
/** A post's bottom shade (keeps the text readable on any photo). */
const shade = '<div class="absolute inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-black/85 via-black/40 to-transparent z-10"></div>';
/** A bottom sheet (drawer) over a dimmed screen. */
const sheet = (inner, { top = 'auto', h = '', cls = 'bg-[#0f0f10]/95' } = {}) => `<div class="absolute inset-0 bg-black/55 backdrop-blur-[2px] z-40"></div>
<div class="absolute inset-x-0 bottom-0 ${top !== 'auto' ? `top-[${top}px]` : ''} ${h} rounded-t-[28px] ${cls} backdrop-blur-2xl border-t border-white/10 z-50 text-white overflow-hidden">
  <div class="w-10 h-1 rounded-full bg-white/25 mx-auto mt-2.5"></div>${inner}</div>`;
const pillBtn = (t, cls = 'bg-white text-black') => `<span class="h-[30px] px-3.5 rounded-full ${cls} text-[12px] font-black tracking-wide flex items-center">${t}</span>`;
const label = (t, cls = '') => `<div class="text-[10px] font-black tracking-[.18em] text-zinc-500 uppercase ${cls}">${t}</div>`;
/** A Settings-style group card of rows. */
const card = (rows, cls = '') => `<div class="rounded-[18px] bg-white/[.04] border border-white/10 divide-y divide-white/[.06] overflow-hidden ${cls}">${rows.join('')}</div>`;
const row = (icon, title, sub = '', right = I('ChevronRight', 16, 2, 'text-zinc-600'), cls = '') => `<div class="flex items-center gap-3 px-3.5 min-h-[52px] py-2 ${cls}">
  <span class="w-8 h-8 rounded-[10px] bg-white/[.06] border border-white/10 flex items-center justify-center text-zinc-300 flex-shrink-0">${icon}</span>
  <div class="flex-1 min-w-0"><div class="text-[14px] font-semibold leading-tight">${title}</div>${sub ? `<div class="text-[11px] text-zinc-500 mt-0.5 truncate">${sub}</div>` : ''}</div>${right}</div>`;
const toggle = (on) => `<span class="w-[36px] h-[22px] rounded-full ${on ? 'bg-blue-500' : 'bg-white/15'} relative flex-shrink-0"><span class="absolute top-[3px] ${on ? 'right-[3px]' : 'left-[3px]'} w-4 h-4 rounded-full bg-white"></span></span>`;

// ── Sheets ──────────────────────────────────────────────────────────────────
/** A phone screen (390×844) with `inner` laid out absolutely. */
const phone = (inner, bg = 'bg-black') => `<div class="relative w-[390px] h-[844px] overflow-hidden rounded-[30px] border border-white/10 ${bg} text-white flex-shrink-0 shadow-2xl">${inner}</div>`;
const col = (title, note, html) => `<div class="w-[390px]"><div class="text-[13px] font-bold text-white mb-0.5">${title}</div><div class="text-[11px] text-zinc-400 mb-3 h-[30px] leading-[15px]">${note}</div>${html}</div>`;
const fontsCss = fs.readFileSync(path.join(ROOT, 'public', 'fonts', 'fonts.css'), 'utf8').replace(/url\((['"]?)\/?fonts\//g, `url($1file://${path.join(ROOT, 'public', 'fonts')}/`);
const doc = (w, title, sub, cols, tag = 'SkyReels 1.0 · final design') => `<!doctype html><html><head><meta charset="utf-8"><script src="https://cdn.tailwindcss.com/3.4.16"></script>
<style>${fontsCss} body{font-family:Inter,-apple-system,sans-serif;-webkit-font-smoothing:antialiased} .mono{font-family:'JetBrains Mono',monospace}</style></head>
<body class="bg-[#0b0b0c] text-white p-8" style="width:${w}px"><div class="flex items-baseline gap-3"><div class="text-[24px] font-black tracking-tight">${title}</div><div class="text-[12px] text-zinc-500">${tag}</div></div>
<div class="text-[13px] text-zinc-400 mt-1 mb-6 max-w-[1100px]">${sub}</div><div class="flex gap-7 items-start">${cols.join('')}</div></body></html>`;

/** Draws each sheet `{ file: [title, subtitle, [col(...), ...]] }` into `dir`. */
const render = async (dir, sheets, { tag } = {}) => {
  const browser = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const [file, [title, sub, cols]] of Object.entries(sheets)) {
    const w = 64 + cols.length * 390 + (cols.length - 1) * 28;
    const p = await browser.newPage({ viewport: { width: w, height: 1000 }, deviceScaleFactor: 2 });
    await p.setContent(doc(w, title, sub, cols, tag), { waitUntil: 'networkidle' });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(dir, `${file}.png`), fullPage: true });
    await p.close();
    console.log('wrote', path.relative(ROOT, path.join(dir, `${file}.png`)));
  }
  await browser.close();
};

module.exports = { I, P, av, scene, pic, glassBtn, bell, topBar, homePill, explorePill, dock, page, actions, verified, postInfo, shade, sheet, pillBtn, label, card, row, toggle, phone, col, render };
