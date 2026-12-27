// The real app on a phone with each pill drawn in: node docs/history/design/username-pill/shots.mjs <W> → <W>/u-*.png, for sheet.mjs
import { open } from '../desktop-ideas/scene.mjs';
import { PEOPLE, pillHtml } from './pill.mjs';
const W = process.argv[2];
const s = await open(412, 915, 2.5); const p = s.page; const w = (n) => p.waitForTimeout(n);
const draw = (o) => p.evaluate((all) => {
  for (const pill of document.querySelectorAll('[data-username-pill]')) {
    pill.dataset.who ??= Object.keys(all).find((k) => pill.textContent.startsWith({ lena: 'lena', mira: 'mira', kai: 'kaimoreno', ivo: 'ivopark', nora: 'noravale' }[k] ?? '-')) ?? '';
    if (pill.dataset.who) pill.firstElementChild.innerHTML = `<span style="display:flex;align-items:center;height:100%;font-size:11px;font-weight:700;letter-spacing:.025em;min-width:0">${all[pill.dataset.who]}</span>`;
  }
}, Object.fromEntries(Object.entries(PEOPLE).map(([k, v]) => [k, pillHtml(o, v)])));
const each = async (name, clip) => { for (const o of [0, 1, 2, 3, 4]) { await draw(o); await w(100); await p.screenshot({ path: `${W}/u-${name}-${o}.png`, clip }); } };
await p.mouse.move(200, 500); await p.keyboard.press('ArrowDown'); await w(200);
await p.locator('[data-active]').first().evaluate((el) => { let c = el; while (c && !(c.scrollHeight > c.clientHeight + 10 && getComputedStyle(c).overflowY !== 'visible')) c = c.parentElement; c?.scrollTo({ top: c.clientHeight }); });
await w(1500);
await each('post', { x: 0, y: 720, width: 412, height: 135 });
await p.mouse.click(380, 697); await w(1800);
await each('com', { x: 0, y: 250, width: 412, height: 188 });
await p.goto(p.url().replace(/#.*/, '') + '?x#/profile/noravale.com'); await w(3500);
await each('bar', { x: 0, y: 0, width: 412, height: 150 });
await s.close();
