import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, BOB } from './mockBluesky';

// The social pill under a post (owner 2026-12-15, docs/history/design/round-12-15/social-pill.png), in place of
// "Original Sound": people I follow who liked the post → people I follow who follow its author (when I don't) →
// how many follow the author. A tap opens those people.

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, OPTIONS' };
const json = (body: unknown) => ({ status: 200, headers: CORS, contentType: 'application/json', body: JSON.stringify(body) });
const person = (n: number, name: string, following: boolean) => ({
  did: `did:plc:liker${n}`, handle: `${name.toLowerCase()}.mock.test`, displayName: `${name} Test`,
  avatar: `https://img.mock.test/avatar-${n}.svg`, labels: [], viewer: following ? { following: `at://did:plc:testuser1/app.bsky.graph.follow/${n}` } : {},
});
const LIKERS = [person(31, 'Lucia', true), person(32, 'Kenji', true), person(33, 'Stranger', false), person(34, 'Ana', true), person(35, 'Tom', true), person(36, 'Rosa', true)];

const open = async (page: Page, { likers = [] as any[], profile = {} as any } = {}) => {
  await mockBluesky(page);
  await page.route(/app\.bsky\.feed\.getLikes/, (route) => route.fulfill(json({ uri: new URL(route.request().url()).searchParams.get('uri'), likes: likers.map((actor) => ({ actor, createdAt: '2026-01-15T11:00:00.000Z', indexedAt: '2026-01-15T11:00:00.000Z' })) })));
  await page.route(/app\.bsky\.actor\.getProfile\?/, (route) => route.fulfill(json({ ...BOB, ...profile, viewer: { ...BOB.viewer, ...(profile.viewer ?? {}) } })));
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
};
const pill = (page: Page) => page.locator('[data-active] [data-social-pill]').first();

test('liked by people I follow: their faces and first names; a tap lists them', async ({ page }) => {
  await open(page, { likers: LIKERS });
  await expect(pill(page)).toHaveAttribute('data-social-pill', 'liked');
  await expect(pill(page)).toHaveText('Liked by Lucia, Kenji and 3 others you follow');
  await expect(pill(page).locator('img')).toHaveCount(3);
  await expect(page.locator('[data-active]').first()).not.toContainText('Original Sound');

  await pill(page).click();
  const drawer = page.getByRole('dialog', { name: 'Liked by people you follow' });
  await expect(drawer).toBeInViewport();
  await expect(drawer.locator('[data-follows-row]')).toHaveCount(5);
  await expect(drawer.locator('[data-follows-row="stranger.mock.test"]')).toHaveCount(0);
  await page.evaluate(() => history.back());
  await expect(drawer).toHaveCount(0);
});

test("nobody I follow liked it, I don't follow the author: followed by people I follow; a tap opens Followers", async ({ page }) => {
  await open(page, { profile: { followersCount: 8902, viewer: { knownFollowers: { count: 14, followers: [LIKERS[0], LIKERS[3]] } } } });
  await expect(pill(page)).toHaveAttribute('data-social-pill', 'followed');
  await expect(pill(page)).toHaveText('Followed by Lucia, Ana and 12 others you follow');
  await pill(page).click();
  await expect(page.getByRole('dialog', { name: 'Followers' })).toBeInViewport();
});

test('otherwise: how many follow the author, "You follow ·" when I do', async ({ page }) => {
  await open(page, { profile: { followersCount: 8902, viewer: { following: `at://${ALICE.did}/app.bsky.graph.follow/x` } } });
  await expect(pill(page)).toHaveAttribute('data-social-pill', 'followers');
  await expect(pill(page)).toHaveText('You follow · 8,902 followers');
});
