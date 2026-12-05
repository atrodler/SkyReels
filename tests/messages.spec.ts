import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, NOW } from './mockBluesky';

// Messages tab, design "final" (docs/design/messages): conversations grouped
// by day, All / Unread / Requests, search, and swipe left → Read / Mute / Delete.

const CORS_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type',
};
const reply = (body: unknown) => ({ status: 200, headers: CORS_HEADERS, contentType: 'application/json', body: JSON.stringify(body) });

const member = (n: number, handle: string, displayName: string) =>
  ({ did: `did:plc:peer${n}`, handle, displayName, avatar: `https://img.mock.test/avatar-${n}.svg` });
const me = { did: ALICE.did, handle: ALICE.handle, displayName: ALICE.displayName, avatar: ALICE.avatar };
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60000).toISOString();

const PEOPLE = [
  member(3, 'lucia.mock.test', 'Lucía Fernández'),
  member(4, 'mateo.mock.test', 'Mateo'),
  member(5, 'cine.mock.test', 'Cine Club'),
  member(6, 'sofi.mock.test', 'Sofi R.'),
  member(7, 'tomas.mock.test', 'Tomás Ibarra'),
  member(8, 'diego.mock.test', 'Diego'),
];
const message = (id: string, text: string, from: string, minutes: number, embed?: unknown) =>
  ({ $type: 'chat.bsky.convo.defs#messageView', id, rev: '1', text, sender: { did: from }, sentAt: ago(minutes), ...(embed ? { embed } : {}) });
const POST_EMBED = { $type: 'app.bsky.embed.record#view', record: { $type: 'app.bsky.embed.record#viewNotFound', uri: 'at://did:plc:peer5/app.bsky.feed.post/1', notFound: true } };

const CONVOS = [
  { id: 'c0', peer: PEOPLE[0], unread: 2, last: message('m0', '¿Viste el video que te mandé?', PEOPLE[0].did, 3) },
  { id: 'c1', peer: PEOPLE[1], unread: 1, last: message('m1', 'Dale, mañana te paso los archivos', PEOPLE[1].did, 25) },
  { id: 'c2', peer: PEOPLE[2], unread: 0, last: message('m2', '', PEOPLE[2].did, 60, POST_EMBED) },
  { id: 'c3', peer: PEOPLE[3], unread: 0, last: message('m3', 'jajaja no puede ser', me.did, 1500) },
  { id: 'c4', peer: PEOPLE[4], unread: 0, last: message('m4', 'Te escribo cuando llegue', PEOPLE[4].did, 30000) },
  { id: 'c5', peer: PEOPLE[5], unread: 1, status: 'request', last: message('m5', 'Hola! Vi tu video del recital', PEOPLE[5].did, 120) },
].map((c) => ({ id: c.id, rev: '1', members: [me, c.peer], muted: false, unreadCount: c.unread, status: c.status ?? 'accepted', lastMessage: c.last }));

/** Fake chat service: lists CONVOS and records every chat write. */
const mockChat = async (page: Page) => {
  const writes: { method: string; body: any }[] = [];
  await page.route(/chat\.bsky\.convo\.listConvos/, (route) => route.fulfill(reply({ convos: CONVOS })));
  await page.route(/chat\.bsky\.convo\.getMessages/, (route) => route.fulfill(reply({ messages: [] })));
  await page.route(/chat\.bsky\.convo\.(muteConvo|unmuteConvo|leaveConvo|updateRead|acceptConvo)/, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS });
    const method = new URL(request.url()).pathname.split('.').pop()!;
    writes.push({ method, body: request.postDataJSON() });
    return route.fulfill(reply(method === 'leaveConvo' ? { convoId: request.postDataJSON()?.convoId, rev: '2' } : { convo: CONVOS[0] }));
  });
  return writes;
};

const openMessages = async (page: Page) => {
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await page.locator('div[class*="z-[66]"] button').nth(3).click();
  await expect(page.getByPlaceholder('Search messages...')).toBeInViewport();
  await page.waitForTimeout(400);
};

const row = (page: Page, name: string) => page.locator('[data-convo-row]').filter({ hasText: name });
const currentTab = (page: Page) => page.locator('div.snap-x.snap-mandatory').first()
  .evaluate((el) => Math.round(el.scrollLeft / el.clientWidth));

/** Drags a conversation to the left with the mouse (pointer events, like a finger). */
const swipeLeft = async (page: Page, name: string, distance = 160) => {
  const box = (await row(page, name).locator('[role="button"]').first().boundingBox())!;
  const y = box.y + box.height / 2;
  const x = box.x + box.width - 30;
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(x - (distance * i) / 8, y);
  await page.mouse.up();
  await page.waitForTimeout(450);
};

test('the list shows the real last message, grouped by day, with unread counts', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  await openMessages(page);

  // Bug fixed: every preview used to say "Sent an attachment".
  await expect(row(page, 'Lucía Fernández')).toContainText('¿Viste el video que te mandé?');
  await expect(row(page, 'Sofi R.')).toContainText('You: jajaja no puede ser');
  await expect(row(page, 'Cine Club')).toContainText('Shared a post');
  await expect(page.getByText('Sent an attachment')).toHaveCount(0);

  const groups = page.locator('section[aria-label]');
  await expect(groups).toHaveCount(3);
  await expect(page.locator('section[aria-label="Today"] [data-convo-row]')).toHaveCount(3);
  await expect(page.locator('section[aria-label="This week"] [data-convo-row]')).toHaveCount(1);
  await expect(page.locator('section[aria-label="Earlier"] [data-convo-row]')).toHaveCount(1);
  // The request is not in "All".
  await expect(row(page, 'Diego')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Lucía Fernández, 2 unread' })).toBeVisible();
});

test('Unread, Requests and the search field filter the list', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  await openMessages(page);

  await page.getByRole('radio', { name: /^Unread/ }).click();
  await expect(page.locator('[data-convo-row]')).toHaveCount(2);
  await page.getByRole('radio', { name: /^Requests/ }).click();
  await expect(page.locator('[data-convo-row]')).toHaveCount(1);
  await expect(row(page, 'Diego')).toBeVisible();
  await page.getByRole('radio', { name: 'All' }).click();
  await expect(page.locator('[data-convo-row]')).toHaveCount(5);

  await page.getByPlaceholder('Search messages...').fill('archivos');
  await expect(page.locator('[data-convo-row]')).toHaveCount(1);
  await expect(row(page, 'Mateo')).toBeVisible();
  await page.getByPlaceholder('Search messages...').fill('nobody');
  await expect(page.getByText('No matches')).toBeVisible();
});

test('swiping a conversation left shows Read, Mute and Delete, and they are sent to Bluesky', async ({ page }) => {
  await mockBluesky(page);
  const writes = await mockChat(page);
  await openMessages(page);

  // Read
  await swipeLeft(page, 'Lucía Fernández');
  expect(await currentTab(page)).toBe(2); // the row's swipe doesn't change tab
  await row(page, 'Lucía Fernández').getByRole('button', { name: 'Read', exact: true }).click();
  await expect.poll(() => writes.map((w) => w.method)).toContain('updateRead');
  await expect(page.getByRole('button', { name: 'Lucía Fernández', exact: true })).toBeVisible();

  // Mute
  await swipeLeft(page, 'Mateo');
  await row(page, 'Mateo').getByRole('button', { name: 'Mute', exact: true }).click();
  await expect.poll(() => writes.find((w) => w.method === 'muteConvo')?.body).toEqual({ convoId: 'c1' });
  await expect(page.getByRole('button', { name: 'Mateo, 1 unread, muted' })).toBeVisible();

  // Delete asks first; Cancel keeps it
  await swipeLeft(page, 'Sofi R.');
  await row(page, 'Sofi R.').getByRole('button', { name: 'Delete', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Delete conversation' });
  await expect(sheet).toContainText('Delete the conversation with Sofi R.?');
  await sheet.getByRole('button', { name: 'Cancel' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(row(page, 'Sofi R.')).toHaveCount(1);
  expect(writes.map((w) => w.method)).not.toContain('leaveConvo');

  // ... and Delete removes it
  await swipeLeft(page, 'Sofi R.');
  await row(page, 'Sofi R.').getByRole('button', { name: 'Delete', exact: true }).click();
  await sheet.getByRole('button', { name: 'Delete' }).click();
  await expect(row(page, 'Sofi R.')).toHaveCount(0);
  await expect.poll(() => writes.find((w) => w.method === 'leaveConvo')?.body).toEqual({ convoId: 'c3' });
});

test('a short drag closes the actions again, and back closes the delete sheet', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  await openMessages(page);

  const content = row(page, 'Tomás Ibarra').locator('[role="button"]').first();
  const closed = /^(none|matrix\(1, 0, 0, 1, 0, 0\))$/;
  await swipeLeft(page, 'Tomás Ibarra', 30); // too short: springs back
  await expect(content).toHaveCSS('transform', closed);
  await swipeLeft(page, 'Tomás Ibarra');
  await expect(content).not.toHaveCSS('transform', closed);
  await content.click(); // tapping an open row closes it instead of opening the chat
  await expect(content).toHaveCSS('transform', closed);
  await expect(page.getByPlaceholder('Search messages...')).toBeInViewport();

  await swipeLeft(page, 'Tomás Ibarra');
  await row(page, 'Tomás Ibarra').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Delete conversation' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog', { name: 'Delete conversation' })).toHaveCount(0);
  await expect(row(page, 'Tomás Ibarra')).toHaveCount(1);
  expect(await currentTab(page)).toBe(2);
});

test('a finger swipe on a conversation opens its actions without changing tab; elsewhere it still changes tab', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  await openMessages(page);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, point?: { x: number; y: number }) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [point] : [] } as any);
  const fingerSwipe = async (x: number, y: number, dx: number) => {
    await touch('touchStart', { x, y });
    for (let i = 1; i <= 8; i++) { await touch('touchMove', { x: x + (dx * i) / 8, y }); await page.waitForTimeout(16); }
    await touch('touchEnd');
    await page.waitForTimeout(600);
  };

  const box = (await row(page, 'Mateo').locator('[role="button"]').first().boundingBox())!;
  await fingerSwipe(box.x + box.width - 40, box.y + box.height / 2, -170);
  expect(await currentTab(page)).toBe(2);
  await expect(row(page, 'Mateo').getByRole('button', { name: 'Mute', exact: true })).toBeInViewport();

  // On the header the usual swipe between tabs still works.
  const header = (await page.getByRole('heading', { name: 'Messages' }).boundingBox())!;
  await fingerSwipe(330, header.y + 60, -200);
  await expect.poll(() => currentTab(page)).toBe(3);
});
