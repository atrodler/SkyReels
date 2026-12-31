import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

/** The pages that aren't on screen cost nothing (src/hooks/useRestingAnimations.ts, src/hooks/useLaterPages.ts). */

/** The endless animations at work, in the pages that rest and in the one on screen. */
const moving = (page: Page) => page.evaluate(() => {
  const running = [...document.querySelectorAll('[data-pages] > *')].map((p) => p.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length);
  const resting = [...document.querySelectorAll<HTMLElement>('[data-pages] > *')].map((p) => p.inert);
  return { resting: running.filter((_, i) => resting[i]).reduce((a, b) => a + b, 0), shown: running.filter((_, i) => !resting[i]).reduce((a, b) => a + b, 0), pages: resting };
});
const dock = (page: Page, n: number) => page.locator('div[class*="z-[66]"] button').nth(n);

test('nothing moves in a page that is not on screen, and it moves again when it is back', async ({ page }) => {
  await mockBluesky(page, { runningClock: true });
  // Discover's list never arrives: its placeholders go on.
  await page.route(/app\.bsky\.(feed\.getFeed|unspecced)/, (r) => r.request().url().includes('unspecced') ? new Promise(() => {}) : r.fallback());
  await page.goto('/');
  await expect(page.locator('[data-active]').first()).toBeVisible();
  await expect.poll(() => moving(page), { timeout: 15_000 }).toMatchObject({ resting: 0, pages: [false, true, true, true] });
  for (const [button, shown] of [[1, 1], [3, 2], [4, 3], [0, 0]]) {
    await dock(page, button).click();
    await expect.poll(async () => (await moving(page)).pages.indexOf(false)).toBe(shown);
    await expect.poll(async () => (await moving(page)).resting, { timeout: 10_000 }).toBe(0);
    if (shown === 0) await expect.poll(async () => (await moving(page)).shown).toBeGreaterThan(0);
  }
});

test('an endless animation stopped with its page goes on with it', async ({ page }) => {
  await mockBluesky(page, { runningClock: true });
  await page.goto('/');
  await expect(page.locator('[data-active]').first()).toBeVisible();
  await dock(page, 4).click();
  await page.evaluate(() => { const dot = document.createElement('i'); dot.className = 'animate-pulse'; dot.id = 'dot'; document.querySelectorAll('[data-pages] > *')[3].append(dot); });
  const state = () => page.evaluate(() => document.getElementById('dot')!.getAnimations().map((a) => a.playState).join());
  await expect.poll(state).toBe('running');
  await dock(page, 0).click();
  await expect.poll(state, { timeout: 10_000 }).toBe('');
  await dock(page, 4).click();
  await expect.poll(state).toBe('running');
});

test('a page chosen while the app is still starting is there at once', async ({ page }) => {
  await mockBluesky(page, { runningClock: true });
  // The first post never arrives.
  await page.route(/app\.bsky\.feed\.(getFeed|getTimeline)\b/, () => new Promise(() => {}));
  await page.goto('/');
  await dock(page, 4).click();
  await expect(page.locator('[data-profile-tab-content]').first()).toBeVisible({ timeout: 5000 });
});

// Owner 2026-12-29, the app's speed: Trends' and People's loading signs went on, unseen, while looking at Explore.
test("Discover's sections out of sight stay drawn, with nothing moving in them, also during a swipe", async ({ page }) => {
  await mockBluesky(page, { runningClock: true });
  await page.goto('/');
  await expect(page.locator('[data-active]').first()).toBeVisible();
  await dock(page, 1).click();
  const panes = () => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-pull-pane]')].filter((p) => p.parentElement!.querySelector(':scope > [data-people-pane]') && !p.parentElement!.closest('[inert]') && p.getClientRects().length).map((p) => ({
    seen: getComputedStyle(p).visibility === 'visible', at: Math.round(p.getBoundingClientRect().left / innerWidth),
    moving: p.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length,
  })));
  const others = async () => (await panes()).filter((p) => p.at !== 0);
  await expect.poll(async () => (await others()).length).toBe(3);
  await expect.poll(async () => (await others()).every((p) => p.seen && !p.moving)).toBe(true);
  // The finger brings the next one in.
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: 500 }] });
  await touch('touchStart', 330);
  for (let x = 320; x >= 240; x -= 10) { await touch('touchMove', x); await page.waitForTimeout(16); }
  expect((await others()).every((p) => p.seen)).toBe(true);
  // Let go early: it goes back, and they rest again.
  for (let x = 250; x <= 320; x += 10) { await touch('touchMove', x); await page.waitForTimeout(16); }
  await touch('touchEnd');
  await expect.poll(async () => (await others()).every((p) => p.seen && !p.moving)).toBe(true);
});

// 2026-12-31: on big screens the app was told the same thing after every drawing, and sometimes never stopped drawing itself.
test('at rest, the app is not drawn again and again', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(() => {
    const w = window as any;
    w.drawn = 0;
    w.__REACT_DEVTOOLS_GLOBAL_HOOK__ = { supportsFiber: true, renderers: new Map(), inject: () => 1, onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onCommitFiberRoot() { w.drawn++; } };
  });
  await mockBluesky(page, { runningClock: true });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.goto('/');
  await expect(page.locator('[data-active]').first()).toBeVisible();
  for (const id of ['explore', 'profile', 'home']) {
    await page.locator(`[data-side-row="${id}"]`).click();
    await page.waitForTimeout(2500);
    const drawn = await page.evaluate(async () => { const w = window as any, from = w.drawn; await new Promise((r) => setTimeout(r, 600)); return w.drawn - from; });
    expect(drawn, id).toBeLessThan(8);
  }
});
