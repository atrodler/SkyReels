import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// The full profile uses the profile card's layout (components/ProfileSummary.tsx).

const dock = (page: Page, position: number) => page.locator('div[class*="z-[66]"] button').nth(position);

const openProfile = async (page: Page) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1200);
  await dock(page, 4).click();
  await page.waitForTimeout(1000);
};

/** The name in the profile's top bar (the big one is the other h2). */
const barName = (page: Page) => page.locator('div.sticky.top-0 h2', { hasText: 'Alice Mock' });

test('the name shows in the top bar only after scrolling past it', async ({ page }) => {
  await openProfile(page);
  await expect(barName(page)).toHaveCSS('opacity', '0');
  const scroller = page.locator('div.overflow-y-auto.overflow-x-hidden').first();
  await scroller.evaluate((el) => { el.style.paddingBottom = '2000px'; el.scrollTop = 200; });
  await expect(barName(page)).toHaveCSS('opacity', '1');
  await scroller.evaluate((el) => { el.scrollTop = 0; });
  await expect(barName(page)).toHaveCSS('opacity', '0');
});

test('DID and PDS host are not on the profile; the handle pill opens them', async ({ page }) => {
  await openProfile(page);
  await expect(page.getByText(/DID \(Identity\)|PDS Host/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Profile options' })).toBeVisible();
  await page.getByRole('button', { name: 'Identity details' }).filter({ visible: true }).first().click();
  await expect(page.getByText(/did:plc:/).first()).toBeVisible();
});
