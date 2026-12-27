/** The pill of each option, for shots.mjs (drawn over the real app) and sheet.mjs. Option 0 is today's. */
export const PEOPLE = {
  lena: { name: 'Lena Hart', user: 'lena', host: 'bsky.social', tick: 1 }, mira: { name: 'Mira Views', user: 'mira', host: 'bsky.social', bot: 1 },
  kai: { name: 'Kai Moreno', user: 'kaimoreno.app' }, ivo: { name: 'Ivo Park', user: 'ivopark.studio', tick: 1 }, nora: { name: 'Nora Vale', user: 'noravale.com', source: 1 },
  other: { name: 'Teo Ruiz', user: 'teoruiz', host: 'atp.host' }, storm: { name: 'Storm Watch', user: 'stormwatch.org', tick: 1, bot: 1 },
  long: { name: 'Quiet Morning Photography', user: 'quietmorningphotos', host: 'bsky.social', tick: 1 },
};
const FLY = 'm135.72 44.03c66.496 49.921 138.02 151.14 164.28 205.46 26.262-54.316 97.782-155.54 164.28-205.46 47.98-36.021 125.72-63.892 125.72 24.795 0 17.712-10.155 148.79-16.111 170.07-20.703 73.984-96.144 92.854-163.25 81.433 117.3 19.964 147.14 86.092 82.697 152.22-122.39 125.59-175.91-31.511-189.63-71.766-2.514-7.3797-3.6904-10.832-3.7077-7.8964-0.0174-2.9357-1.1937 0.51669-3.7077 7.8964-13.714 40.255-67.233 197.36-189.63 71.766-64.444-66.128-34.605-132.26 82.697-152.22-67.108 11.421-142.55-7.4491-163.25-81.433-5.9562-21.282-16.111-152.36-16.111-170.07 0-88.687 77.742-60.816 125.72-24.795z';
const BOT = 'M12 0a2 2 0 0 1 1 3.73V5h4.2c1.68 0 2.52 0 3.162.327a3 3 0 0 1 1.31 1.31C22 7.28 22 8.12 22 9.8v.25a2.501 2.501 0 0 1 0 4.9V15c0 2.8 0 4.2-.545 5.27a5 5 0 0 1-2.185 2.185C18.2 23 16.8 23 14 23h-4c-2.8 0-4.2 0-5.27-.545a5 5 0 0 1-2.185-2.185C2 19.2 2 17.8 2 15v-.05a2.5 2.5 0 0 1 0-4.9V9.8c0-1.68 0-2.52.327-3.162a3 3 0 0 1 1.31-1.31C4.28 5 5.12 5 6.8 5H11V3.73A2 2 0 0 1 12 0M8 10a2 2 0 0 0-2 2v2a2 2 0 1 0 4 0v-2a2 2 0 0 0-2-2m8 0a2 2 0 0 0-2 2v2a2 2 0 1 0 4 0v-2a2 2 0 0 0-2-2';
const WAVY = 'M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z';
const TICK = '<path d="M20 6L9 17l-5-5" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>';
const small = (ink) => `<path d="m8.3 12.2 2.5 2.5 4.9-5.1" fill="none" stroke="${ink}" stroke-width="2.9" stroke-linecap="round" stroke-linejoin="round"/>`;
const svg = (size, inside, box = '0 0 24 24') => `<svg width="${size}" height="${size}" viewBox="${box}" style="flex-shrink:0;display:block">${inside}</svg>`;
const bot = (size, ink) => svg(size, `<path fill="${ink}" fill-rule="evenodd" d="${BOT}"/>`);
const seg = (bg, inside, pad = 6) => `<span style="height:100%;padding:0 ${pad}px;background:${bg};display:flex;align-items:center;flex-shrink:0">${inside}</span>`;
const cut = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
export const pillHtml = (o, p) => {
  const text = (t, css) => `<span style="${cut};line-height:1.25;${css}">${t}</span>`;
  const blocks = (p.source ? seg('#2563eb', svg(14, `<path d="${WAVY}" fill="#fff"/>${small('#2563eb')}`), 5) : p.tick ? seg('#2563eb', svg(12, TICK)) : '') + (p.bot ? seg('#52525b', bot(12, '#fff')) : '');
  const round = (p.source ? svg(15, `<path d="${WAVY}" fill="#3b82f6"/>${small('#fff')}`) : p.tick ? svg(14, `<circle cx="12" cy="12" r="11" fill="#3b82f6"/><path d="m7.4 12.4 3 3 6.2-6.6" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`) : '') + (p.bot ? bot(13, '#a1a1aa') : '');
  const div = '<span style="width:1px;height:100%;background:#ffffff1a;flex-shrink:0"></span>';
  const green = `${div}${text(p.host, 'padding:0 10px 0 6px;color:#34d399;flex-shrink:0')}`;
  if (o === 0) return text(p.user, `padding:0 ${p.host ? 6 : 10}px 0 10px`) + (p.host ? green : '') + blocks;
  if (o === 1) return text(p.user, `padding-left:10px;${p.host ? '' : 'padding-right:10px'}`) + (p.host ? text(`.${p.host}`, 'padding-right:10px;color:#a1a1aa;font-weight:500;flex-shrink:0') : '') + blocks;
  if (o === 2) return text(p.user, `padding:0 ${p.host ? 5 : 10}px 0 10px`) + (p.host === 'bsky.social' ? `<span style="padding-right:9px;flex-shrink:0">${svg(13, `<path fill="#a1a1aa" d="${FLY}"/>`, '0 0 580 510')}</span>` : p.host ? green : '') + blocks;
  if (o === 3) return text(p.user, 'padding-left:10px') + (p.host ? text(`.${p.host}`, 'color:#a1a1aa;font-weight:500;flex-shrink:0') : '') + `<span style="display:flex;gap:3px;padding:0 ${round ? 4 : 10}px 0 ${round ? 5 : 0}px;flex-shrink:0">${round}</span>`;
  return text(p.name, 'padding-left:10px') + text(p.user, 'padding:0 9px 0 6px;color:#a1a1aa;font-weight:500') + blocks;
};
