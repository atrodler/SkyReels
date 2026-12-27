// The real app on a phone with the verification signs drawn in: node docs/history/design/verification/shots.mjs <W> → <W>/v-*.png, for sheet.mjs
import { open } from '../desktop-ideas/scene.mjs';
const W = process.argv[2];
const s = await open(412, 915, 2.5); const p = s.page; const w = (n) => p.waitForTimeout(n);
// kaimoreno.app: own domain · lena: verified · ivopark.studio and noravale.com: both.
const sign = (option) => p.evaluate((option) => {
  const check = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>';
  const seg = (bg) => `<div data-v style="height:100%;padding:0 6px;background:${bg};display:flex;align-items:center">${check}</div>`;
  const seal = `<span data-v style="margin-left:5px;width:17px;height:17px;border-radius:50%;background:#2563eb;display:inline-flex;align-items:center;justify-content:center">${check.replace(/"12"/g, '"10"')}</span>`;
  document.querySelectorAll('[data-v]').forEach((e) => e.remove());
  for (const pill of document.querySelectorAll('[data-username-pill]')) {
    const box = pill.firstElementChild, own = box.querySelector('.bg-blue-600');
    const trusted = /lena|ivopark|noravale/.test(box.textContent);
    if (own) own.style.display = option === 'B' ? 'none' : '';
    if (option === 'B') { if (trusted) box.insertAdjacentHTML('beforeend', seg('#2563eb')); else if (own) box.insertAdjacentHTML('beforeend', seg('rgba(255,255,255,.18)')); }
    if (option === 'C' && trusted) box.insertAdjacentHTML('afterend', seal);
  }
}, option);
const each = async (name, clip) => { for (const o of ['A', 'B', 'C']) { await sign(o); await w(100); await p.screenshot({ path: `${W}/v-${name}-${o}.png`, clip }); } };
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
    icon.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${SEAL}</svg><span style="position:absolute;right:-4px;bottom:-4px;width:16px;height:16px;border-radius:50%;background:${bg};box-shadow:0 0 0 2px #0a0a0a;display:flex;align-items:center;justify-content:center"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">${mark}</svg></span>`;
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
await drawer('yes', { value: 'Verified by 2 organizations', note: 'Valid · since May 2025', list: [['Bluesky', 'May 12, 2025', 'B', '#2563eb'], ['The Daily Lens', 'Aug 3, 2025', 'D', '#7c3aed']] });
const WARN = { tone: '#fcd34d', bg: '#fbbf24', mark: '<path d="M12 5v8M12 18.5v.5"/>' };
await drawer('verifier', { value: 'Trusted verifier', note: 'Chosen by Bluesky to verify others' });
await drawer('old', { ...WARN, value: 'No longer valid', note: 'The name or handle changed since' });
await s.close();
