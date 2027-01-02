import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, type MockState, MOCK_LABELER_DID, NOW } from './mockBluesky';

// Settings are stored on Bluesky (the fake server remembers them, see
// MockState) and really change what the app does.

const openApp = async (page: Page, options: Parameters<typeof mockBluesky>[1] = {}) => {
  const { state } = await mockBluesky(page, options);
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

const settings = (page: Page) => page.getByRole('dialog', { name: /Settings|About This App|Account|Feeds|Display|Notifications|Privacy|In-app Notifications|Content Filters|Muted Words|Hidden Posts|Internal App State|Moderation|Muted Accounts|Blocked Accounts|Post Subscriptions|Push Notifications|Interests|Languages|Birthday|Two-Factor|App Text Size/ });
const row = (page: Page, label: string) => settings(page).getByRole('button', { name: new RegExp(`^${label}`) });
/** Opens one of Settings' categories, from any of its pages (phones: back to the list first). */
const category = async (page: Page, name: string) => {
  const back = settings(page).getByRole('button', { name: /^Back to / });
  while (await back.count()) { await back.click(); await page.waitForTimeout(100); }
  await settings(page).getByRole('button', { name: new RegExp(`^${name}`) }).click();
  await expect(settings(page).getByRole('heading', { name, exact: true })).toBeVisible();
};

const pref = (state: MockState, type: string) => state.preferences.find((p) => p.$type === `app.bsky.actor.defs#${type}`);
const wrote = (state: MockState, method: string) => state.writes.filter((w) => w.method === method);

test('a toggle is saved on Bluesky and read back after a reload', async ({ page }) => {
  const state = await openApp(page, { runningClock: true });
  await openSettings(page);
  await category(page, 'Display');
  const badges = row(page, 'Hide Verification Badges');
  await expect(badges).toHaveAttribute('aria-pressed', 'false');
  await badges.click();
  await expect(badges).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => pref(state, 'verificationPrefs')?.hideBadges).toBe(true);

  // Unrelated preferences are kept.
  expect(pref(state, 'savedFeedsPrefV2')).toBeTruthy();

  // The app saves its copy on the device at most once a second.
  await page.waitForTimeout(1500);
  await page.goto('/'); // (a reload would open Settings again)
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await openSettings(page);
  await category(page, 'Display');
  await expect(row(page, 'Hide Verification Badges')).toHaveAttribute('aria-pressed', 'true');
});

test('a muted word removes matching posts from the feed', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Moderation');
  await row(page, 'Muted Words').click();
  await expect(settings(page).getByRole('heading', { name: 'Muted Words & Tags' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Word to mute' }).fill('portrait');
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect(settings(page).getByText('portrait', { exact: true })).toBeVisible();
  await expect.poll(() => pref(state, 'mutedWordsPref')?.items?.map((w: any) => w.value)).toEqual(['portrait']);

  await settings(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByPlaceholder('Search preferences...')).toHaveCount(0);
  // The post is gone from the feed (another post quoting it still shows the quote).
  const firstPost = page.locator('div.overflow-y-scroll.snap-y > div').first();
  await expect(firstPost).toContainText('A landscape photo.');

  // Unmuting brings it back.
  await openSettings(page);
  await category(page, 'Moderation');
  await row(page, 'Muted Words').click();
  await page.getByRole('button', { name: 'Unmute portrait' }).click();
  await expect.poll(() => pref(state, 'mutedWordsPref')?.items?.length).toBe(0);
  await settings(page).getByRole('button', { name: 'Close', exact: true }).click();
  await expect(firstPost).toContainText('A portrait photo with a caption');
});

test('back goes from a settings page to its category, to the list and out', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await category(page, 'Moderation');
  await row(page, 'Content Filters').click();
  await expect(settings(page).getByRole('heading', { name: 'Content Filters' })).toBeVisible();
  await page.goBack();
  await expect(settings(page).getByRole('heading', { name: 'Moderation' })).toBeVisible();
  await page.goBack();
  await expect(settings(page).getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.goBack();
  await expect(page.getByPlaceholder('Search preferences...')).toHaveCount(0);
});

test('content filters: adult labels stay hidden until adult content is on', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Moderation');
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

  await category(page, 'Privacy');
  await row(page, 'Send You Messages').click();
  await settings(page).getByRole('option', { name: 'Everyone' }).click();
  await expect.poll(() => state.declaration.allowIncoming).toBe('all');
  await row(page, 'Add You to Groups').click();
  await settings(page).getByRole('option', { name: 'No one' }).click();
  await expect.poll(() => state.declaration).toMatchObject({ allowIncoming: 'all', allowGroupInvites: 'none' });

  await category(page, 'Notifications');
  await row(page, 'In-app Notifications').click();
  await row(page, 'Likes').first().click();
  await settings(page).getByRole('option', { name: 'People I follow' }).click();
  await expect.poll(() => state.notificationPreferences.like).toEqual({ include: 'follows', list: true, push: true });
  await row(page, 'Starter Pack Joins').click();
  await settings(page).getByRole('option', { name: 'Off' }).click();
  await expect.poll(() => state.notificationPreferences.starterpackJoined.list).toBe(false);
  await page.getByRole('button', { name: 'Back to Notifications' }).click();

  await category(page, 'Privacy');
  await row(page, 'Reply to Your Posts').click();
  await settings(page).getByRole('option', { name: 'Your followers' }).click();
  await expect.poll(() => pref(state, 'postInteractionSettingsPref')?.threadgateAllowRules).toEqual([{ $type: 'app.bsky.feed.threadgate#followerRule' }]);
  await row(page, 'Quote Your Posts').click();
  await expect.poll(() => pref(state, 'postInteractionSettingsPref')?.postgateEmbeddingRules).toEqual([{ $type: 'app.bsky.feed.postgate#disableRule' }]);

  await category(page, 'Display');
  await row(page, 'Reply Order').click();
  await settings(page).getByRole('option', { name: 'Most liked' }).click();
  await expect.poll(() => pref(state, 'threadViewPref')?.sort).toBe('most-likes');

  await category(page, 'Feeds');
  await row(page, 'Hide Reposts').click();
  await expect.poll(() => state.preferences.find((p) => p.$type === 'app.bsky.actor.defs#feedViewPref' && p.feed === 'home')?.hideReposts).toBe(true);
});

test('Hide Text-Only Posts is remembered on this device', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await category(page, 'Feeds');
  const textOnly = row(page, 'Hide Text-Only Posts');
  await expect(textOnly).toHaveAttribute('aria-pressed', 'true');
  await textOnly.click();
  await expect(textOnly).toHaveAttribute('aria-pressed', 'false');
  await page.goto('/'); // (a reload would open Settings again)
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await openSettings(page);
  await category(page, 'Feeds');
  await expect(row(page, 'Hide Text-Only Posts')).toHaveAttribute('aria-pressed', 'false');
});

test('hiding a post from its menu is saved and can be undone in Settings', async ({ page }) => {
  const state = await openApp(page);
  await page.getByRole('button', { name: 'More options' }).first().click();
  await page.getByRole('button', { name: 'Hide', exact: true }).click();
  await expect.poll(() => pref(state, 'hiddenPostsPref')?.items).toEqual([expect.stringContaining('/app.bsky.feed.post/portrait')]);
  await expect(page.locator('div.overflow-y-scroll.snap-y > div').first()).not.toContainText('A portrait photo with a caption');

  await page.waitForTimeout(1800); // the menu closes after its confirmation
  await openSettings(page);
  await category(page, 'Moderation');
  await row(page, 'Hidden Posts').click();
  await settings(page).getByRole('button', { name: 'Unhide' }).click();
  await expect.poll(() => pref(state, 'hiddenPostsPref')?.items?.length ?? 0).toBe(0);
});

test('"Mute words & tags" in a post menu opens the muted words page', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'More options' }).first().click();
  await page.getByText('Mute words & tags').click();
  await expect(settings(page).getByRole('heading', { name: 'Muted Words & Tags' })).toBeVisible();
  // The arrow goes to its category, as if it had been opened from there.
  await page.getByRole('button', { name: 'Back to Moderation' }).click();
  await expect(row(page, 'Content Filters')).toBeVisible();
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

test('subscriptions, logged-out visibility, few-likes replies and live events are saved', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);

  await category(page, 'Privacy');
  await row(page, 'Subscribe to Your Posts').click();
  await settings(page).getByRole('option', { name: 'Mutuals' }).click();
  await expect.poll(() => state.activityDeclaration?.allowSubscriptions).toBe('mutuals');

  const loggedOut = row(page, 'Hide From Logged-out Visitors');
  await expect(loggedOut).toHaveAttribute('aria-pressed', 'false');
  await loggedOut.click();
  await expect.poll(() => state.profileRecord.labels?.values).toEqual([{ val: '!no-unauthenticated' }]);
  // The rest of the profile is kept.
  expect(state.profileRecord.displayName).toBe('Alice Mock');

  await category(page, 'Feeds');
  await row(page, 'Hide Replies With Few Likes').click();
  await settings(page).getByRole('option', { name: '5 likes or more', exact: true }).click();
  await expect.poll(() => state.preferences.find((p) => p.$type === 'app.bsky.actor.defs#feedViewPref' && p.feed === 'home')?.hideRepliesByLikeCount).toBe(5);

  await row(page, 'Hide Live Events').click();
  await expect.poll(() => pref(state, 'liveEventPreferences')?.hideAllFeeds).toBe(true);
});

test('chat alerts, new notification kinds and push are saved', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);

  // Every kind lives on In-app Notifications' own page (owner 2026-12-20); Push and Post Subscriptions stay below it.
  await expect(row(page, 'New Messages')).toHaveCount(0);
  await category(page, 'Notifications');
  await row(page, 'In-app Notifications').click();
  await expect(page.getByRole('dialog', { name: 'In-app Notifications' })).toBeVisible();
  await row(page, 'New Messages').click();
  await settings(page).getByRole('option', { name: 'People I follow' }).click();
  await expect.poll(() => state.chatNotificationPreferences.chat).toEqual({ include: 'follows', push: true });
  await row(page, 'Message Requests').click();
  await settings(page).getByRole('option', { name: 'Off' }).click();
  await expect.poll(() => state.chatNotificationPreferences.chatRequest.push).toBe(false);
  await row(page, 'Chat Alerts').click();
  await settings(page).getByRole('option', { name: 'Accepted chats' }).click();
  await expect.poll(() => state.notificationPreferences.chat).toEqual({ include: 'accepted', push: true });

  await row(page, 'Posts From Subscriptions').click();
  await settings(page).getByRole('option', { name: 'Off' }).click();
  await expect.poll(() => state.notificationPreferences.subscribedPost.list).toBe(false);

  await page.getByRole('button', { name: 'Back to Notifications' }).click();
  await row(page, 'Push Notifications').click();
  await settings(page).getByRole('button', { name: 'Likes', exact: true }).click();
  await expect.poll(() => state.notificationPreferences.like.push).toBe(false);
  // In-app setting untouched.
  expect(state.notificationPreferences.like.list).toBe(true);
});

test("In-app Notifications' switch turns every kind's list off and on at once, and keeps push", async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Notifications');
  const toggle = settings(page).getByRole('button', { name: 'Turn In-app Notifications on or off' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect.poll(() => state.notificationPreferences.like.list).toBe(false);
  await expect.poll(() => state.notificationPreferences.follow.list).toBe(false);
  expect(state.notificationPreferences.like.push).toBe(true);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  // The page shows every kind as Off.
  await category(page, 'Notifications');
  await row(page, 'In-app Notifications').click();
  await expect(settings(page).locator('[data-setting="notify.like"]')).toContainText('Off');
  await page.getByRole('button', { name: 'Back to Notifications' }).click();
  await toggle.click();
  await expect.poll(() => state.notificationPreferences.like.list).toBe(true);
  await expect.poll(() => state.notificationPreferences.verified.list).toBe(true);
});

// Owner 2027-01-01: the same switch and › as In-app Notifications.
test("Push Notifications' switch turns every kind's push off and on at once, and keeps the in-app list", async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Notifications');
  const toggle = settings(page).getByRole('button', { name: 'Turn Push Notifications on or off' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  // (`chat` there is no longer used by Bluesky: the chats' are their own service's.)
  const { chat: _chat, ...before } = structuredClone(state.notificationPreferences);
  const chats = () => Object.values(state.chatNotificationPreferences).map((p: any) => p.push);
  await toggle.click();
  await expect.poll(chats).toEqual([false, false]);
  await expect.poll(() => Object.entries(state.notificationPreferences).filter(([kind, p]: any) => p.push && kind !== 'chat').map(([kind]) => kind)).toEqual([]);
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  for (const [kind, p] of Object.entries(before) as [string, any][]) expect(state.notificationPreferences[kind], kind).toEqual({ ...p, push: false });
  // One kind turned on again inside: the switch is on.
  await row(page, 'Push Notifications').click();
  await expect(settings(page).getByRole('button', { name: 'Likes', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await settings(page).getByRole('button', { name: 'Likes', exact: true }).click();
  await page.getByRole('button', { name: 'Back to Notifications' }).click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect.poll(() => state.notificationPreferences.like.push).toBe(false);
  await toggle.click();
  await expect.poll(() => Object.values(state.notificationPreferences).every((p: any) => p.push)).toBe(true);
  await expect.poll(chats).toEqual([true, true]);
  // One by one too.
  await row(page, 'Push Notifications').click();
  await settings(page).getByRole('button', { name: 'Message Requests', exact: true }).click();
  await expect.poll(chats).toEqual([true, false]);
});

test('Settings has no Demo Messages, swipe tutorial or second adult content switch', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  for (const name of ['Demo Messages', 'Show Swipe Tutorial Again', 'Show Adult Content']) {
    await expect(settings(page).getByRole('button', { name: new RegExp(`^${name}`) })).toHaveCount(0);
  }
  // Adult content is set in Content Filters.
  await category(page, 'Moderation');
  await row(page, 'Content Filters').click();
  await expect(settings(page).getByText(/adult content/i).first()).toBeVisible();
});

test('muted and blocked accounts, lists and post subscriptions can be undone', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);

  await category(page, 'Moderation');
  await row(page, 'Muted Accounts').click();
  await settings(page).getByRole('button', { name: 'Unmute bob.mock.test' }).click();
  await expect.poll(() => state.mutes.length).toBe(0);
  await expect(settings(page).getByText("You haven't muted anyone.")).toBeVisible();
  await page.goBack();

  await row(page, 'Blocked Accounts').click();
  await settings(page).getByRole('button', { name: 'Unblock carol.mock.test' }).click();
  await expect.poll(() => state.blocks.length).toBe(0);
  await page.goBack();

  await row(page, 'Moderation Lists').click();
  await settings(page).getByRole('button', { name: 'Unmute list Mock Spam List' }).click();
  await expect.poll(() => state.mutedLists.length).toBe(0);
  await page.goBack();

  await category(page, 'Notifications');
  await row(page, 'Post Subscriptions').click();
  await settings(page).getByRole('checkbox', { name: 'Replies too' }).click();
  await expect.poll(() => state.subscriptions[0]?.viewer.activitySubscription).toEqual({ post: true, reply: true });
  await settings(page).getByRole('button', { name: 'Unsubscribe from bob.mock.test' }).click();
  await expect.poll(() => state.subscriptions.length).toBe(0);
});

test('a moderation service can be added, configured and removed', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Moderation');
  await row(page, 'Moderation Services').click();
  await expect(settings(page).getByText('Bluesky Moderation Service')).toBeVisible();

  await page.getByRole('textbox', { name: 'Moderation service to add' }).fill('mod.mock.test');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect.poll(() => pref(state, 'labelersPref')?.labelers).toEqual([{ did: MOCK_LABELER_DID }]);
  await expect(settings(page).getByText('Mock Moderation')).toBeVisible();

  await settings(page).getByRole('button', { name: 'Labels of mod.mock.test' }).click();
  await settings(page).getByRole('radiogroup', { name: 'Spoilers' }).getByRole('radio', { name: 'Hide' }).click();
  await expect.poll(() => state.preferences.find((p) => p.$type === 'app.bsky.actor.defs#contentLabelPref' && p.labelerDid === MOCK_LABELER_DID)?.visibility).toBe('hide');

  await settings(page).getByRole('button', { name: 'Remove mod.mock.test' }).click();
  await expect.poll(() => pref(state, 'labelersPref')?.labelers ?? []).toEqual([]);
});

test('interests, birthday and two-factor sign-in are saved', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);

  await category(page, 'Feeds');
  await row(page, 'Interests').click();
  await settings(page).getByRole('checkbox', { name: 'Photography' }).click();
  await settings(page).getByRole('checkbox', { name: 'Music' }).click();
  await expect.poll(() => pref(state, 'interestsPref')?.tags).toEqual(['photography', 'music']);
  await page.goBack();

  await category(page, 'Account');
  await row(page, 'Birthday').click();
  await settings(page).getByRole('textbox', { name: 'Birthday' }).fill('1990-05-20');
  await settings(page).getByRole('button', { name: 'Save' }).click();
  await expect.poll(() => pref(state, 'personalDetailsPref')?.birthDate).toContain('1990-05-20');
  await page.goBack();

  await row(page, 'Two-Factor Authentication').click();
  await row(page, 'Email Code at Sign-in').click();
  await page.getByRole('textbox', { name: 'Code from the email' }).fill('ABCDE-12345');
  await settings(page).getByRole('button', { name: 'Turn on' }).click();
  await expect.poll(() => state.emailAuthFactor).toBe(true);
  await expect(row(page, 'Email Code at Sign-in')).toHaveAttribute('aria-pressed', 'true');
});

test('device settings: languages, autoplay and haptics are remembered', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await category(page, 'Display');
  await row(page, 'Languages').click();
  await settings(page).getByRole('radiogroup', { name: 'Post language' }).getByRole('radio', { name: 'Español' }).click();
  await settings(page).getByRole('group', { name: 'Content languages' }).getByRole('checkbox', { name: 'English' }).click();
  await page.goBack();
  await expect(row(page, 'Languages')).toContainText('English · posts in Español');
  await row(page, 'Autoplay Videos').click();
  await row(page, 'Haptic Feedback').click();

  // Feeds get the chosen languages.
  const feed = page.waitForRequest((r) => /feed\.(getTimeline|getFeed)\b/.test(r.url()));
  // A fresh start: a reload of the same tab would show the saved feed without asking again. The feed, coming again in the new
  // languages, could write its place once more between this and the reload.
  await page.evaluate(() => {
    sessionStorage.clear();
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) { if (this !== sessionStorage) set.call(this, key, value); };
  });
  await page.goto('/'); // (a reload would open Settings again)
  expect((await feed).headers()['accept-language']).toBe('en');
  await openSettings(page);
  await category(page, 'Display');
  await expect(row(page, 'Autoplay Videos')).toHaveAttribute('aria-pressed', 'false');
  await expect(row(page, 'Haptic Feedback')).toHaveAttribute('aria-pressed', 'false');
});

test('Export My Data downloads the account repository', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  const download = page.waitForEvent('download');
  await category(page, 'Account');
  await row(page, 'Export My Data').click();
  expect((await download).suggestedFilename()).toMatch(/^bluesky-alice\.mock\.test-.*\.car$/);
});

test('a muted word can expire and skip people I follow', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  await category(page, 'Moderation');
  await row(page, 'Muted Words').click();
  await page.getByRole('textbox', { name: 'Word to mute' }).fill('spoiler');
  await page.getByText('Not from people I follow').click();
  await settings(page).getByRole('radiogroup', { name: 'Mute for' }).getByRole('radio', { name: '7 days' }).click();
  await page.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect.poll(() => pref(state, 'mutedWordsPref')?.items?.[0]).toMatchObject({ value: 'spoiler', actorTarget: 'exclude-following' });
  const expires = new Date(pref(state, 'mutedWordsPref').items[0].expiresAt).getTime();
  expect(Math.round((expires - NOW.getTime()) / 86_400_000)).toBe(7);
  await expect(settings(page).getByText('not from people you follow')).toBeVisible();
});

test('coming back from a settings page keeps the list where it was', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 460 });
  await openApp(page);
  await openSettings(page);
  const scroller = settings(page).locator('.overflow-y-auto').first();
  await category(page, 'Moderation');
  await row(page, 'Moderation Lists').scrollIntoViewIfNeeded();
  await scroller.evaluate((el) => { el.scrollTop += 120; });
  expect(await scroller.evaluate((el) => el.scrollTop)).toBeGreaterThan(80);
  // Where the list is at each tap (Playwright may move it a little before tapping).
  await scroller.evaluate((el) => el.addEventListener('click', () => { el.dataset.tappedAt = String(el.scrollTop); }, true));
  const away = () => scroller.evaluate((el) => Math.abs(el.scrollTop - Number(el.dataset.tappedAt)));

  await row(page, 'Moderation Lists').click();
  await expect(settings(page).getByRole('heading', { name: 'Moderation Lists' })).toBeVisible();
  await expect.poll(() => scroller.evaluate((el) => el.scrollTop)).toBe(0);
  await page.goBack();
  await expect(settings(page).getByRole('heading', { name: 'Moderation' })).toBeVisible();
  await expect.poll(away).toBeLessThanOrEqual(1);

  // Same with the arrow in the header.
  await row(page, 'Muted Accounts').click();
  await page.getByRole('button', { name: 'Back to Moderation' }).click();
  await expect.poll(away).toBeLessThanOrEqual(1);
});

const postMenu = (page: Page) => page.getByRole('dialog', { name: 'Post options' });
const deviceSettings = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('skyreels_device_settings:' + localStorage.getItem('SKYREELS_ACTIVE_DID')) ?? '{}'));

test('a post hidden from its menu comes back in the feed after "Unhide"', async ({ page }) => {
  const state = await openApp(page);
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  await page.getByRole('button', { name: 'More options' }).first().click();
  await page.getByRole('button', { name: 'Hide', exact: true }).click();
  await expect(feed).not.toContainText('A portrait photo with a caption');
  await page.waitForTimeout(1800);
  await openSettings(page);
  await category(page, 'Moderation');
  await row(page, 'Hidden Posts').click();
  await settings(page).getByRole('button', { name: 'Unhide' }).click();
  await expect.poll(() => pref(state, 'hiddenPostsPref')?.items?.length ?? 0).toBe(0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(feed).toContainText('A portrait photo with a caption');
});

test('the post menu adapts to the post: someone else\'s photo', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'More options' }).first().click();
  const menu = postMenu(page);
  await expect(menu.getByRole('button', { name: 'Full screen' })).toBeVisible();
  await expect(menu.getByRole('radiogroup', { name: 'After 6 seconds' })).toBeVisible();
  await expect(menu.getByRole('radiogroup', { name: 'Picture' })).toBeVisible();
  // Video-only controls are not offered for a photo.
  await expect(menu.getByRole('radiogroup', { name: 'Playback speed' })).toHaveCount(0);
  await expect(menu.getByRole('radiogroup', { name: 'Quality' })).toHaveCount(0);
  await expect(menu.getByRole('radiogroup', { name: 'When it ends' })).toHaveCount(0);
  await expect(menu.getByRole('button', { name: 'Block @bob.mock.test' })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Mute this thread' })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Delete post' })).toHaveCount(0);
  await expect(menu.getByRole('button', { name: 'Pin to profile' })).toHaveCount(0);
});

test('the post menu adapts to the post: my own post', async ({ page }) => {
  await openApp(page);
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  await feed.evaluate((el) => el.scrollTo({ top: el.clientHeight }));
  await expect(page.getByText('A landscape photo.').first()).toBeInViewport();
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'More options' }).nth(1).click();
  const menu = postMenu(page);
  await expect(menu.getByRole('button', { name: 'Pin to profile' })).toBeVisible();
  await expect(menu.getByRole('button', { name: 'Delete post' })).toBeVisible();
  await expect(menu.getByRole('button', { name: /^Block/ })).toHaveCount(0);
  await expect(menu.getByRole('button', { name: /^Report/ })).toHaveCount(0);
});

test('playback choices in the post menu are remembered on this device', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'More options' }).first().click();
  const menu = postMenu(page);
  await menu.getByRole('radio', { name: 'Fit' }).click();
  await menu.getByRole('radio', { name: 'Next' }).click();
  await expect.poll(() => deviceSettings(page)).toMatchObject({ videoFit: 'contain', autoScroll: true });
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.getByRole('button', { name: 'More options' }).first().click();
  await expect(postMenu(page).getByRole('radio', { name: 'Next' })).toHaveAttribute('aria-checked', 'true');
  await expect(postMenu(page).getByRole('radio', { name: 'Fit' })).toHaveAttribute('aria-checked', 'true');
});

test('mute thread, mute and block from a post menu are sent to Bluesky', async ({ page }) => {
  const state = await openApp(page);
  const open = async () => {
    await page.getByRole('button', { name: 'More options' }).first().click();
    await page.waitForTimeout(500);
  };
  await open();
  await postMenu(page).getByRole('button', { name: 'Mute this thread' }).click();
  await expect.poll(() => wrote(state, 'app.bsky.graph.muteThread').map((w) => w.body.root)).toEqual([expect.stringContaining('/app.bsky.feed.post/portrait')]);
  await expect(page.getByText('Thread muted')).toBeVisible();
  // A muted thread leaves the feed until the next reload.
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await open();
  await postMenu(page).getByRole('button', { name: 'Block @bob.mock.test' }).click();
  await expect.poll(() => wrote(state, 'com.atproto.repo.createRecord').map((w) => [w.body.collection, w.body.record.subject])).toEqual([['app.bsky.graph.block', 'did:plc:testuser2']]);
  await expect(page.getByText('@bob.mock.test blocked')).toBeVisible();
});

test('muting someone from a post menu takes all their posts off the feed at once', async ({ page }) => {
  const state = await openApp(page);
  const feed = page.locator('div.overflow-y-scroll.snap-y').first();
  await expect(feed.getByText('A gallery with three images.')).toHaveCount(1);
  await page.getByRole('button', { name: 'More options' }).first().click();
  await page.waitForTimeout(500);
  await postMenu(page).getByRole('button', { name: 'Mute @bob.mock.test' }).click();
  await expect.poll(() => wrote(state, 'app.bsky.graph.muteActor').map((w) => w.body.actor)).toEqual(['did:plc:testuser2']);
  await expect(page.getByText('@bob.mock.test muted')).toBeVisible();
  // Bob's other post, already loaded, leaves too.
  await expect(feed.getByText('A gallery with three images.')).toHaveCount(0);
  await expect(feed.getByText('A landscape photo.').first()).toBeVisible();
  await expect(postMenu(page)).toHaveCount(0);
});

test('full screen from the post menu works like holding a finger on the post, and auto scroll keeps going', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'More options' }).first().click();
  await postMenu(page).getByRole('radio', { name: 'Next' }).click();
  await postMenu(page).getByRole('button', { name: 'Full screen' }).click();
  await expect(postMenu(page)).toHaveCount(0);
  // Focus mode: the dock hides (it keeps its size, docs/specs/navigation.md); no browser full screen.
  await expect(page.locator('div[class*="z-[66]"]').first()).toHaveAttribute('data-hidden', /.*/);
  expect(await page.evaluate(() => !!document.fullscreenElement)).toBe(false);
  // The photo moves on by itself after 6 seconds, also in full screen.
  await expect(page.getByText('A landscape photo.').first()).toBeInViewport({ timeout: 9000 });
  await expect(page.locator('div[class*="z-[66]"]').first()).toHaveAttribute('data-hidden', /.*/);
});

test('"Show more / less like this" answers with a face at the top, then the menu closes', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'More options' }).first().click();
  await postMenu(page).getByRole('button', { name: 'Show more like this' }).click();
  await expect(page.getByRole('status').filter({ hasText: "We'll show more like this" })).toBeAttached();
  await expect(page.locator('[data-feedback-face="more"] svg')).toBeVisible();
  await expect(postMenu(page)).toHaveCount(0, { timeout: 3000 });
});

test('a birthday survives the app being reloaded (dates kept in the saved cache)', async ({ page }) => {
  const { state } = await mockBluesky(page, { runningClock: true });
  state.preferences.push({ $type: 'app.bsky.actor.defs#personalDetailsPref', birthDate: '1990-05-20T00:00:00.000Z' });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(1500); // let the cache be saved on the device
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await expect(page.getByText('Something went wrong')).toHaveCount(0);
  await openSettings(page);
  await category(page, 'Account');
  await expect(row(page, 'Birthday')).toContainText('1990');
});

test('the video behind Settings stays paused while it is open, and plays again when it closes', async ({ page }) => {
  await openApp(page);
  const post = page.locator('[data-active]');
  await expect(post).not.toHaveAttribute('data-paused');
  const settingsGone = () => expect(page.getByPlaceholder('Search preferences...')).not.toBeInViewport();

  // Escape and the X close it and the video plays again.
  for (const close of [() => page.keyboard.press('Escape'), () => settings(page).getByRole('button', { name: 'Close', exact: true }).click()]) {
    await openSettings(page); // the side menu closing on the way must not resume the video
    await expect(post).toHaveAttribute('data-paused', 'true');
    await close();
    await settingsGone();
    await expect(post).not.toHaveAttribute('data-paused');
  }

  // Back returns to the side menu it was opened from: still paused until the menu closes too.
  await openSettings(page);
  await expect(post).toHaveAttribute('data-paused', 'true');
  await page.goBack();
  await settingsGone();
  await expect(page.getByRole('button', { name: /Close menu/i })).toBeVisible();
  await expect(post).toHaveAttribute('data-paused', 'true');
  await page.goBack();
  await expect(post).not.toHaveAttribute('data-paused');
});

// Owner 2026-12-29: the Android app follows the phone's own size of letters; this one is on top of it.
test('App Text Size: the slider shows a sample, changes every letter on letting go and is remembered', async ({ page }) => {
  await openApp(page);
  const caption = page.getByText('A portrait photo with a caption').first();
  const size = () => caption.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  const before = await size();
  await openSettings(page);
  await category(page, 'Display');
  await row(page, 'App Text Size').click();
  const slider = settings(page).getByRole('slider', { name: 'App text size' });
  await expect(slider).toHaveValue('100');
  await page.waitForTimeout(700); // the page comes in from below
  const box = (await slider.boundingBox())!;
  const sample = settings(page).locator('[data-text-scale-sample] span').first();
  const cdp = await page.context().newCDPSession(page);
  const finger = (type: 'touchStart' | 'touchMove' | 'touchEnd', part?: number) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: part === undefined ? [] : [{ x: box.x + box.width * part, y: box.y + box.height / 2 }] });
  await finger('touchStart', 0.4);
  for (const part of [0.5, 0.6, 0.75, 0.9, 0.99]) { await finger('touchMove', part); await page.waitForTimeout(30); }
  // Only the sample until letting go: the slider stays under the finger.
  await expect(sample).toHaveCSS('font-size', '18.2px');
  expect(await size()).toBe(before);
  await finger('touchEnd');
  await expect.poll(size).toBeCloseTo(before * 1.3, 1);
  await page.goto('/'); // (a reload would open Settings again)
  await expect.poll(size).toBeCloseTo(before * 1.3, 1);
  await openSettings(page);
  await category(page, 'Display');
  await row(page, 'App Text Size').click();
  await settings(page).getByRole('button', { name: 'Back to 100 %' }).click();
  await expect.poll(size).toBe(before);
});

// Design "A" (owner 2026-12-31, docs/history/design/settings/order-1.png): every option in one category.
const ORDER: Record<string, string[]> = {
  account: ['handle', 'email', 'birthday', 'password', 'twoFactor', 'appPasswords', 'export', 'chatData', 'deactivate', 'delete'],
  feeds: ['home.hideReplies', 'home.hideRepliesByUnfollowed', 'replyLikes', 'home.hideReposts', 'home.hideQuotePosts', 'hideTextOnly', 'hideLive', 'interests', 'manageFeeds'],
  display: ['textScale', 'textPosts', 'languages', 'autoplay', 'threadSort', 'showViews', 'hideBadges', 'haptics'],
  notifications: ['inApp', 'push', 'subscriptions'],
  privacy: ['replyAudience', 'allowQuotes', 'chat.allowIncoming', 'chat.allowGroupInvites', 'allowSubscriptions', 'loggedOut', 'hideFromAlgorithms'],
  moderation: ['labels', 'labelers', 'mutedWords', 'hiddenPosts', 'mutedAccounts', 'blockedAccounts', 'modLists'],
};
const ids = (page: Page, inside: string) => page.locator(`${inside} [data-setting]`).evaluateAll((all) => all.map((el) => el.getAttribute('data-setting')));

test('the first page fits: me, six categories, Network Status, About and Log Out; every option is in its category', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  await expect(page.locator('[data-settings-me]')).toContainText('@alice.mock.test');
  expect(await ids(page, '[data-settings-page]')).toEqual([...Object.keys(ORDER).map((id) => `category.${id}`), 'network', 'appState']);
  await expect(settings(page).getByRole('button', { name: 'Log Out' })).toBeInViewport({ ratio: 1 });
  for (const [id, options] of Object.entries(ORDER)) {
    await page.locator(`[data-setting="category.${id}"] button`).click();
    expect(await ids(page, '[data-settings-page]')).toEqual(options);
    await page.goBack();
  }
  await row(page, 'About This App').click();
  await expect(page.locator('[data-app-version]')).toContainText(/\d+\.\d+/);
  await expect(page.locator('[data-drawing-speed]')).toBeVisible();
  await page.goBack();
  await page.locator('[data-settings-me]').click();
  await expect(page.getByRole('button', { name: /^save$/i }).first()).toBeInViewport();
});

test('the search finds in every category, by the old names too; changed right there, and back returns to what was found', async ({ page }) => {
  const state = await openApp(page);
  await openSettings(page);
  const search = page.getByPlaceholder('Search preferences...');
  const found = () => page.locator('[data-settings-found]').evaluateAll((all) => all.map((el) => el.getAttribute('data-settings-found')));
  await search.fill('repl');
  expect(await found()).toEqual(['Feeds', 'Display', 'Notifications', 'Privacy', 'In-app Notifications']);
  await row(page, 'Hide Replies').first().click();
  await expect.poll(() => state.preferences.find((p) => p.$type === 'app.bsky.actor.defs#feedViewPref' && p.feed === 'home')?.hideReplies).toBe(true);
  await search.fill('allow dms');
  await expect(row(page, 'Send You Messages')).toBeVisible();
  await search.fill('birth');
  await row(page, 'Birthday').click();
  await expect(settings(page).getByRole('textbox', { name: 'Birthday' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to settings' }).click();
  await expect(search).toHaveValue('birth');
  await expect(row(page, 'Birthday')).toBeVisible();
  await search.fill('zzz');
  await expect(settings(page).getByText('No matching settings')).toBeVisible();
});

test('big screens: the categories stay at the left, what they hold at the right; as a side column it is the phone\'s', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 730 });
  await openApp(page);
  await page.locator('[data-sidebar]').getByRole('button', { name: 'Settings' }).click();
  await page.waitForTimeout(600);
  const left = page.locator('[data-settings-categories]'), right = page.locator('[data-settings-page]');
  // The window's only name (owner 2027-01-01): "Settings", or the page's inside a category, with its back arrow at the left.
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  const title = dialog.getByRole('heading', { level: 2 }), back = dialog.getByRole('button', { name: /^Back to / });
  const current = left.locator('[aria-current="page"]');
  // The category is marked at the left and not named again; a page inside it is, in the header.
  await expect(right).toHaveAttribute('aria-label', 'Account');
  await expect(current).toContainText('Account');
  await expect(title).toHaveText('Settings');
  await expect(back).toHaveCount(0);
  await expect(left.getByRole('button', { name: 'Log Out' })).toBeInViewport({ ratio: 1 });
  await left.getByRole('button', { name: /^Moderation/ }).click();
  await expect(right).toHaveAttribute('aria-label', 'Moderation');
  await expect(current).toContainText('Moderation');
  await right.getByRole('button', { name: /^Muted Words/ }).click();
  await expect(title).toHaveText('Muted Words & Tags');
  const xOf = async (l: ReturnType<Page['locator']>) => (await l.boundingBox())!;
  const side = await xOf(dialog.locator('[data-side-mode]')), arrow = await xOf(back), name = await xOf(title);
  expect(arrow.x).toBeGreaterThan(side.x + side.width);
  expect(name.x).toBeGreaterThan(arrow.x + arrow.width);
  await expect(current).toContainText('Moderation');
  await page.goBack();
  await expect(right).toHaveAttribute('aria-label', 'Moderation');
  await expect(title).toHaveText('Settings');
  // Searching from any page: what is found takes the right side.
  await left.getByRole('button', { name: /^About This App/ }).click();
  await expect(right).toHaveAttribute('aria-label', 'About This App');
  await left.getByPlaceholder('Search preferences...').fill('autoplay');
  await expect(right.getByRole('button', { name: /^Autoplay Videos/ })).toBeVisible();
  await expect(title).toHaveText('Settings');
  await left.getByRole('button', { name: /^Feeds/ }).click();
  await expect(right).toHaveAttribute('aria-label', 'Feeds');
  await expect(left.getByPlaceholder('Search preferences...')).toHaveValue('');
  // Going between categories leaves no steps: back closes Settings.
  await page.goBack();
  await expect(left).toHaveCount(0);

  await page.locator('[data-sidebar]').getByRole('button', { name: 'Settings' }).click();
  await page.waitForTimeout(600);
  await page.getByRole('dialog', { name: 'Settings' }).locator('[data-side-mode]').click();
  const column = page.locator('[data-side-panel="settings"]');
  await expect(left).toHaveCount(0);
  await column.getByRole('button', { name: /^Privacy/ }).click();
  await expect(column.getByRole('heading', { name: 'Privacy' })).toBeVisible();
  await column.getByRole('button', { name: 'Back to settings' }).click();
  await expect(column.getByRole('button', { name: /^Privacy/ })).toBeVisible();
});

// Owner 2026-12-31: my card says it only with its arrow; from the floating window, Edit Profile opens over Settings.
test('big screens: Edit Profile opens over Settings, which is there again after Cancel, back, Escape or Save', async ({ page }) => {
  await page.setViewportSize({ width: 1536, height: 730 });
  await openApp(page);
  const windows = page.locator('[data-settings-categories]'), me = page.locator('[data-settings-me]');
  const save = page.getByRole('button', { name: /^save$/i }).first();
  await page.locator('[data-sidebar]').getByRole('button', { name: 'Settings' }).click();
  await windows.getByRole('button', { name: /^Privacy/ }).click();
  await expect(me).not.toContainText('Edit');
  for (const close of [() => page.getByRole('button', { name: 'Cancel', exact: true }).click(), () => page.goBack(), () => page.keyboard.press('Escape'), () => save.click()]) {
    await me.click();
    await expect(save).toBeInViewport();
    await page.waitForTimeout(500);
    // On top of everything: a real tap reaches it.
    await save.click({ trial: true });
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/edit.png` });
    await close();
    await expect(save).toHaveCount(0);
    await expect(windows).toBeInViewport();
    // Where it was.
    await expect(windows.locator('[aria-current="page"]')).toContainText('Privacy');
  }
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/priv.png` });
  await page.keyboard.press('Escape');
  await expect(windows).toHaveCount(0);
});

// Owner 2027-01-01: the floating window's header is as low as My feeds', and every small title is the blue icon with capitals.
test('Settings\' header is as low as My feeds\' on a big screen; every title looks the same and none repeats the header', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  for (const name of ['Account', 'Feeds', 'Display', 'Notifications', 'Privacy', 'Moderation']) {
    await category(page, name);
    const pages = await settings(page).locator('[data-settings-page] [data-setting] > button:not([aria-pressed]):not([aria-expanded])').evaluateAll((all) => all.map((b) => b.parentElement!.getAttribute('data-setting')!));
    for (const id of ['', ...pages.filter((id) => !['exportData', 'manageFeeds', 'subscriptionsWeb'].includes(id))]) {
      if (id) await page.locator(`[data-settings-page] [data-setting="${id}"] > button`).first().click();
      const dialog = page.locator('[data-side-sheet]:has([data-settings-page])');
      const header = (await dialog.getByRole('heading', { level: 2 }).innerText()).toLowerCase();
      if (id && header === name.toLowerCase()) continue; // not a page
      const titles = await dialog.locator('[data-settings-page] h3').evaluateAll((all) => all.map((h) => [h.textContent!.toLowerCase(), !!h.closest('[data-settings-title]')?.querySelector('svg')] as const));
      for (const [title, styled] of titles) { expect(styled, `${id} ${title}`).toBe(true); expect(title).not.toBe(header); }
      if (id) await page.goBack();
    }
  }
  await settings(page).getByRole('button', { name: 'Close', exact: true }).click();
  await page.setViewportSize({ width: 1536, height: 860 });
  const line = async (sheet: ReturnType<Page['locator']>) => {
    await page.waitForTimeout(600);
    const box = (await sheet.boundingBox())!, x = (await sheet.getByRole('button', { name: 'Close', exact: true }).boundingBox())!;
    return x.y + x.height / 2 - box.y;
  };
  await page.locator('[data-sidebar]').getByRole('button', { name: 'My feeds' }).click();
  const feeds = await line(page.locator('[data-my-feeds]'));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await page.locator('[data-sidebar]').getByRole('button', { name: 'Settings' }).click();
  expect(Math.abs(await line(page.locator('[data-side-sheet]:has([data-settings-page])')) - feeds)).toBeLessThan(1.5);
});

test('on a phone, Settings\' header is as low as My feeds\', on the first page and inside; the search is under it', async ({ page }) => {
  await openApp(page);
  await openSettings(page);
  const header = async () => (await page.locator('[data-settings-header]').boundingBox())!;
  expect((await header()).height).toBeLessThan(62);
  const search = (await page.getByPlaceholder('Search preferences...').boundingBox())!;
  const top = await header();
  expect(search.y).toBeGreaterThan(top.y + top.height);
  await category(page, 'Display');
  expect((await header()).height).toBeLessThan(62);
  // Every choice of Text Posts Style says it by itself: no line under it.
  await row(page, 'Text Posts Style').click();
  await expect(page.getByRole('listbox')).toHaveCount(4);
  await expect(page.locator('[data-settings-page]')).not.toContainText(/As big as fits|The style’s own|Lines start at|for contrast/);
});
