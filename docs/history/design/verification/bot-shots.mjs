// The real app on a phone with the "automated account" signs drawn in: node docs/history/design/verification/bot-shots.mjs <W> → <W>/b-*.png, for bot-sheet.mjs
import { open } from '../desktop-ideas/scene.mjs';
import { BOT, bot, seg, TICK_SEG } from './bot-parts.mjs';
const W = process.argv[2];
const s = await open(412, 915, 2.5); const p = s.page; const w = (n) => p.waitForTimeout(n);
// lena's post and mira's reply become automated accounts (invented); ivopark is verified.
const sign = (option) => p.evaluate(({ option, segs, front, face, tick }) => {
  document.querySelectorAll('[data-v]').forEach((e) => e.remove());
  for (const pill of document.querySelectorAll('[data-username-pill]')) {
    const box = pill.firstElementChild, name = box.querySelector('span');
    for (const [from, to] of [['lena', 'quietplaces'], ['mira', 'dailyviews']]) if (name.textContent === from) { name.textContent = to; pill.dataset.bot = '1'; }
    if (/ivopark/.test(box.textContent)) box.insertAdjacentHTML('beforeend', tick);
    if (!pill.dataset.bot) continue;
    if (option === 2) { box.insertAdjacentHTML('afterbegin', front); continue; }
    if (option !== 3) { box.insertAdjacentHTML('beforeend', segs[option]); continue; }
    let row = pill; while (row && ![...row.querySelectorAll('img')].some((i) => i.offsetWidth > 20)) row = row.parentElement;
    const at = pill.getBoundingClientRect(), pic = [...row.querySelectorAll('img')].filter((i) => i.offsetWidth > 20).sort((a, b) => Math.abs(a.getBoundingClientRect().top - at.top) - Math.abs(b.getBoundingClientRect().top - at.top))[0].getBoundingClientRect();
    document.body.insertAdjacentHTML('beforeend', `<div data-v style="position:fixed;z-index:9999;left:${pic.right - 13}px;top:${pic.bottom - 14}px">${face}</div>`);
  }
}, { option, segs: { 1: seg('#52525b', bot('#fff', 12), 'data-v'), 4: seg('#52525b', `${bot('#fff', 11)}<b style="font-size:9.5px;letter-spacing:.04em;margin-left:3px;color:#fff">BOT</b>`, 'data-v') }, front: `<span data-v style="display:flex;padding-left:8px;margin-right:-5px">${bot('#a1a1aa', 12)}</span>`, face: `<span style="width:17px;height:17px;border-radius:50%;background:#52525b;box-shadow:0 0 0 2px #0f0f10;display:flex;align-items:center;justify-content:center">${bot('#fff', 11)}</span>`, tick: TICK_SEG.replace('<span', '<span data-v') });
const each = async (name, clip) => { for (const o of [1, 2, 3, 4]) { await sign(o); await w(100); await p.screenshot({ path: `${W}/b-${name}-${o}.png`, clip }); } };
await p.mouse.move(200, 500); await p.keyboard.press('ArrowDown'); await w(200);
await p.locator('[data-active]').first().evaluate((el) => { let c = el; while (c && !(c.scrollHeight > c.clientHeight + 10 && getComputedStyle(c).overflowY !== 'visible')) c = c.parentElement; c?.scrollTo({ top: c.clientHeight }); });
await w(1500);
await each('post', { x: 0, y: 690, width: 412, height: 165 });
await p.evaluate(() => document.querySelectorAll('[data-v]').forEach((e) => e.remove()));
await p.mouse.click(380, 697); await w(1800);
await each('com', { x: 0, y: 250, width: 412, height: 188 });
await p.evaluate(() => document.querySelectorAll('[data-v]').forEach((e) => e.remove()));
// Network identity with the new row, made from its own History row.
await p.goto(p.url().replace(/#.*/, '') + '?x#/profile/noravale.com'); await w(3500);
await p.locator('[data-bar-pill] [data-username-pill]').click(); await w(1800);
await p.evaluate((BOT) => {
  const from = document.querySelector('[data-identity-row="History"]'), row = from.cloneNode(true), first = document.querySelector('[data-identity-row]');
  row.dataset.new = '1'; row.classList.remove('last:border-0');
  const [icon, words, arrow] = row.querySelector('button').children;
  icon.innerHTML = `<svg width="18" height="18" viewBox="0 0 24 24" fill="#d4d4d8"><path fill-rule="evenodd" d="${BOT}"/></svg>`;
  words.children[0].textContent = 'Automated account'; words.children[1].textContent = 'Posts by itself'; words.children[2].textContent = 'Marked as automated by its owner'; words.children[2].style.color = '#a1a1aa';
  row.lastElementChild.remove(); arrow.style.visibility = 'hidden'; first.before(row);
}, BOT);
await w(200);
const r = await p.locator('[data-new]').boundingBox();
await p.screenshot({ path: `${W}/b-row.png`, clip: { x: 0, y: r.y - 58, width: 412, height: r.height * 2 + 58 } });
await s.close();
