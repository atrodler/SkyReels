import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, BOB } from './mockBluesky';

// The phone's notifications in the Android app, also with it closed (docs/specs/navigation.md, *Alerts on the phone*). The phone's
// side (AlertsPlugin.java) is a stand-in that writes down what it is asked and can ask the page for news.

const BRIDGE = readFileSync(path.resolve(import.meta.dirname, '../node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js'), 'utf8');
const SINCE = `skyreels_alerts_since:${ALICE.did}`;
const EARLIER = '2026-01-15T11:00:00.000Z';
const CID = 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a';
const person = (n: number, name: string, following = false) => ({ did: `did:plc:alert${n}`, handle: `${name.toLowerCase()}.mock.test`, displayName: name, avatar: `https://img.mock.test/${name}.jpg`, labels: [], viewer: following ? { following: `at://${ALICE.did}/app.bsky.graph.follow/1` } : {} });
const ANA = person(1, 'Ana', true), LEO = person(2, 'Leo'), MIA = person(3, 'Mia');
const MINE = `at://${ALICE.did}/app.bsky.feed.post/portrait`;
const notif = (id: string, author: any, reason: string, minute: number, more: any = {}) => ({
  uri: `at://${author.did}/app.bsky.feed.${reason === 'reply' ? 'post' : reason}/${id}`, cid: CID, author, reason, isRead: false, labels: [], indexedAt: `2026-01-15T11:${String(minute).padStart(2, '0')}:00.000Z`,
  record: { createdAt: EARLIER }, ...more,
});
const like = (id: string, author: any, minute: number, more: any = {}) => notif(id, author, 'like', minute, { reasonSubject: MINE, record: { subject: { uri: MINE, cid: CID }, createdAt: EARLIER }, ...more });
const reply = (id: string, author: any, minute: number, text: string) => notif(id, author, 'reply', minute, { reasonSubject: MINE, record: { $type: 'app.bsky.feed.post', text, createdAt: EARLIER, reply: { parent: { uri: MINE, cid: CID }, root: { uri: MINE, cid: CID } } } });
const convo = (id: string, from: any, text: string, more: any = {}) => ({
  id, rev: '1', muted: false, status: 'accepted', unreadCount: 1, members: [ALICE, from],
  lastMessage: { $type: 'chat.bsky.convo.defs#messageView', id: `m${id}`, rev: '1', text, sender: { did: from.did }, sentAt: '2026-01-15T11:40:00.000Z' }, ...more,
});

const HEADERS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' };
const answer = (page: Page, method: string, body: () => unknown, status = 200) => page.route(new RegExp(`${method.replaceAll('.', '\\.')}\\b`), (r) =>
  r.fulfill(r.request().method() === 'OPTIONS' ? { status: 204, headers: HEADERS } : { status, headers: HEADERS, contentType: 'application/json', body: JSON.stringify(body()) }));
const news = async (page: Page, notifications: any[], convos: any[] = []) => {
  await answer(page, 'app.bsky.notification.listNotifications', () => ({ notifications }));
  await answer(page, 'chat.bsky.convo.listConvos', () => ({ convos }));
};

/** alerts.html as the phone opens it, with the app closed: its answer. */
const look = async (page: Page, since: string | null = EARLIER) => {
  await page.addInitScript(([key, value]) => {
    if (value && !sessionStorage.getItem('since')) { sessionStorage.setItem('since', '1'); localStorage.setItem(key, JSON.stringify({ notifications: value, messages: value })); }
    const w = window as any;
    w.SkyReelsAlerts = { done: (alerts: string) => { w.told = JSON.parse(alerts); } };
  }, [SINCE, since] as const);
  await page.goto('/alerts.html');
  return told(page);
};
const told = async (page: Page): Promise<any[]> => { await page.waitForFunction(() => (window as any).told); return page.evaluate(() => (window as any).told); };

test('with the app closed: what arrived is told once, several likes of a post together', async ({ page }) => {
  await mockBluesky(page);
  await news(page, [like('l3', MIA, 50), reply('r1', ANA, 45, 'What a place!'), like('l2', LEO, 30), like('l1', ANA, 5), notif('f1', LEO, 'follow', 20), like('old', BOB, 4, { isRead: true })],
    [convo('c1', ANA, 'Are you there?'), convo('c2', LEO, 'Hi', { muted: true })]);
  const alerts = await look(page);
  expect(alerts.map((a) => a.title)).toEqual(['Mia and 2 others liked your post', 'Ana replied to you', 'Leo followed you', 'Ana']);
  expect(alerts.map((a) => a.channel)).toEqual(['activity', 'talk', 'activity', 'messages']);
  expect(alerts[1]).toMatchObject({ body: 'What a place!', picture: ANA.avatar, opens: { did: ALICE.did, path: `/profile/${ANA.did}/post/r1`, notification: `at://${ANA.did}/app.bsky.feed.post/r1` } });
  expect(alerts[2].opens.path).toBe('/profile/leo.mock.test');
  expect(alerts[3]).toMatchObject({ body: 'Are you there?', tag: 'chat:c1', opens: { path: '/messages', chatWith: ANA.did } });
  // Nothing new: nothing is told again. It draws nothing.
  await page.reload();
  expect(await told(page)).toEqual([]);
  expect(await page.locator('body').innerText()).toBe('');
});

test('only the kinds of Push Notifications, from whom they say, and not what the account mutes', async ({ page }) => {
  const state = await mockBluesky(page).then((m) => m.state);
  state.notificationPreferences.like.push = false;
  state.notificationPreferences.follow = { include: 'follows', list: true, push: true };
  state.preferences.push({ $type: 'app.bsky.actor.defs#mutedWordsPref', items: [{ id: '1', value: 'spoiler', targets: ['content'], actorTarget: 'all' }] });
  await news(page, [like('l1', ANA, 50), notif('f1', LEO, 'follow', 40), notif('f2', ANA, 'follow', 35), reply('r1', LEO, 30, 'A spoiler for you'), reply('r2', LEO, 29, 'Nice')],
    [convo('c1', MIA, 'Hello', { status: 'request' })]);
  // Message requests are off in the pretend account.
  expect((await look(page)).map((a) => a.title)).toEqual(['Ana followed you', 'Leo replied to you']);
});

test('the chats that can\'t be read leave the rest; the first time nothing old is told; nor without an account', async ({ page, context }) => {
  await mockBluesky(page);
  await news(page, [notif('f1', LEO, 'follow', 20)]);
  await answer(page, 'chat.bsky.convo.listConvos', () => ({ error: 'InvalidToken' }), 400);
  expect((await look(page)).map((a) => a.title)).toEqual(['Leo followed you']);

  const first = await context.newPage();
  await first.addInitScript((key) => { if (!sessionStorage.getItem('first')) { sessionStorage.setItem('first', '1'); localStorage.removeItem(key); } }, SINCE);
  await mockBluesky(first);
  await news(first, [notif('f1', LEO, 'follow', 20)]);
  expect(await look(first, null)).toEqual([]);
  expect(await first.evaluate((key) => localStorage.getItem(key), SINCE)).toContain('2026-01-15T12:00');

  const guest = await context.newPage();
  await mockBluesky(guest, { accounts: [] });
  expect(await look(guest, null)).toEqual([]);
});

/** The app on a phone whose side answers; `phone.allows` = Android's own answer to the question. */
const openOnPhone = async (page: Page, { on = false, allows = true } = {}) => {
  await page.addInitScript(({ on, allows }) => {
    const w = window as any;
    w.asked = [];
    w.phone = { on, allows };
    const bridge: any = {
      postMessage: (text: string) => {
        const call = JSON.parse(text);
        if (!call.pluginId) return;
        const say = (data: object, more: object = {}) => setTimeout(() => bridge.onmessage?.({ data: JSON.stringify({ callbackId: call.callbackId, pluginId: call.pluginId, methodName: call.methodName, success: true, data, ...more }) }));
        if (call.methodName === 'addListener') { if (call.pluginId === 'Alerts') w.phone[call.options.eventName] = (data: object) => say(data, { save: true }); return; }
        if (call.pluginId !== 'Alerts') { say({}); return; }
        w.asked.push([call.methodName, call.options]);
        if (call.methodName === 'setOn') w.phone.on = call.options.on && w.phone.allows;
        say({ on: w.phone.on });
      },
    };
    w.androidBridge = bridge;
    const methods = (names: string[]) => names.map((name) => ({ name, rtype: 'promise' }));
    w.Capacitor = { PluginHeaders: [
      { name: 'SplashScreen', methods: methods(['show', 'hide']) },
      { name: 'StatusBar', methods: methods(['setStyle', 'setBackgroundColor', 'setOverlaysWebView']) },
      { name: 'App', methods: [...methods(['exitApp', 'removeListener', 'getLaunchUrl']), { name: 'addListener', rtype: 'callback' }] },
      { name: 'Haptics', methods: methods(['impact']) },
      { name: 'Alerts', methods: [...methods(['status', 'setOn', 'clear', 'done', 'removeListener']), { name: 'addListener', rtype: 'callback' }] },
    ] };
  }, { on, allows });
  await page.addInitScript({ content: BRIDGE });
  const { state } = await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForFunction(() => (window as any).phone.opened && (window as any).phone.check);
  return state;
};
const asked = (page: Page, method: string): Promise<any[]> => page.evaluate((m) => (window as any).asked.filter(([name]: [string]) => name === m).map(([, options]: [string, any]) => options), method);
const tap = (page: Page, target: object) => page.evaluate((t) => (window as any).phone.opened({ target: JSON.stringify(t) }), target);
const openNotificationSettings = async (page: Page) => {
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.getByText('Settings', { exact: true }).first().click();
  await page.getByRole('dialog', { name: 'Settings' }).getByRole('button', { name: /^Notifications/ }).click();
  return page.locator('[data-setting="phoneAlerts"]');
};

test('the switch in Settings turns them on and off, and says so when the phone refuses', async ({ page }) => {
  await openOnPhone(page, { allows: false });
  const row = await openNotificationSettings(page);
  const toggle = row.getByRole('button', { name: 'Alerts on This Phone' });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(page.getByText('Allow notifications for SkyReels in your phone\'s settings')).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await page.evaluate(() => { (window as any).phone.allows = true; });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  // What there is now has been seen.
  expect(await page.evaluate((key) => localStorage.getItem(key), SINCE)).toContain('2026-01-15T12:00');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  expect((await asked(page, 'setOn')).map((o) => o.on)).toEqual([true, true, false]);
});

test('behind other apps, the app itself looks for news when the phone asks', async ({ page }) => {
  await openOnPhone(page, { on: true });
  await news(page, [reply('r1', ANA, 45, 'What a place!')]);
  await page.evaluate(([key, at]) => { localStorage.setItem(key, JSON.stringify({ notifications: at, messages: at })); (window as any).phone.check({}); }, [SINCE, EARLIER]);
  await expect.poll(async () => JSON.parse((await asked(page, 'done'))[0]?.alerts ?? '[]').map((a: any) => a.title)).toEqual(['Ana replied to you']);
});

test('a tap on an alert opens its post, a person or their chat; one of another account opens nothing', async ({ page }) => {
  await openOnPhone(page, { on: true });
  await tap(page, { did: 'did:plc:other', path: '/settings' });
  await tap(page, { did: ALICE.did, path: `/profile/${BOB.did}` });
  await expect(page.getByRole('button', { name: 'Message', exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Settings' })).toHaveCount(0);
  await tap(page, { did: ALICE.did, path: '/messages', chatWith: BOB.did });
  await expect(page.getByPlaceholder(/message/i).filter({ visible: true }).first()).toBeVisible();
});

test('what is seen in the app leaves the phone\'s list', async ({ page }) => {
  await openOnPhone(page, { on: true });
  await page.getByRole('button', { name: 'Open notifications' }).click();
  await expect.poll(async () => (await asked(page, 'clear')).flatMap((o) => o.tags)).toContain('notification:');
});

test('in a browser there is no such switch', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  const row = await openNotificationSettings(page);
  await expect(page.locator('[data-setting="push"]')).toBeVisible();
  await expect(row).toHaveCount(0);
});
