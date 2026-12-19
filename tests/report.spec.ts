import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, MOCK_LABELER_DID, BOB } from './mockBluesky';

// The Report drawer (components/drawers/ReportDrawer.tsx): Bluesky's categories and
// reasons, then a moderation service. Messages are covered in messages.spec.ts.

const openApp = async (page: Page, subscribedToLabeler = false) => {
  const { state } = await mockBluesky(page);
  if (subscribedToLabeler) state.preferences.push({ $type: 'app.bsky.actor.defs#labelersPref', labelers: [{ did: MOCK_LABELER_DID }] });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  return state;
};

const reports = (state: Awaited<ReturnType<typeof openApp>>) => state.writes.filter((w) => w.method === 'com.atproto.moderation.createReport');
const PORTRAIT = `at://${BOB.did}/app.bsky.feed.post/portrait`;

test('a post is reported with the chosen reason to the chosen moderation service, and leaves the feed', async ({ page }) => {
  const state = await openApp(page, true);
  await page.getByRole('button', { name: 'More options' }).first().click();
  await page.getByRole('button', { name: /^Report/ }).click();

  const report = page.getByRole('dialog', { name: 'Report post' });
  await expect(report.getByText('A portrait photo with a caption')).toBeVisible();
  await report.getByRole('group', { name: 'Categories' }).getByRole('button', { name: /^Harassment or hate/ }).click();
  await report.getByRole('group', { name: 'Reasons' }).getByRole('button', { name: /^Hate speech/ }).click();

  // "Change" goes back a step.
  await report.getByRole('button', { name: 'Change' }).last().click();
  await report.getByRole('group', { name: 'Reasons' }).getByRole('button', { name: /^Doxxing/ }).click();

  // Bluesky's own service and the one subscribed to in Settings.
  const services = report.getByRole('group', { name: 'Moderation services' });
  await expect(services.getByRole('button')).toHaveCount(2);
  await services.getByRole('button', { name: /Mock Moderation/ }).click();
  await report.getByRole('textbox', { name: 'Details' }).fill('Shares my address.');
  await report.getByRole('button', { name: 'Send report' }).click();
  await expect(report.getByRole('status')).toContainText('Thanks for reporting');

  await expect.poll(() => reports(state).length).toBe(1);
  expect(reports(state)[0]).toMatchObject({
    proxy: `${MOCK_LABELER_DID}#atproto_labeler`,
    body: {
      reasonType: 'tools.ozone.report.defs#reasonHarassmentDoxxing',
      reason: 'Shares my address.',
      subject: { $type: 'com.atproto.repo.strongRef', uri: PORTRAIT, cid: expect.any(String) },
    },
  });
  await expect(report).toHaveCount(0, { timeout: 4000 });
  await expect(page.locator('div.overflow-y-scroll.snap-y > div').first()).not.toContainText('A portrait photo with a caption');
});

test('"Other" needs no reason; Bluesky is chosen when it is the only service; back closes it', async ({ page }) => {
  const state = await openApp(page);
  await page.getByRole('button', { name: 'More options' }).first().click();
  await page.getByRole('button', { name: /^Report/ }).click();
  const report = page.getByRole('dialog', { name: 'Report post' });

  // Back (and Escape) close it without sending anything.
  await page.goBack();
  await expect(report).toHaveCount(0);
  await page.getByRole('button', { name: 'More options' }).first().click();
  await page.getByRole('button', { name: /^Report/ }).click();
  await page.keyboard.press('Escape');
  await expect(report).toHaveCount(0);

  await page.getByRole('button', { name: 'More options' }).first().click();
  await page.getByRole('button', { name: /^Report/ }).click();
  await report.getByRole('group', { name: 'Categories' }).getByRole('button', { name: /^Other/ }).click();
  await expect(report.getByRole('group', { name: 'Reasons' })).toHaveCount(0);
  await expect(report.getByRole('group', { name: 'Moderation services' })).toHaveCount(0);
  await report.getByRole('button', { name: 'Send report' }).click();
  await expect.poll(() => reports(state).length).toBe(1);
  expect(reports(state)[0].proxy).toBeUndefined();
  expect(reports(state)[0].body.reasonType).toBe('tools.ozone.report.defs#reasonOther');
});

test('a reply is reported from its menu in the comments (its cid is looked up)', async ({ page }) => {
  const state = await openApp(page);
  await page.locator('div[class*="right-[10px]"][class*="w-[44px]"]').first().locator('button').nth(2).click();
  await expect(page.getByText('First mock reply.').first()).toBeInViewport();
  await page.waitForTimeout(500);
  await page.locator('[data-comment]', { hasText: 'Second mock reply' }).first().getByRole('button', { name: 'More options' }).click();
  await page.getByRole('button', { name: 'Report reply' }).click();
  const report = page.getByRole('dialog', { name: 'Report post' });
  await expect(report.getByText('Second mock reply, a bit longer than the first one.')).toBeVisible();
  await report.getByRole('group', { name: 'Categories' }).getByRole('button', { name: /^Violence/ }).click();
  await report.getByRole('group', { name: 'Reasons' }).getByRole('button', { name: /^Threats or incitement/ }).click();
  await report.getByRole('button', { name: 'Send report' }).click();
  await expect.poll(() => reports(state).length).toBe(1);
  expect(reports(state)[0].body).toMatchObject({
    reasonType: 'tools.ozone.report.defs#reasonViolenceThreats',
    subject: { $type: 'com.atproto.repo.strongRef', uri: expect.stringContaining('/app.bsky.feed.post/r2'), cid: expect.any(String) },
  });
});
