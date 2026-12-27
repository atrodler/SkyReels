// The real app on a phone with the verification signs drawn in: node docs/history/design/verification/shots.mjs <W> → <W>/v-*.png, for sheet.mjs
import { open } from '../desktop-ideas/scene.mjs';
const W = process.argv[2];
const s = await open(412, 915, 2.5); const p = s.page; const w = (n) => p.waitForTimeout(n);
// kaimoreno.app: own domain · lena: verified · ivopark.studio and noravale.com: both.
// The four signs of round 2 (sheet-2.mjs draws the same ones): the domain's blue tick stays as it is.
const sign = (option) => p.evaluate((option) => {
  const TICK = 'M20 6L9 17l-5-5', SHIELD = 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z';
  const svg = (inner, ink = '#fff', w = 12, box = '0 0 24 24') => `<svg width="${w}" height="12" viewBox="${box}" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
  const seg = (bg, x) => `<div data-v style="height:100%;padding:0 6px;background:${bg};display:flex;align-items:center">${x}</div>`;
  const tick = `<path d="${TICK}"/>`, shield = `<svg width="13" height="13" viewBox="0 0 24 24"><path d="${SHIELD}" fill="#fff"/><path d="m8.6 12 2.4 2.4 4.6-4.8" fill="none" stroke="#7c3aed" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const two = svg(`<path d="${TICK}"/><path d="M31 6L20 17l-1.5-1.5"/>`, '#fff', 17, '0 0 35 24');
  document.querySelectorAll('[data-v]').forEach((e) => e.remove());
  for (const pill of document.querySelectorAll('[data-username-pill]')) {
    const box = pill.firstElementChild, own = box.querySelector('.bg-blue-600');
    if (own) own.style.display = '';
    if (!/lena|ivopark|noravale/.test(box.textContent)) continue;
    if (option === 3 && own) own.style.display = 'none';
    box.insertAdjacentHTML('beforeend', option === 1 ? seg('#7c3aed', svg(tick)) : option === 2 ? seg('#fff', svg(tick, '#2563eb')) : option === 3 ? seg(own ? 'linear-gradient(90deg,#2563eb,#7c3aed)' : '#7c3aed', own ? two : svg(tick)) : seg('#7c3aed', shield));
  }
}, option);
const each = async (name, clip) => { for (const o of [1, 2, 3, 4]) { await sign(o); await w(100); await p.screenshot({ path: `${W}/v-${name}-${o}.png`, clip }); } };
await p.mouse.move(200, 500); await p.keyboard.press('ArrowDown'); await w(200);
await p.locator('[data-active]').first().evaluate((el) => { let c = el; while (c && !(c.scrollHeight > c.clientHeight + 10 && getComputedStyle(c).overflowY !== 'visible')) c = c.parentElement; c?.scrollTo({ top: c.clientHeight }); });
await w(1500); await p.screenshot({ path: `${W}/v-full.png` });
await each('post', { x: 0, y: 690, width: 412, height: 165 });
await p.mouse.click(380, 697); await w(1800);
await each('com', { x: 0, y: 250, width: 412, height: 188 });
await p.screenshot({ path: `${W}/v-com.png` });

// The identity drawer of noravale.com with the new row, made from its own History row.
await p.goto(p.url().replace(/#.*/, '') + '?x#/profile/noravale.com'); await w(3500);
await p.locator('[data-bar-pill] [data-username-pill]').click(); await w(1800);
const SEAL = '<path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"/><path d="m9 12 2 2 4-4"/>';
const drawer = async (name, { value, note, tone = '#34d399', bg = '#10b981', mark = '<path d="M20 6 9 17l-5-5"/>', ink = '#000', list }) => {
  await p.evaluate(({ value, note, tone, bg, mark, ink, list, SEAL }) => {
    document.querySelector('[data-new]')?.remove();
    const from = document.querySelector('[data-identity-row="History"]'), row = from.cloneNode(true), first = document.querySelector('[data-identity-row]');
    row.dataset.new = '1'; row.dataset.identityRow = 'Verification'; row.classList.remove('last:border-0');
    const [icon, words, arrow] = row.querySelector('button').children;
    icon.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SEAL}</svg><span style="position:absolute;right:-4px;bottom:-4px;width:16px;height:16px;border-radius:50%;background:${bg};box-shadow:0 0 0 2px #0a0a0a;display:flex;align-items:center;justify-content:center"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${mark}</svg></span>`;
    words.children[0].textContent = 'Verification'; words.children[1].textContent = value; words.children[2].textContent = note; words.children[2].style.color = tone;
    row.lastElementChild.remove();
    if (list) {
      arrow.firstElementChild.style.transform = 'rotate(180deg)';
      const pics = [...document.querySelectorAll('img')].map((i) => i.src);
      row.insertAdjacentHTML('beforeend', `<div style="margin:0 12px 14px 56px;display:flex;flex-direction:column;gap:9px">${list.map(([who, when, letter, color]) => `<div style="display:flex;align-items:center;gap:9px"><span style="width:24px;height:24px;border-radius:50%;background:${color};display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800">${letter}</span><span style="flex:1;font-size:12.5px;font-weight:600;color:#e5e7eb">${who}</span><span style="font-size:11px;color:#6b7280">${when}</span></div>`).join('')}<div style="font-size:11px;line-height:15px;color:#6b7280">Trusted verifiers are chosen by Bluesky.</div></div>`);
    } else arrow.style.visibility = 'hidden';
    first.before(row);
  }, { value, note, tone, bg, mark, ink, list, SEAL });
  await w(200);
  await p.screenshot({ path: `${W}/v-drawer-${name}.png` });
  const r = await p.locator('[data-new]').boundingBox();
  await p.screenshot({ path: `${W}/v-row-${name}.png`, clip: { x: r.x - 14, y: r.y + 2, width: r.width + 28, height: r.height - 4 } });
};
await drawer('yes', { value: 'Verified by 2 organizations', note: 'Valid · since May 2025', list: [['Bluesky', 'May 12, 2025', 'B', '#2563eb'], ['The Daily Lens', 'Aug 3, 2025', 'D', '#db2777']] });
const WARN = { tone: '#fcd34d', bg: '#fbbf24', mark: '<path d="M12 5v8M12 18.5v.5"/>' };
await drawer('verifier', { value: 'Trusted verifier', note: 'Chosen by Bluesky to verify others' });
await drawer('old', { ...WARN, value: 'No longer valid', note: 'The name or handle changed since' });
await s.close();
