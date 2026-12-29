import { test, expect, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { mockBluesky, BOB, ALICE, mockPost } from './mockBluesky';

/**
 * How quick the app is (since 2026-12-28): `npm run speed`, not part of the normal suite. With the processor slowed down
 * four times (a modest phone or PC), what each gesture costs: the page's own thread at work (`busy`, of it `script`,
 * `style` and `layout`), its longest stop (`longest`: over ~100 ms it is felt) and, for what stays open, the work of one
 * second doing nothing (`idle…`). Numbers go to `tests/results/speed-<device>.json`. `PROFILE=1` also says in which
 * functions the time goes.
 */
const SLOWER = 4, PAGE_SIZE = 20, PAGES = 6;
const OUT = path.join(import.meta.dirname, 'results');

const prepare = async (page: Page) => {
  const colours = ['#2b6cb0', '#c05621', '#2f855a', '#6b46c1'];
  const thumbs = await Promise.all(colours.map((c) => sharp({ create: { width: 800, height: 1000, channels: 3, background: c } }).jpeg().toBuffer()));
  await mockBluesky(page, { runningClock: true, library: true });
  await page.route(/img\.mock\.test\/perf-/, (r) => r.fulfill({ contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: thumbs[Number(/perf-(\d+)/.exec(r.request().url())![1]) % 4] }));
  const img = (n: number) => ({ thumb: `https://img.mock.test/perf-${n}-thumb.jpg`, fullsize: `https://img.mock.test/perf-${n}.jpg`, alt: '', aspectRatio: { width: 2400, height: 3000 } });
  await page.route(/app\.bsky\.feed\.(getFeed|getTimeline|getAuthorFeed)\b/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const cursor = Number(new URL(route.request().url()).searchParams.get('cursor') ?? 0);
    const feed = Array.from({ length: PAGE_SIZE }, (_, i) => {
      const n = cursor * PAGE_SIZE + i;
      return { post: mockPost(`perf${n}`, n % 2 ? BOB : ALICE, `Generated post number ${n} with a photo.`, { $type: 'app.bsky.embed.images#view', images: n % 3 ? [img(n)] : [img(n), img(n + 1), img(n + 2)] }, 10 + n), feedContext: `ctx-${n}` };
    });
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ feed, cursor: cursor + 1 < PAGES ? String(cursor + 1) : undefined }) });
  });
  await page.addInitScript(() => {
    const w = window as unknown as { __long: number[] };
    w.__long = [];
    new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__long.push(e.duration))).observe({ type: 'longtask', buffered: true });
  });
};

const meter = async (page: Page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  const read = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  const results: Record<string, Record<string, number>> = {};
  const profile = !!process.env.PROFILE;
  if (profile) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); }
  const step = async (name: string, act: () => Promise<unknown>, wait = 900) => {
    await page.evaluate(() => { (window as unknown as { __long: number[] }).__long.length = 0; }).catch(() => {});
    if (profile) await cdp.send('Profiler.start');
    const a = await read();
    await act();
    await page.waitForTimeout(wait);
    const b = await read();
    const ms = (k: string) => Math.round((b[k] - a[k]) * 1000);
    results[name] = { busy: ms('TaskDuration'), script: ms('ScriptDuration'), style: ms('RecalcStyleDuration'), layout: ms('LayoutDuration'), longest: Math.round(Math.max(0, ...await page.evaluate(() => (window as unknown as { __long: number[] }).__long))) };
    if (!profile) return;
    const { profile: p } = await cdp.send('Profiler.stop');
    const self = new Map<string, number>(), at = new Map(p.nodes.map((n) => [n.id, n.callFrame]));
    p.samples?.forEach((id, i) => { const f = at.get(id)!, k = `${f.functionName || '(anonymous)'} ${f.url.split('/').pop()}:${f.lineNumber + 1}`; self.set(k, (self.get(k) ?? 0) + (p.timeDeltas?.[i] ?? 0) / 1000); });
    const top = [...self].filter(([k]) => !/^\((idle|program|root)/.test(k)).sort((x, y) => y[1] - x[1]).slice(0, 14);
    console.log(`-- ${name}\n` + top.map(([k, v]) => `   ${v.toFixed(0).padStart(5)} ms  ${k}`).join('\n'));
  };
  return { step, results };
};
const done = (device: string, results: Record<string, Record<string, number>>) => {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(path.join(OUT, `speed-${device}.json`), JSON.stringify(results, null, 2));
  const pad = (s: unknown, n = 8) => String(s).padStart(n);
  console.log(`\n${device.padEnd(26)}${Object.keys(Object.values(results)[0]).map((x) => pad(x)).join('')}`);
  for (const [k, v] of Object.entries(results)) console.log(k.padEnd(26) + Object.values(v).map((x) => pad(x)).join(''));
};
const ready = (page: Page) => expect(page.getByText('Generated post number 0').first()).toBeVisible({ timeout: 40_000 });

test('phone', async ({ page }) => {
  test.setTimeout(240_000);
  await prepare(page);
  const { step, results } = await meter(page);
  await step('start', async () => { await page.goto('/'); await ready(page); }, 2500);
  await step('start again (saved)', async () => { await page.reload(); await ready(page); }, 2500);
  await step('idle: home', async () => {}, 1000);
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  await step('next post x5', async () => { for (let i = 1; i <= 5; i++) { await feed.evaluate((el, i) => { el.scrollTo({ top: i * el.clientHeight, behavior: 'smooth' }); }, i); await page.waitForTimeout(600); } });
  const rail = (n: number) => page.locator('[data-active] div[class*="right-[10px]"][class*="w-[44px]"] button').filter({ visible: true }).nth(n);
  await step('like', () => rail(1).click());
  await step('post menu', () => rail(0).click());
  await step('post menu, close', () => page.keyboard.press('Escape'));
  await step('comments', () => rail(2).click());
  await step('comments, close', () => page.keyboard.press('Escape'));
  await step('share', () => rail(4).click());
  await step('share, close', () => page.keyboard.press('Escape'));
  const dock = (n: number) => page.locator('div[class*="z-[66]"] button').nth(n);
  await step('explore (first time)', () => dock(1).click(), 1500);
  await step('home', () => dock(0).click());
  await step('explore (again)', () => dock(1).click());
  await step('messages', () => dock(3).click());
  await step('profile', () => dock(4).click(), 1500);
  const grid = page.locator('[data-profile-tab-content]').first();
  await step('profile, scroll', async () => { for (let i = 0; i < 40; i++) { await grid.evaluate((el) => { for (let e = el.parentElement; e; e = e.parentElement) e.scrollTop += 60; }); await page.waitForTimeout(16); } });
  await step('home, back', () => dock(0).click());
  await step('menu', () => page.getByRole('button', { name: 'Open menu' }).first().click());
  await step('menu, close', () => page.keyboard.press('Escape'));
  await step('notifications', () => page.getByRole('button', { name: 'Open notifications' }).first().click());
  await step('notifications, close', () => page.getByRole('button', { name: 'Close notifications' }).click());
  await step('composer', async () => { await dock(2).click(); await page.waitForTimeout(500); await page.locator('[data-composer]').getByText('Skip to composer').click(); });
  await step('write 40 letters', () => page.locator('[data-composer-text]').pressSequentially('The quick brown fox jumps over a lazy do', { delay: 40 }));
  await step('emojis', () => page.locator('[data-composer]').getByRole('button', { name: 'Emoji', exact: true }).click(), 1500);
  done('phone', results);
});

/**
 * The Android app (since 2026-12-29): its glass rules, real fingers, and what drawing costs, which `busy` doesn't see.
 * `paint` and `layouts` are the page's own thread; `raster` turns paint into pixels; `gpu` is the time of the process that puts
 * the layers and the glass together (here by software: only good to compare); `slow` the longest single task.
 */
test('android', async ({ page, browser }) => {
  test.setTimeout(240_000);
  await prepare(page);
  const cdp = await page.context().newCDPSession(page);
  const all = await browser.newBrowserCDPSession();
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 40, topMax: 40, bottom: 24, bottomMax: 24, left: 0, right: 0 } });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWER });
  const gpu = async () => (await all.send('SystemInfo.getProcessInfo')).processInfo.filter((p) => p.type === 'GPU').reduce((n, p) => n + p.cpuTime * 1000, 0);
  const results: Record<string, Record<string, number>> = {};
  const step = async (name: string, act: () => Promise<unknown>, wait = 500) => {
    await browser.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'toplevel', 'cc'] });
    const before = await gpu();
    await act();
    await page.waitForTimeout(wait);
    const after = await gpu();
    const { traceEvents } = JSON.parse((await browser.stopTracing()).toString()) as { traceEvents: { name: string; dur?: number; ph: string }[] };
    const of = (...names: string[]) => traceEvents.filter((e) => names.includes(e.name) && e.ph === 'X');
    const ms = (...names: string[]) => Math.round(of(...names).reduce((n, e) => n + (e.dur ?? 0), 0) / 1000);
    results[name] = { style: ms('UpdateLayoutTree'), layout: ms('Layout'), layouts: of('Layout').length, paint: ms('Paint', 'PrePaint', 'Layerize'), raster: ms('RasterTask'), rasters: of('RasterTask').length, gpu: Math.round(after - before), slow: Math.round(Math.max(0, ...of('RunTask', 'ThreadControllerImpl::RunTask').map((e) => e.dur ?? 0)) / 1000) };
  };
  const finger = async (points: { x: number; y: number }[], up = true) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[0]] });
    for (const p of points.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [p] }); await page.waitForTimeout(12); }
    if (up) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const line = (x: number, y: number, dx: number, dy: number, n = 30) => Array.from({ length: n + 1 }, (_, i) => ({ x: x + (dx * i) / n, y: y + (dy * i) / n }));
  // Down and back up: nothing is asked again.
  const pull = [...line(195, 300, 0, 260), ...line(195, 560, 0, -255).slice(1)];
  await page.goto('/');
  await ready(page);
  await page.evaluate(() => { document.documentElement.dataset.androidApp = ''; });
  await page.waitForTimeout(2500);
  const dock = async (n: number) => { await page.locator('div[class*="z-[66]"] button').nth(n).click(); await page.waitForTimeout(1500); };
  await step('pull: home', () => finger(pull));
  await step('swipe to next post', () => finger(line(195, 600, 0, -350, 12)));
  await step('comments', () => page.locator('[data-active] div[class*="right-[10px]"][class*="w-[44px]"] button').filter({ visible: true }).nth(2).click(), 900);
  await step('comments, close', () => page.keyboard.press('Escape'), 900);
  await step('post menu', () => page.locator('[data-active] div[class*="right-[10px]"][class*="w-[44px]"] button').filter({ visible: true }).nth(0).click(), 900);
  await step('post menu, close', () => page.keyboard.press('Escape'), 900);
  await step('menu', () => page.getByRole('button', { name: 'Open menu' }).first().click(), 900);
  await step('menu, close', () => page.keyboard.press('Escape'), 900);
  await dock(1);
  await step('pull: explore', () => finger(pull));
  await step('scroll: explore', () => finger(line(195, 650, 0, -500)), 900);
  await finger(line(195, 200, 0, 560, 8)); await page.waitForTimeout(900);
  await step('explore to feeds', () => page.getByRole('button', { name: 'feeds', exact: true }).click(), 900);
  await step('pull: feeds', () => finger(pull));
  await dock(3);
  await step('pull: messages', () => finger(pull));
  await dock(4);
  await step('pull: profile', () => finger(pull));
  await step('scroll: profile', () => finger(line(195, 650, 0, -500)), 900);
  await page.getByRole('button', { name: 'Open notifications' }).first().click(); await page.waitForTimeout(1500);
  await step('pull: notifications', () => finger(pull));
  done('android', results);
});

test.describe(() => {
  test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false });
  test('desktop', async ({ page }) => {
    test.setTimeout(240_000);
    await prepare(page);
    const { step, results } = await meter(page);
    const row = (id: string) => page.locator(`[data-side-row="${id}"]`);
    await step('start', async () => { await page.goto('/'); await ready(page); }, 2500);
    await step('idle: home', async () => {}, 1000);
    await step('next post x5', async () => { for (let i = 0; i < 5; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(700); } });
    for (const [key, name] of [['.', 'post menu'], ['s', 'share'], ['u', 'profile card'], ['y', 'my feeds']]) {
      await step(name, () => page.keyboard.press(key));
      await step(`${name}, close`, () => page.keyboard.press('Escape'));
    }
    await step('comments (column)', () => page.keyboard.press('c'), 1200);
    await step('idle: comments', async () => {}, 1000);
    await step('next post, comments', () => page.keyboard.press('ArrowDown'), 1200);
    await step('comments, close', () => page.keyboard.press('c'));
    await step('notifications', () => row('notifications').click());
    await step('notifications, close', () => row('notifications').click());
    await step('explore (first time)', () => row('explore').click(), 1500);
    await step('idle: explore', async () => {}, 1000);
    await page.mouse.move(720, 500);
    await step('explore, scroll', async () => { for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, 60); await page.waitForTimeout(16); } });
    await step('feeds', () => row('feeds').click(), 1200);
    await step('messages', () => row('messages').click(), 1200);
    await step('profile', () => row('profile').click(), 1500);
    await page.mouse.move(720, 600);
    await step('profile, scroll', async () => { for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, 60); await page.waitForTimeout(16); } });
    await step('home', () => row('home').click());
    await step('settings', () => page.locator('[data-sidebar]').getByRole('button', { name: 'Settings' }).click(), 1200);
    await page.keyboard.press('Escape');
    await step('composer', async () => { await page.keyboard.press('n'); await page.waitForTimeout(500); await page.locator('[data-composer]').getByText('Skip to composer').click(); });
    await step('write 40 letters', () => page.locator('[data-composer-text]').pressSequentially('The quick brown fox jumps over a lazy do', { delay: 40 }));
    await step('emojis', () => page.locator('[data-composer]').getByRole('button', { name: 'Emoji', exact: true }).click(), 1500);
    done('desktop', results);
  });
});
