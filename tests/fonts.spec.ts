import { test, expect } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Owner 2026-12-18: the app's fonts are inside it (public/fonts), so it looks the same offline.
test('the app\'s fonts come from the app itself, never from Google Fonts', async ({ page }) => {
  const google: string[] = [];
  await mockBluesky(page);
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => { google.push(route.request().url()); return route.abort(); });
  const local: string[] = [];
  page.on('response', (r) => { if (new URL(r.url()).pathname.startsWith('/fonts/')) local.push(new URL(r.url()).pathname); });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(google).toEqual([]);
  expect(local).toContain('/fonts/inter-latin-wght-normal.woff2');
  const loaded = await page.evaluate(async () => {
    await document.fonts.ready;
    const faces = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/['"]/g, ''));
    return [...new Set(faces)];
  });
  expect(loaded).toContain('Inter');
  // A country flag uses the flags font, which is downloaded only then.
  expect(local.some((p) => p.includes('noto-color-emoji'))).toBe(false);
  const flag = await page.evaluate(async () => { await document.fonts.load('16px "SkyReels Flags"', '🇦🇷'); return document.fonts.check('16px "SkyReels Flags"', '🇦🇷'); });
  expect(flag).toBe(true);
});
