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
  expect(local.some((p) => p.includes('flags'))).toBe(false);
  const flag = await page.evaluate(async () => { await document.fonts.load('16px "SkyReels Flags"', '🇦🇷'); return document.fonts.check('16px "SkyReels Flags"', '🇦🇷'); });
  expect(flag).toBe(true);
});

// Owner 2026-12-21 ("no se ven las banderas"): the flags font must really draw, in colour. The earlier one was an
// SVG colour font, which Chrome loads but draws empty.
test('country flags are drawn in colour (Argentina, Japan, Scotland)', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  const colours = await page.evaluate(async () => {
    const out: number[] = [];
    for (const f of ['🇦🇷', '🇯🇵', '🏴\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}']) {
      await document.fonts.load('48px "SkyReels Flags"', f);
      const c = document.createElement('canvas'); c.width = 64; c.height = 64;
      const g = c.getContext('2d')!;
      g.font = '48px "SkyReels Flags"'; g.textBaseline = 'top'; g.fillStyle = '#000';
      g.fillText(f, 4, 4);
      const d = g.getImageData(0, 0, 64, 64).data;
      let coloured = 0; // pixels that are not black, white or grey: only a colour glyph has them
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200 && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 60) coloured++;
      out.push(coloured);
    }
    return out;
  });
  for (const n of colours) expect(n).toBeGreaterThan(200);
});
