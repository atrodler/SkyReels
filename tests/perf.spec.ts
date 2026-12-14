import { test, expect, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import { readdirSync, statSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { mockBluesky, BOB, ALICE, mockPost } from './mockBluesky';

/**
 * How heavy the app is (plan for 1.0, phase 0: docs/plans/modernization-1.0.md). Not part of the normal suite:
 * `npm run perf`. It builds a long feed of real-size photos, then measures the start, a walk through 40 posts and
 * a tour of every tab and the main drawers: the memory of all the browser's processes (what Chrome's task manager
 * shows), the JS heap, DOM nodes, elements with a blur, and the size of the built files. The numbers are written to
 * `test-results/perf.json`; the budgets below fail the run when the app gets heavier than the last accepted numbers.
 */

/** The last accepted numbers (raise them only on purpose; lower them as the app gets lighter). */
const BUDGET = {
  firstJsKB: 1700,     // the JS files loaded before the app starts (minified, not gzipped)
  totalJsKB: 2900,
  startMemoryMB: 480,  // baseline 2026-12-14: 437 (lower each phase as the app gets lighter)
  afterTourMemoryMB: 820, // baseline 2026-12-14: 768
};

const OUT = path.join(process.cwd(), 'test-results', 'perf.json');
const PAGE_SIZE = 20, PAGES = 6;

/** Memory of every process of the browser under test, in MB (proportional set size: shared pages split fairly). */
const browserMemoryMB = () => {
  const pids = execSync("pgrep -f 'pw-browsers|chrom' || true").toString().split('\n').filter(Boolean);
  const byType: Record<string, number> = {};
  for (const pid of pids) {
    try {
      const kb = Number(/^Pss:\s+(\d+)/m.exec(readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8'))?.[1] ?? 0);
      const type = /--type=([a-z-]+)/.exec(readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' '))?.[1] ?? 'browser';
      byType[type] = (byType[type] ?? 0) + kb;
    } catch { /* gone */ }
  }
  const total = Object.values(byType).reduce((a, b) => a + b, 0);
  return { total: Math.round(total / 1024), ...Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, Math.round(v / 1024)])) };
};

const metrics = async (page: Page) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('Performance.enable');
  const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x: any) => [x.name, x.value]));
  const blurs = await page.evaluate(() => [...document.querySelectorAll('*')].filter((e) => {
    const s = getComputedStyle(e);
    return (s.backdropFilter && s.backdropFilter !== 'none') || s.filter.includes('blur');
  }).length);
  const mem = browserMemoryMB();
  return { memoryMB: mem.total, processes: mem, jsHeapMB: Math.round(m.JSHeapUsedSize / 1e6), domNodes: m.Nodes, blurElements: blurs };
};

test('how heavy the app is', async ({ page }) => {
  test.setTimeout(300_000);
  // A real-size photo (like Bluesky's 1080 px ones), in a few colours.
  const photos = await Promise.all(['#2b6cb0', '#c05621', '#2f855a', '#6b46c1'].map((c, i) => sharp({
    create: { width: 1080, height: 1350, channels: 3, background: c },
  }).composite([{ input: Buffer.from(`<svg width="1080" height="1350"><circle cx="${300 + i * 150}" cy="600" r="380" fill="white" fill-opacity="0.35"/></svg>`) }]).jpeg({ quality: 82 }).toBuffer()));
  await mockBluesky(page);
  await page.route(/img\.mock\.test\/perf-/, (route) => route.fulfill({ contentType: 'image/jpeg', headers: { 'access-control-allow-origin': '*' }, body: photos[Number(/perf-(\d+)/.exec(route.request().url())![1]) % photos.length] }));
  const img = (n: number) => ({ thumb: `https://img.mock.test/perf-${n}-thumb.jpg`, fullsize: `https://img.mock.test/perf-${n}.jpg`, alt: '', aspectRatio: { width: 1080, height: 1350 } });
  const feedPage = (cursor: number) => Array.from({ length: PAGE_SIZE }, (_, i) => {
    const n = cursor * PAGE_SIZE + i;
    const embed = n % 3 === 0
      ? { $type: 'app.bsky.embed.images#view', images: [img(n), img(n + 1), img(n + 2)] }
      : { $type: 'app.bsky.embed.images#view', images: [img(n)] };
    return { post: mockPost(`perf${n}`, n % 2 ? BOB : ALICE, `Generated post number ${n} with a photo.`, embed, 10 + n), feedContext: `ctx-${n}` };
  });
  await page.route(/app\.bsky\.feed\.(getFeed|getTimeline)\b/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fallback();
    const cursor = Number(new URL(route.request().url()).searchParams.get('cursor') ?? 0);
    return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ feed: feedPage(cursor), cursor: cursor + 1 < PAGES ? String(cursor + 1) : undefined }) });
  });

  const started = Date.now();
  await page.goto('/');
  await expect(page.getByText('Generated post number 0').first()).toBeVisible();
  const startMs = Date.now() - started;
  await page.waitForTimeout(3000);
  const start = await metrics(page);

  // Walk through 40 posts, as a finger would (one snap at a time).
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  for (let i = 1; i <= 40; i++) {
    await feed.evaluate((el, i) => { el.scrollTo({ top: i * el.clientHeight }); }, i);
    await page.waitForTimeout(250);
  }
  await page.waitForTimeout(1500);
  const afterFeed = await metrics(page);

  // Every tab, then back home; the comments drawer and the side menu.
  const dock = (n: number) => page.locator('div[class*="z-[66]"] button').nth(n);
  for (const n of [1, 3, 4, 0]) { await dock(n).click(); await page.waitForTimeout(1500); }
  await page.getByRole('button', { name: 'Open notifications' }).first().click();
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Close notifications' }).click();
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.waitForTimeout(1200);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  const afterTour = await metrics(page);

  // The built files (the preview serves `dist/`).
  const assets = path.join(process.cwd(), 'dist', 'assets');
  const js = readdirSync(assets).filter((f) => f.endsWith('.js')).map((f) => ({ f, kb: Math.round(statSync(path.join(assets, f)).size / 1024) }));
  const html = readFileSync(path.join(process.cwd(), 'dist', 'index.html'), 'utf8');
  // Everything loaded before the app starts: the entry script plus the files it preloads (vendor chunks).
  const first = [...html.matchAll(/(?:src|href)="\/assets\/([^"]+\.js)"/g)].map((m) => m[1]);
  const firstJsKB = js.filter((x) => first.includes(x.f)).reduce((s, x) => s + x.kb, 0);
  const totalJsKB = js.reduce((s, x) => s + x.kb, 0);

  const result = { date: new Date().toISOString(), startMs, firstJsKB, totalJsKB, jsFiles: js.length, start, afterFeed, afterTour };
  if (existsSync(path.dirname(OUT))) writeFileSync(OUT, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));

  expect(firstJsKB).toBeLessThanOrEqual(BUDGET.firstJsKB);
  expect(totalJsKB).toBeLessThanOrEqual(BUDGET.totalJsKB);
  expect(start.memoryMB).toBeLessThanOrEqual(BUDGET.startMemoryMB);
  expect(afterTour.memoryMB).toBeLessThanOrEqual(BUDGET.afterTourMemoryMB);
});
