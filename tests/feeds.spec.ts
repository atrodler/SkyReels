import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// The user's saved feeds (feed pill, side menu, Manage Feeds...) must appear on
// the first load even if the first request for them fails: before, a failure
// was stored as "no feeds" and only a few reloads brought them back.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' };

/** Makes the first `failures` calls to `method` fail, then lets the mock answer. */
const failFirst = async (page: Page, method: string, failures = 1) => {
  let calls = 0;
  await page.route(new RegExp(`/xrpc/${method.replace(/\./g, '\\.')}`), (route) => {
    if (route.request().method() === 'OPTIONS' || ++calls > failures) return route.fallback();
    return route.fulfill({ status: 500, headers: CORS, contentType: 'application/json', body: JSON.stringify({ error: 'InternalServerError' }) });
  });
};

/** The feed pill on Home: Following, the selected custom feed, Stories. */
const pill = (page: Page) => page.locator('div.rounded-full', { has: page.locator('button[aria-haspopup="listbox"]') }).first();

for (const method of ['app.bsky.actor.getPreferences', 'app.bsky.feed.getFeedGenerators']) {
  test(`saved feeds appear on first load when ${method.split('.').pop()} fails once`, async ({ page }) => {
    await mockBluesky(page);
    await failFirst(page, method);
    await page.goto('/');
    await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
    await expect(pill(page)).toContainText('Mock Photos', { timeout: 15_000 });
  });
}
