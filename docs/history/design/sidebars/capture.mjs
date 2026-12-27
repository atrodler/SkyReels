// Everything as a column (owner 2026-12-27): pictures of the real app (dist/) that sheets.mjs puts together.
// node docs/history/design/sidebars/capture.mjs <W> <OUT>   (W: the photos, see ../desktop-ideas/scene.mjs)
import { open } from '../desktop-ideas/scene.mjs';
const OUT = process.argv[3], pic = (n) => `https://img.mock.test/${n}`;
const did = (s) => 'did:plc:' + (s + 'k4sky7ridge5qxmwe2abcdefgh').slice(0, 24);
const who = (n, handle, displayName, d) => ({ did: did(d), handle, displayName, avatar: pic('av-' + n) });
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
/** A few chats, so Messages isn't empty. */
const chats = async (page) => {
  const now = await page.evaluate(() => Date.now()), ME = await page.evaluate(() => localStorage.getItem('SKYREELS_ACTIVE_DID'));
  const me = who('sol', 'sol.skyreels.social', 'Sol Vega', 'solvega'); me.did = ME;
  const P = [who('nora', 'noravale.com', 'Nora Vale', 'noravale'), who('kai', 'kaimoreno.app', 'Kai Moreno', 'kaimoreno'), who('mira', 'mira.skyreels.social', 'Mira Sol', 'mirasol'), who('teo', 'teo.skyreels.social', 'Teo Lind', 'teolind'), who('ivo', 'ivopark.studio', 'Ivo Park', 'ivopark')];
  const msg = (id, text, from, min) => ({ $type: 'chat.bsky.convo.defs#messageView', id, rev: '1', text, sender: { did: from.did }, sentAt: new Date(now - min * 60000).toISOString() });
  const last = [msg('m6', 'Perfect. Bring the long lens', P[0], 4), msg('b', 'Look at that light!', P[1], 38), msg('c', 'See you at the station', me, 130), msg('d', 'I sent you the map', P[3], 300), msg('e', 'Thank you!', P[4], 1500)];
  const convos = P.map((p, i) => ({ id: 'c' + i, rev: '1', members: [me, p], muted: false, unreadCount: i < 2 ? 2 - i : 0, status: 'accepted', lastMessage: last[i] }));
  const talk = [last[0], msg('m5', 'I can be there at seven', me, 6), msg('m4', 'Saturday, before sunrise?', P[0], 9), msg('m3', 'Yes! When do we go?', me, 21), msg('m2', 'The one with the lake behind', P[0], 24), msg('m1', 'Found the place from your photo', P[0], 25)];
  await page.route(/chat\.bsky\.convo\.(listConvos|getMessages|getConvo\?|getLog)/, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fallback();
    const u = r.request().url(); const body = u.includes('listConvos') ? { convos: u.includes('status=request') ? [] : convos } : u.includes('getMessages') ? { messages: talk } : u.includes('getLog') ? { logs: [], cursor: '1' } : { convo: convos[0] };
    return r.fulfill({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
  });
  await page.reload(); await page.waitForTimeout(3500);
};
const jobs = {
  // The pages as the phone draws them, 400 px wide: what a column would hold. 64 px more for the dock, cut off.
  async phone() {
    const { page, close } = await open(400, 940, 2); await chats(page);
    const hide = () => page.addStyleTag({ content: '[data-dock],nav:has([data-dock-page]),div:has(>[data-dock-page]),[aria-label="Open menu"],[aria-label="Open notifications"]{visibility:hidden!important}' }); await hide();
    const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png`, clip: { x: 0, y: 0, width: 400, height: 876 } });
    const dock = async (i) => { await page.locator(`[data-dock-page="${i}"]`).evaluate((e) => e.click()); await page.waitForTimeout(1800); };
    const step = async (n, f) => { try { await f(); await shot(n); } catch (e) { console.log(n, e.message.split('\n')[0]); await shot('fail-' + n); } };
    await step('explore', () => dock(1));
    await step('search', async () => { await page.getByRole('tab', { name: 'Search' }).or(page.getByRole('button', { name: 'Search' })).first().click(); await page.waitForTimeout(900); const f = page.locator('input[type="search"],input[placeholder*="earch"]').first(); await f.fill('comet over the andes'); await f.press('Enter'); await page.waitForTimeout(2200); });
    await step('messages', () => dock(2));
    await step('chat', async () => { await page.locator('[data-convo-row="c0"] [role="button"]').first().click(); await page.waitForTimeout(1800); });
    await close();
  },
  // The author's profile, the same one as on the page: the post is reached on a big window, made narrow after
  async profile() {
    const { page, close } = await open(1440, 940, 2); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(1200); await page.setViewportSize({ width: 400, height: 940 }); await page.waitForTimeout(1500);
    await page.addStyleTag({ content: 'nav:has([data-dock-page]),div:has(>[data-dock-page]),[aria-label="Open menu"],[aria-label="Open notifications"]{visibility:hidden!important}' });
    await page.locator('[data-active] [data-username-pill]').first().click(); await page.waitForTimeout(1200);
    await page.locator('[data-user-card] [data-profile-avatar]').evaluate((e) => e.click()); await page.waitForTimeout(2200);
    await page.screenshot({ path: `${OUT}/profile.png`, clip: { x: 0, y: 0, width: 400, height: 876 } }); await close();
  },
  // The big screen with one column and with two (the comments and the notifications stand where the new ones would)
  async wide() {
    for (const [n, w, h, keys] of [['one', 1440, 900, ['c']], ['two', 1720, 900, ['c', 'g', 'n']]]) {
      const { page, close } = await open(w, h, 1.5); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(1200);
      await page.screenshot({ path: `${OUT}/${n}-0.png` });
      for (const k of keys) { await page.keyboard.press(k); await page.waitForTimeout(k === 'g' ? 60 : 1500); }
      await page.screenshot({ path: `${OUT}/${n}.png` });
      console.log(n, JSON.stringify(await page.evaluate(() => [...document.querySelectorAll('[data-side-panel],[data-sidebar],[data-stage-box]')].map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.sidePanel ?? (e.hasAttribute('data-sidebar') ? 'menu' : 'stage'), r.x, r.y, r.width, r.height].map((v) => (v.toFixed ? Math.round(v) : v)); }).filter((r) => r[3]))));
      await close();
    }
  },
  // The profile on the page, with its header (where the button goes)
  async page() {
    const { page, close } = await open(1440, 900, 1.5); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(1000); await page.keyboard.press('u'); await page.waitForTimeout(1000);
    await page.locator('[data-user-card] [data-profile-avatar]').evaluate((e) => e.click()); await page.waitForTimeout(2200); await page.screenshot({ path: `${OUT}/page-profile.png` }); await close();
  },
};
await Promise.all((process.argv[4]?.split(',') ?? Object.keys(jobs)).map((k) => jobs[k]).map((f) => f().catch((e) => console.log('!', e.message))));
