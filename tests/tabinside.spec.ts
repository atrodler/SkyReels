import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// Tab stays inside what is open (owner 2027-01-02, docs/specs/drawers.md).

const open = async (page: Page, address = '/') => {
  page.setDefaultTimeout(9000);
  await mockBluesky(page);
  await page.goto(address);
  await expect(page.getByText('A portrait photo with a caption').first()).toBeAttached();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
};
/** Presses Tab `times` and returns how many of those left the drawer, and how many different things were gone through. */
const walk = async (page: Page, inside: string, times: number, key = 'Tab') => {
  const seen = new Set<string>();
  let out = 0;
  for (let i = 0; i < times; i++) {
    await page.keyboard.press(key);
    const at = await page.evaluate((sel) => {
      const el = document.activeElement as HTMLElement;
      const all = ((window as any).seen ??= new Map<Element, number>());
      if (!all.has(el)) all.set(el, all.size);
      return { in: !!el.closest(sel), id: String(all.get(el)) };
    }, inside);
    if (!at.in) out++;
    seen.add(at.id);
  }
  return { out, seen: seen.size };
};

const PHONE: [string, (page: Page) => Promise<unknown>, string][] = [
  ['the post menu', (p) => p.getByRole('button', { name: 'More options' }).first().click(), '[role="dialog"]'],
  ['Share', (p) => p.getByRole('button', { name: 'Share' }).first().click(), '[role="dialog"]'],
  ['comments', (p) => p.locator('button:has(svg.lucide-message-circle)').filter({ visible: true }).first().click(), '[data-keeps-tab]'],
  ['the side menu', (p) => p.getByRole('button', { name: 'Open menu' }).first().click(), '[data-keeps-tab]'],
  ['the composer', (p) => p.locator('div[class*="z-[66]"] button').nth(2).click(), '[data-composer]'],
];
for (const [name, go, inside] of PHONE) {
  test(`${name}: Tab and Shift+Tab go round inside it, never to the page behind`, async ({ page }) => {
    await open(page);
    await go(page);
    await expect(page.locator(inside).filter({ visible: true }).last()).toBeInViewport();
    await page.waitForTimeout(700);
    const there = await walk(page, inside, 45);
    expect(there.out).toBe(0);
    expect(there.seen).toBeGreaterThan(2);
    expect((await walk(page, inside, 12, 'Shift+Tab')).out).toBe(0);
  });
}

for (const address of ['/settings', '/library/saved', '/my-feeds', '/notifications']) {
  test(`${address}: Tab stays inside`, async ({ page }) => {
    await open(page, address);
    await page.waitForTimeout(1200);
    expect((await walk(page, '[role="dialog"], [data-my-feeds], [data-keeps-tab]', 30)).out).toBe(0);
  });
}

test.describe('on a big screen', () => {
  test.use({ viewport: { width: 1440, height: 900 } });
  test('a menu keeps Tab and gives it back where it was; a column beside the page doesn\'t keep it', async ({ page }) => {
    await open(page);
    const more = page.getByRole('button', { name: 'More options' }).filter({ visible: true }).first();
    await more.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Post options' })).toBeInViewport();
    await page.waitForTimeout(600);
    expect((await walk(page, '[role="dialog"]', 30)).out).toBe(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Post options' })).toHaveCount(0);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]') || document.activeElement === document.body)).toBe(false);
    await page.keyboard.press('c');
    await expect(page.locator('[data-side-panel="comments"]')).toBeInViewport();
    await page.waitForTimeout(600);
    expect((await walk(page, '[data-side-panel="comments"]', 60)).out).toBeGreaterThan(0);
  });
});
