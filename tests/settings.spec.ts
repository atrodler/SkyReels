import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, type MockState } from './mockBluesky';

// Settings are stored on Bluesky (the fake server remembers them, see
// MockState) and really change what the app does.

const openApp = async (page: Page) => {
  const { state } = await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  return state;
};

const openSettings = async (page: Page) => {
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.getByText('Settings', { exact: true }).first().click();
  await expect(page.getByPlaceholder('Search preferences...')).toBeInViewport();
  await page.waitForTimeout(500); // opening slide
};

const settings = (page: Page) => page.getByRole('dialog', { name: /Settings|Content Filters|Muted Words|Hidden Posts|Internal App State/ });
const row = (page: Page, label: string) => settings(page).getByRole('button', { name: new RegExp(`^${label}`) });

const pref = (state: MockState, type: string) => state.preferences.find((p) => p.$type === `app.bsky.actor.defs#${type}`);
const wrote = (state: MockState, method: string) => state.writes.filter((w) => w.method === method);

test('a toggle is saved on Bluesky and read back after a reload', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  const badges = row(page, 'Hide Verification Badges');
  await expect(badges).toHaveAttribute('aria-pressed', 'false');
  await badges.click();
  await expect(badges).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => pref(state, 'verificationPrefs')?.hideBadges).toBe(true);

  // Unrelated preferences are kept.
  expect(pref(state, 'savedFeedsPrefV2')).toBeTruthy();

  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await openSettings(page);
  await expect(row(page, 'Hide Verification Badges')).toHaveAttribute('aria-pressed', 'true');
});

test('a muted word removes matching posts from the feed', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await row(page, 'Muted Words').click();
  await expect(settings(page).getByRole('heading', { name: 'Muted Words & Tags' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Word to mute' }).fill('portrait');
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect(settings(page).getByText('portrait', { exact: true })).toBeVisible();
  await expect.poll(() => pref(state, 'mutedWordsPref')?.items?.map((w: any) => w.value)).toEqual(['portrait']);

  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByPlaceholder('Search preferences...')).toHaveCount(0);
  // The post is gone from the feed (another post quoting it still shows the quote).
  const firstPost = page.locator('div.overflow-y-scroll.snap-y > div').first();
  await expect(firstPost).toContainText('A landscape photo.');

  // Unmuting brings it back.
  await openSettings(page);
  await row(page, 'Muted Words').click();
  await page.getByRole('button', { name: 'Unmute portrait' }).click();
  await expect.poll(() => pref(state, 'mutedWordsPref')?.items?.length).toBe(0);
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(firstPost).toContainText('A portrait photo with a caption');
});

test('back closes a settings page before the drawer', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await row(page, 'Content Filters').click();
  await expect(settings(page).getByRole('heading', { name: 'Content Filters' })).toBeVisible();
  await page.goBack();
  await expect(settings(page).getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.goBack();
  await expect(page.getByPlaceholder('Search preferences...')).toHaveCount(0);
});

test('content filters: adult labels stay hidden until adult content is on', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await row(page, 'Content Filters').click();
  const nudity = settings(page).getByRole('radiogroup', { name: 'Non-sexual Nudity' });
  await expect(nudity.getByRole('radio', { name: 'Hide' })).toHaveAttribute('aria-checked', 'true');
  await expect(nudity.getByRole('radio', { name: 'Show' })).toBeDisabled();

  await row(page, 'Enable Adult Content').click();
  await expect.poll(() => pref(state, 'adultContentPref')?.enabled).toBe(true);
  // Bluesky's default for nudity, once adult content is on, is to show it.
  await expect(nudity.getByRole('radio', { name: 'Show' })).toHaveAttribute('aria-checked', 'true');
  await nudity.getByRole('radio', { name: 'Warn' }).click();
  await expect.poll(() => state.preferences.find((p) => p.$type === 'app.bsky.actor.defs#contentLabelPref' && p.label === 'nudity')?.visibility).toBe('warn');

  const graphic = settings(page).getByRole('radiogroup', { name: 'Graphic Media' });
  await graphic.getByRole('radio', { name: 'Hide' }).click();
  await expect.poll(() => state.preferences.find((p) => p.$type === 'app.bsky.actor.defs#contentLabelPref' && p.label === 'graphic-media')?.visibility).toBe('hide');
});

test('chat, notification, reply and feed choices are saved', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);

  await row(page, 'Allow DMs From').click();
  await settings(page).getByRole('option', { name: 'Everyone' }).click();
  await expect.poll(() => state.declaration.allowIncoming).toBe('all');
  await row(page, 'Group Chat Invites').click();
  await settings(page).getByRole('option', { name: 'No one' }).click();
  await expect.poll(() => state.declaration).toMatchObject({ allowIncoming: 'all', allowGroupInvites: 'none' });

  await row(page, 'Likes').first().click();
  await settings(page).getByRole('option', { name: 'People I follow' }).click();
  await expect.poll(() => state.notificationPreferences.like).toEqual({ include: 'follows', list: true, push: true });
  await row(page, 'Starter Pack Joins').click();
  await settings(page).getByRole('option', { name: 'Off' }).click();
  await expect.poll(() => state.notificationPreferences.starterpackJoined.list).toBe(false);

  await row(page, 'Who Can Reply').click();
  await settings(page).getByRole('option', { name: 'Your followers' }).click();
  await expect.poll(() => pref(state, 'postInteractionSettingsPref')?.threadgateAllowRules).toEqual([{ $type: 'app.bsky.feed.threadgate#followerRule' }]);
  await row(page, 'Allow Quote Posts').click();
  await expect.poll(() => pref(state, 'postInteractionSettingsPref')?.postgateEmbeddingRules).toEqual([{ $type: 'app.bsky.feed.postgate#disableRule' }]);

  await row(page, 'Reply Order').click();
  await settings(page).getByRole('option', { name: 'Most liked' }).click();
  await expect.poll(() => pref(state, 'threadViewPref')?.sort).toBe('most-likes');

  await row(page, 'Hide Reposts').click();
  await expect.poll(() => state.preferences.find((p) => p.$type === 'app.bsky.actor.defs#feedViewPref' && p.feed === 'home')?.hideReposts).toBe(true);
});

test('Hide Text-Only Posts is remembered on this device', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  const textOnly = row(page, 'Hide Text-Only Posts');
  await expect(textOnly).toHaveAttribute('aria-pressed', 'true');
  await textOnly.click();
  await expect(textOnly).toHaveAttribute('aria-pressed', 'false');
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await openSettings(page);
  await expect(row(page, 'Hide Text-Only Posts')).toHaveAttribute('aria-pressed', 'false');
});

test('hiding a post from its menu is saved and can be undone in Settings', async ({ page }) => {
  const state = await openApp(page);
  await page.getByRole('button', { name: 'More options' }).first().click();
  await page.getByText('Hide Post', { exact: true }).click();
  await expect.poll(() => pref(state, 'hiddenPostsPref')?.items).toEqual([expect.stringContaining('/app.bsky.feed.post/portrait')]);
  await expect(page.locator('div.overflow-y-scroll.snap-y > div').first()).not.toContainText('A portrait photo with a caption');

  await page.waitForTimeout(1800); // the menu closes after its confirmation
  await openSettings(page);
  await row(page, 'Hidden Posts').click();
  await settings(page).getByRole('button', { name: 'Unhide' }).click();
  await expect.poll(() => pref(state, 'hiddenPostsPref')?.items?.length ?? 0).toBe(0);
});

test('"Mute words & tags" in a post menu opens the muted words page', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'More options' }).first().click();
  await page.getByText('Mute words & tags').click();
  await expect(settings(page).getByRole('heading', { name: 'Muted Words & Tags' })).toBeVisible();
});

test('a labelled post is covered by a warning until "Show"; adult labels are hidden', async ({ page }) => {
  await mockBluesky(page, { postLabels: { portrait: ['!warn'], gallery: ['graphic-media'] } });
  await page.goto('/');
  const warning = page.getByTestId('content-warning');
  await expect(warning.first()).toBeVisible();
  await expect(warning.first()).toContainText('Content Warning');
  // Graphic media counts as adult content: hidden from the feed while that is off.
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  await expect(feed).toContainText('A landscape photo.');
  await expect(feed).not.toContainText('A gallery with three images.');
  await page.getByRole('button', { name: 'Show', exact: true }).first().click();
  await expect(warning).toHaveCount(0);
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
});
