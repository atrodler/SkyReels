import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, NOW } from './mockBluesky';

// Messages tab, design "final" (docs/history/design/messages): conversations grouped
// by day, All / Unread / Requests, search, and swipe left → Read / Profile / Mute / Block / Report / Delete.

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

const LUCIA = PEOPLE[0].did;
const SHARED_POST = {
  $type: 'app.bsky.embed.record#view',
  record: {
    $type: 'app.bsky.embed.record#viewRecord',
    uri: 'at://did:plc:peer5/app.bsky.feed.post/shared1',
    cid: 'bafyreidfayvfuwqa7qlnopdjiqrxzs6blmoeu4rujcjtnci5beludirz2a',
    author: { did: PEOPLE[2].did, handle: PEOPLE[2].handle, displayName: PEOPLE[2].displayName, avatar: PEOPLE[2].avatar },
    value: { $type: 'app.bsky.feed.post', text: 'The longest single take of the year', createdAt: ago(600) },
    indexedAt: ago(600),
    embeds: [{ $type: 'app.bsky.embed.images#view', images: [{ thumb: 'https://img.mock.test/shared-thumb.jpg', fullsize: 'https://img.mock.test/shared-full.jpg', alt: '' }] }],
  },
};
/** Lucía's conversation, oldest first. */
const chatMessages = (): any[] => [
  message('x0', 'Holaa! cómo va?', LUCIA, 40),
  message('x1', 'Bien! recién llego de viaje', me.did, 38),
  message('x2', 'vos?', me.did, 38),
  message('x3', 'Todo tranqui. ¿Viste el video que te mandé? 😂', LUCIA, 5),
  message('x4', '', LUCIA, 5, SHARED_POST),
  { ...message('x5', 'jajaja sí, lo vi tres veces', me.did, 4), reactions: [{ value: '😂', sender: { did: LUCIA }, createdAt: ago(3) }] },
  message('x6', 'Es buenísimo', LUCIA, 3),
];

/** Fake chat service: lists CONVOS, serves `chat.messages` and records every chat write. */
const mockChat = async (page: Page) => {
  const writes: { method: string; body: any }[] = [];
  const chat = { messages: chatMessages() };
  await page.route(/chat\.bsky\.convo\.listConvos/, (route) => route.fulfill(reply({ convos: CONVOS })));
  await page.route(/chat\.bsky\.convo\.getMessages/, (route) => route.fulfill(reply({ messages: [...chat.messages].reverse() })));
  await page.route(/chat\.bsky\.convo\.(muteConvo|unmuteConvo|leaveConvo|updateRead|acceptConvo|addReaction|removeReaction)/, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS });
    const method = new URL(request.url()).pathname.split('.').pop()!;
    writes.push({ method, body: request.postDataJSON() });
    const body = request.postDataJSON();
    if (method === 'addReaction' || method === 'removeReaction') {
      const target = chat.messages.find((m) => m.id === body.messageId)!;
      target.reactions = method === 'addReaction'
        ? [...(target.reactions ?? []), { value: body.value, sender: { did: me.did }, createdAt: NOW.toISOString() }]
        : (target.reactions ?? []).filter((r: any) => !(r.value === body.value && r.sender.did === me.did));
      return route.fulfill(reply({ message: target }));
    }
    return route.fulfill(reply(method === 'leaveConvo' ? { convoId: body?.convoId, rev: '2' } : { convo: CONVOS[0] }));
  });
  await page.route(/chat\.bsky\.convo\.deleteMessageForSelf/, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS });
    const body = request.postDataJSON();
    writes.push({ method: 'deleteMessageForSelf', body });
    const target = chat.messages.find((m) => m.id === body.messageId)!;
    chat.messages = chat.messages.filter((m) => m.id !== body.messageId);
    return route.fulfill(reply({ $type: 'chat.bsky.convo.defs#deletedMessageView', id: target.id, rev: '2', sender: target.sender, sentAt: target.sentAt }));
  });
  await page.route(/com\.atproto\.moderation\.createReport/, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS });
    const body = request.postDataJSON();
    writes.push({ method: 'createReport', body });
    return route.fulfill(reply({ id: 1, reasonType: body.reasonType, subject: body.subject, reportedBy: me.did, createdAt: NOW.toISOString() }));
  });
  return Object.assign(writes, { chat });
};

const openMessages = async (page: Page) => {
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await page.locator('div[class*="z-[66]"] button').nth(3).click();
  await expect(page.getByRole('button', { name: 'Search messages' })).toBeInViewport();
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
  await expect(page.locator('[data-request]')).toHaveCount(1);
  await expect(page.getByRole('region', { name: 'Request from Diego' })).toBeVisible();
  await page.getByRole('radio', { name: 'All' }).click();
  await expect(page.locator('[data-convo-row]')).toHaveCount(5);

  await page.getByRole('button', { name: 'Search messages' }).click();
  await expect(page.getByPlaceholder('Search messages...')).toBeFocused();
  await page.getByPlaceholder('Search messages...').fill('archivos');
  await expect(page.locator('[data-convo-row]')).toHaveCount(1);
  await expect(row(page, 'Mateo')).toBeVisible();
  await page.getByPlaceholder('Search messages...').fill('nobody');
  await expect(page.getByText('No matches')).toBeVisible();
  // Closing the search (X or back) clears it and brings the inboxes back.
  await page.getByRole('button', { name: 'Close search' }).click();
  await expect(page.getByPlaceholder('Search messages...')).toHaveCount(0);
  await expect(page.locator('[data-convo-row]')).toHaveCount(5);
  await page.getByRole('button', { name: 'Search messages' }).click();
  await page.getByPlaceholder('Search messages...').fill('nobody');
  await page.goBack();
  await expect(page.getByPlaceholder('Search messages...')).toHaveCount(0);
  await expect(page.getByRole('radio', { name: 'All' })).toBeVisible();
  await expect(page.locator('[data-convo-row]')).toHaveCount(5);
});

for (const phoneWidth of [0, 360]) test(`the header: the inbox pill is centred and never touches New message or search${phoneWidth ? ` (${phoneWidth} px)` : ''}`, async ({ page }) => {
  if (phoneWidth) await page.setViewportSize({ width: phoneWidth, height: 760 });
  await mockBluesky(page);
  await mockChat(page);
  await openMessages(page);
  const box = async (name: string, role: 'button' | 'radiogroup' = 'button') => (await page.getByRole(role, { name, exact: true }).boundingBox())!;
  const width = page.viewportSize()!.width;
  // Design "B4": an inbox with something new has a glowing line under its icon;
  // its number shows in the white tab once it is chosen.
  const pillGroup = page.getByRole('radiogroup', { name: 'Show' });
  await expect(pillGroup.getByRole('radio', { name: 'Unread (2)' }).locator('[data-new]')).toHaveCount(1);
  await expect(pillGroup.getByRole('radio', { name: 'All' }).locator('[data-new]')).toHaveCount(0);
  for (const tab of [/^All/, /^Unread/, /^Requests/]) {
    await page.getByRole('radio', { name: tab }).click();
    await page.waitForTimeout(400);
    const pill = await box('Show', 'radiogroup');
    const compose = await box('New message');
    const search = await box('Search messages');
    expect(Math.abs(pill.x + pill.width / 2 - width / 2)).toBeLessThan(1);
    expect(pill.x - (compose.x + compose.width)).toBeGreaterThanOrEqual(4);
    expect(search.x - (pill.x + pill.width)).toBeGreaterThanOrEqual(4);
    const chosen = pillGroup.getByRole('radio', { checked: true });
    await expect(chosen.locator('[data-new]')).toHaveCount(0);
    const count = (await chosen.getAttribute('aria-label'))!.match(/\((\d+)\)/)?.[1];
    if (count) await expect(chosen).toContainText(count);
  }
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
  await page.waitForTimeout(450);
  // The buttons have the same room on both sides, and the slid row keeps rounded corners.
  const room = await row(page, 'Mateo').evaluate((rowEl) => {
    const slid = rowEl.querySelector('[data-moved]') as HTMLElement;
    const buttons = Array.from(rowEl.querySelectorAll('button')).filter((b) => b.textContent && /Read|Profile|Mute|Unmute|Block|Report|Delete/.test(b.textContent));
    const r = rowEl.getBoundingClientRect();
    const first = buttons[0].getBoundingClientRect();
    const last = buttons[buttons.length - 1].getBoundingClientRect();
    return { left: first.left - slid.getBoundingClientRect().right, right: r.right - last.right, radius: getComputedStyle(slid).borderTopRightRadius };
  });
  expect(Math.abs(room.left - room.right)).toBeLessThan(1.5);
  expect(room.left).toBeGreaterThan(4);
  expect(room.radius).toBe('18px');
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
  await expect(page.getByRole('button', { name: 'Search messages' })).toBeInViewport();

  await swipeLeft(page, 'Tomás Ibarra');
  await row(page, 'Tomás Ibarra').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Delete conversation' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog', { name: 'Delete conversation' })).toHaveCount(0);
  await expect(row(page, 'Tomás Ibarra')).toHaveCount(1);
  expect(await currentTab(page)).toBe(2);
});

test('a finger swipe on a conversation opens its actions without changing tab; elsewhere it changes inbox, never the page', async ({ page }) => {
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

  // Elsewhere a swipe changes inbox (All → Unread → Requests, like Explore's
  // sections); past the last one it opens the notifications panel, never the next page.
  const header = (await page.getByRole('radiogroup', { name: 'Show' }).boundingBox())!;
  const inbox = page.getByRole('radiogroup', { name: 'Show' }).getByRole('radio', { checked: true });
  await fingerSwipe(330, header.y + 20, -200);
  await expect(inbox).toHaveAttribute('aria-label', /^Unread/);
  expect(await currentTab(page)).toBe(2);
  await fingerSwipe(330, header.y + 20, -200);
  await expect(inbox).toHaveAttribute('aria-label', /^Requests/);
  await expect(page.locator('[data-request]')).toHaveCount(1);
  await fingerSwipe(60, header.y + 20, 200);
  await expect(inbox).toHaveAttribute('aria-label', /^Unread/);
  await fingerSwipe(330, header.y + 20, -200);
  await fingerSwipe(330, header.y + 20, -200);
  await expect(page.getByRole('button', { name: 'Close notifications' })).toBeVisible();
  expect(await currentTab(page)).toBe(2);
});

test('tapping Messages in the dock again: a chat → its inbox → refresh → All, never another page', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  await openMessages(page);
  const pill = page.getByRole('radiogroup', { name: 'Show' });
  const inbox = pill.getByRole('radio', { checked: true });
  await pill.getByRole('radio', { name: /^Unread/ }).click();
  await expect(inbox).toHaveAttribute('aria-label', /^Unread/);
  await row(page, 'Lucía Fernández').click();
  await expect(page.getByPlaceholder('Message...')).toBeVisible();

  const messagesIcon = page.locator('div[class*="z-[66]"] button').nth(3);
  await messagesIcon.click();
  await expect(page.getByPlaceholder('Message...')).toHaveCount(0);
  await expect(inbox).toHaveAttribute('aria-label', /^Unread/);
  expect(await currentTab(page)).toBe(2);

  // At the top of Unread: first a refresh, then All.
  let lists = 0;
  page.on('request', (r) => { if (r.url().includes('chat.bsky.convo.listConvos')) lists++; });
  await messagesIcon.click();
  await expect.poll(() => lists).toBeGreaterThan(0);
  await expect(inbox).toHaveAttribute('aria-label', /^Unread/);
  await page.waitForTimeout(600);
  await messagesIcon.click();
  await expect(inbox).toHaveAttribute('aria-label', /^All/);
  expect(await currentTab(page)).toBe(2);
});

test('in an open chat a sideways swipe opens the notifications or the menu, never another page', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  await openMessages(page);
  await row(page, 'Lucía Fernández').click();
  await expect(page.getByPlaceholder('Message...')).toBeVisible();
  await page.waitForTimeout(500);
  const cdp = await page.context().newCDPSession(page);
  const swipe = async (dx: number) => {
    const x = dx < 0 ? 330 : 60;
    const y = 400;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 10; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 10, y }] });
      await page.waitForTimeout(16);
    }
    await page.waitForTimeout(120);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(800);
  };
  await swipe(-250);
  await expect(page.getByRole('button', { name: 'Close notifications' })).toBeVisible();
  expect(await currentTab(page)).toBe(2);
  await page.getByRole('button', { name: 'Close notifications' }).click();
  await page.waitForTimeout(800);
  await swipe(250);
  await expect(page.getByText('History', { exact: true }).first()).toBeVisible();
  expect(await currentTab(page)).toBe(2);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  await expect(page.getByPlaceholder('Message...')).toBeVisible();
});

const openLuciaChat = async (page: Page) => {
  await row(page, 'Lucía Fernández').click();
  await expect(page.getByPlaceholder('Message...')).toBeVisible();
  await page.waitForTimeout(500);
};

test('the chat: grouped bubbles, day pill, reactions, and a shared post that opens like a feed post', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  await openMessages(page);
  await openLuciaChat(page);

  await expect(page.getByText('Today', { exact: true })).toBeVisible();
  await expect(page.locator('[data-message-id]')).toHaveCount(7);
  await expect(page.locator('[data-message-id="x5"] [data-reaction="😂"]')).toBeVisible();
  // Design M3 (owner 2026-12-15): Lucía's profile glow from the top left, mine from the bottom right; her bubbles solid
  // dark grey with a ring in her colour, mine in my colour.
  await expect(page.locator('[data-chat-glow="peer"]')).toHaveAttribute('data-glow-pictures', new RegExp(`^${PEOPLE[0].avatar.replace(/\./g, '\\.')}`));
  await expect(page.locator('[data-chat-glow="me"]')).toBeAttached();
  await expect(page.locator('[data-chat-glow="peer"] img').first()).toBeAttached();
  const theirs = page.locator('[data-message-id="x6"] [data-bubble="theirs"]');
  await expect(theirs).toHaveCSS('background-color', 'rgb(38, 38, 40)');
  const mineBg = await page.locator('[data-bubble="mine"]').first().evaluate((el) => getComputedStyle(el).backgroundImage);
  expect(mineBg).toContain('linear-gradient');

  // The shared post is a mini reel; tapping it opens the post viewer, and Close returns to the chat.
  const shared = page.getByRole('button', { name: 'Shared post by Cine Club' });
  await expect(shared).toContainText('The longest single take of the year');
  await shared.click();
  await expect(page.getByRole('button', { name: 'Close' })).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByPlaceholder('Message...')).toBeVisible();
});

test('double tap on a message sends ❤️ with the heart animation', async ({ page }) => {
  await mockBluesky(page);
  const writes = await mockChat(page);
  await openMessages(page);
  await openLuciaChat(page);

  await page.locator('[data-message-id="x6"]').getByText('Es buenísimo').dblclick();
  await expect(page.locator('[data-message-id="x6"] .animate-heart-beat')).toBeVisible();
  await expect(page.locator('[data-message-id="x6"] [data-reaction="❤️"]')).toBeVisible();
  await expect.poll(() => writes.find((w) => w.method === 'addReaction')?.body).toEqual({ convoId: 'c0', messageId: 'x6', value: '❤️' });
  // A second double tap doesn't send it twice.
  await page.locator('[data-message-id="x6"]').getByText('Es buenísimo').dblclick();
  await page.waitForTimeout(400);
  expect(writes.filter((w) => w.method === 'addReaction')).toHaveLength(1);
});

test('a message that is a single emoji shows big, without a bubble', async ({ page }) => {
  await mockBluesky(page);
  const writes = await mockChat(page);
  writes.chat.messages.push(message('x7', '🔥', LUCIA, 2), message('x8', '👍🏽', me.did, 1));
  await openMessages(page);
  await openLuciaChat(page);

  for (const id of ['x7', 'x8']) {
    const big = page.locator(`[data-message-id="${id}"] [data-big-emoji]`);
    await expect(big).toBeVisible();
    expect(parseFloat(await big.evaluate((el) => getComputedStyle(el).fontSize))).toBeGreaterThan(40);
    await expect(page.locator(`[data-message-id="${id}"] [data-bubble]`)).toHaveCount(0);
  }
  // A message with an emoji and text keeps its bubble.
  await expect(page.locator('[data-message-id="x3"] [data-bubble]')).toBeVisible();
});

test('new messages while reading further up show "↓ N new" instead of jumping', async ({ page }) => {
  await mockBluesky(page, { runningClock: true });
  const writes = await mockChat(page);
  // A long conversation, so there is room to scroll up.
  writes.chat.messages = [...Array.from({ length: 30 }, (_, i) => message(`old${i}`, `Message number ${i}`, i % 2 ? me.did : LUCIA, 200 - i)), ...writes.chat.messages];
  await openMessages(page);
  await openLuciaChat(page);

  const scroller = page.locator('[data-message-id]').first().locator('xpath=ancestor::div[contains(@class,"overflow-y-auto")][1]');
  const atBottom = () => scroller.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight < 5);
  await expect.poll(atBottom).toBe(true);
  await scroller.evaluate((el) => { el.scrollTop = 0; });
  writes.chat.messages.push(message('n1', 'Are you there?', LUCIA, 0), message('n2', 'Hello??', LUCIA, 0));
  const pill = page.getByRole('button', { name: /2 new/ });
  await expect(pill).toBeVisible({ timeout: 8000 }); // the chat refreshes every 3 s
  expect(await scroller.evaluate((el) => el.scrollTop)).toBeLessThan(50);
  await pill.click();
  await expect.poll(atBottom).toBe(true);
  await expect(pill).toHaveCount(0);
});

/** Holds the mouse still on a message, like a finger (long press). */
const longPress = async (page: Page, id: string) => {
  const box = (await page.locator(`[data-message-id="${id}"] .select-none`).first().boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();
  await expect(page.getByRole('dialog', { name: 'Message options' })).toBeVisible();
};

test('long press on a message: reactions bar (tap again to take it back) and the glass menu', async ({ page }) => {
  await mockBluesky(page);
  const writes = await mockChat(page);
  await openMessages(page);
  await openLuciaChat(page);

  // React with 😮 from the bar; the chip appears under the message.
  // A long message: its copy over the blur keeps exactly the same size and line breaks.
  await longPress(page, 'x3');
  const sizes = await page.evaluate(() => {
    const box = (el: Element | null) => { const r = el!.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; };
    const original = document.querySelector('[data-message-id="x3"] .select-none > div');
    const copy = document.querySelector('[role="dialog"][aria-label="Message options"] [aria-hidden="true"] .select-none > div');
    return { original: box(original), copy: box(copy) };
  });
  expect(sizes.copy).toEqual(sizes.original);
  await page.keyboard.press('Escape');

  await longPress(page, 'x6');
  const menu = page.getByRole('dialog', { name: 'Message options' });
  await expect(menu.getByRole('menuitem', { name: 'Report message' })).toBeVisible();
  await menu.getByRole('button', { name: 'React 😮' }).click();
  await expect(menu).toHaveCount(0);
  await expect(page.locator('[data-message-id="x6"] [data-reaction="😮"]')).toBeVisible();
  await expect.poll(() => writes.find((w) => w.method === 'addReaction')?.body).toEqual({ convoId: 'c0', messageId: 'x6', value: '😮' });

  // The bar shows it as mine; tapping it again takes it back.
  await longPress(page, 'x6');
  await expect(menu.getByRole('button', { name: 'React 😮' })).toHaveAttribute('aria-pressed', 'true');
  await menu.getByRole('button', { name: 'React 😮' }).click();
  await expect(page.locator('[data-message-id="x6"] [data-reaction="😮"]')).toHaveCount(0);
  await expect.poll(() => writes.find((w) => w.method === 'removeReaction')?.body).toEqual({ convoId: 'c0', messageId: 'x6', value: '😮' });

  // Tapping my reaction chip under a message also takes it back.
  await page.locator('[data-message-id="x6"]').getByText('Es buenísimo').dblclick(); // ❤️
  await expect(page.locator('[data-message-id="x6"] [data-reaction="❤️"]')).toBeVisible();
  await page.getByRole('button', { name: 'Remove reaction ❤️' }).click();
  await expect(page.locator('[data-message-id="x6"] [data-reaction="❤️"]')).toHaveCount(0);
  await expect.poll(() => writes.filter((w) => w.method === 'removeReaction').length).toBe(2);

  // "+" opens the emoji drawer; the emoji picked becomes a reaction (not text).
  await longPress(page, 'x6');
  await menu.getByRole('button', { name: 'More reactions' }).click();
  await page.getByPlaceholder('Search emojis...').fill('rocket');
  await page.getByRole('button', { name: '🚀', exact: true }).first().click();
  await expect(page.locator('[data-message-id="x6"] [data-reaction="🚀"]')).toBeVisible();
  await expect(page.getByPlaceholder('Message...')).toHaveValue('');
  await expect(page.getByPlaceholder('Search emojis...')).toHaveCount(0);

  // Escape and back close the menu without doing anything.
  await longPress(page, 'x3');
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await longPress(page, 'x3');
  await page.goBack();
  await expect(menu).toHaveCount(0);
  await expect(page.getByPlaceholder('Message...')).toBeVisible();

  // My own message: no Report. Delete for me removes it.
  await longPress(page, 'x1');
  await expect(menu.getByRole('menuitem', { name: 'Report message' })).toHaveCount(0);
  await menu.getByRole('menuitem', { name: 'Delete for me' }).click();
  await expect(page.locator('[data-message-id="x1"]')).toHaveCount(0);
  await expect.poll(() => writes.find((w) => w.method === 'deleteMessageForSelf')?.body).toEqual({ convoId: 'c0', messageId: 'x1' });

  // Report: the Report drawer asks a category and a reason; messages always go to Bluesky's moderators.
  await longPress(page, 'x3');
  await menu.getByRole('menuitem', { name: 'Report message' }).click();
  const report = page.getByRole('dialog', { name: 'Report message' });
  await report.getByRole('group', { name: 'Categories' }).getByRole('button', { name: /^Misleading/ }).click();
  await report.getByRole('group', { name: 'Reasons' }).getByRole('button', { name: /^Spam/ }).click();
  await expect(report.getByText('Bluesky Moderation Service')).toBeVisible();
  await report.getByRole('button', { name: 'Send report' }).click();
  await expect(report.getByRole('status')).toContainText('Thanks for reporting');
  await expect.poll(() => writes.find((w) => w.method === 'createReport')?.body).toEqual({
    reasonType: 'tools.ozone.report.defs#reasonMisleadingSpam',
    subject: { $type: 'chat.bsky.convo.defs#messageRef', did: LUCIA, convoId: 'c0', messageId: 'x3' },
  });
});

test('swipe actions: Profile, Mute, Block, Report, Delete in that order, fitting the row; each one works', async ({ page }) => {
  const { state } = await mockBluesky(page);
  const writes = await mockChat(page);
  await openMessages(page);

  await swipeLeft(page, 'Tomás Ibarra', 300);
  const r = row(page, 'Tomás Ibarra');
  const layout = await r.evaluate((rowEl) => {
    const buttons = Array.from(rowEl.querySelectorAll('[data-convo-action]')) as HTMLElement[];
    const box = rowEl.getBoundingClientRect();
    return {
      ids: buttons.map((b) => b.dataset.convoAction),
      labels: buttons.map((b) => b.textContent!.trim()),
      inside: buttons.every((b) => { const bb = b.getBoundingClientRect(); return bb.left >= box.left - 0.5 && bb.right <= box.right + 0.5; }),
    };
  });
  expect(layout.ids).toEqual(['profile', 'mute', 'block', 'report', 'delete']);
  expect(layout.labels).toEqual(['Profile', 'Mute', 'Block', 'Report', 'Delete']);
  expect(layout.inside).toBe(true);

  // Profile opens the profile card.
  await r.getByRole('button', { name: 'Profile', exact: true }).click();
  await expect(page.locator('div[class*="z-[900]"]').first()).toBeVisible();
  await page.goBack();
  await expect(page.locator('div[class*="z-[900]"]')).toHaveCount(0);

  // Report: "Report conversation", sent as the peer's last message.
  await swipeLeft(page, 'Tomás Ibarra', 300);
  await r.getByRole('button', { name: 'Report', exact: true }).click();
  const report = page.getByRole('dialog', { name: 'Report conversation' });
  await expect(report.getByRole('heading', { name: 'Report conversation' })).toBeVisible();
  await report.getByRole('group', { name: 'Categories' }).getByRole('button', { name: /^Misleading/ }).click();
  await report.getByRole('group', { name: 'Reasons' }).getByRole('button', { name: /^Spam/ }).click();
  await report.getByRole('button', { name: 'Send report' }).click();
  await expect.poll(() => writes.find((w) => w.method === 'createReport')?.body?.subject).toEqual(
    { $type: 'chat.bsky.convo.defs#messageRef', did: 'did:plc:peer7', convoId: 'c4', messageId: 'm4' });
  await page.goBack();
  await expect(report).toHaveCount(0);

  // Block asks first, then blocks and leaves the conversation.
  await swipeLeft(page, 'Tomás Ibarra', 300);
  await r.getByRole('button', { name: 'Block', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Block' });
  await sheet.getByRole('button', { name: 'Block' }).click();
  await expect(r).toHaveCount(0);
  await expect.poll(() => state.writes.find((w) => w.method.includes('createRecord'))?.body?.record?.subject).toBe('did:plc:peer7');
  await expect.poll(() => writes.find((w) => w.method === 'leaveConvo')?.body).toEqual({ convoId: 'c4' });
});

test('tapping the person in an open chat\'s header opens the profile card, not the full profile', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  await openMessages(page);
  await openLuciaChat(page);
  await page.getByRole('button', { name: /Lucía Fernández/ }).first().click();
  await expect(page.locator('div[class*="z-[900]"]')).toBeVisible();
});

test('no + in the composer until Bluesky messages can carry photos or videos', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  await openMessages(page);
  await openLuciaChat(page);
  await expect(page.getByRole('button', { name: 'Emoji', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Attach media' })).toHaveCount(0);
});

test('the emoji drawer opens over the whole app and adds emojis to the message', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  await openMessages(page);
  await openLuciaChat(page);
  await page.getByRole('button', { name: 'Emoji', exact: true }).click();
  const search = page.getByPlaceholder('Search emojis...');
  await expect(search).toBeVisible();
  // Over the dock and the top buttons: the drawer is what a tap there hits.
  const hit = await page.evaluate(() => {
    const el = document.elementFromPoint(window.innerWidth / 2, window.innerHeight - 20);
    return !!el?.closest('.fixed.inset-0.z-\\[300\\]');
  });
  expect(hit).toBe(true);
  await search.fill('rocket');
  await page.getByRole('button', { name: '🚀', exact: true }).first().click();
  await expect(page.getByPlaceholder('Message...')).toHaveValue('🚀');
  await page.goBack();
  await expect(search).toHaveCount(0);
});

test('demo messages (Settings → Demo Messages): fake chats and requests that never reach Bluesky', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('skyreels_device_settings', JSON.stringify({ demoMessages: true })));
  const { state } = await mockBluesky(page, { runningClock: true });
  await openMessages(page);

  await expect(row(page, 'Lucía Fernández')).toContainText('Yo voto por el segundo');
  await expect(page.getByRole('button', { name: 'Cine Club, muted' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Requests (2)' })).toBeVisible();
  await page.getByRole('radio', { name: /^Requests/ }).click();
  await expect(page.getByRole('region', { name: 'Request from Galería Norte' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Request from Diego' })).toBeVisible();
  await page.getByRole('radio', { name: /^All/ }).click();

  // A chat with a shared photo post; my message gets an answer a few seconds later.
  await row(page, 'Mateo Ruiz').click();
  await expect(page.getByRole('button', { name: 'Shared post by Mateo Ruiz' })).toBeVisible();
  await page.getByPlaceholder('Message...').fill('Qué lindo!');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Qué lindo!')).toBeVisible();
  await expect(page.locator('[data-message-id]')).toHaveCount(4, { timeout: 10_000 });
  // Nothing was written to Bluesky.
  expect(state.writes.filter((w) => w.method.includes('chat.bsky.convo'))).toHaveLength(0);
});

test('requests are cards: Accept moves it to your chats, Block asks first and blocks the account', async ({ page }) => {
  const { state } = await mockBluesky(page);
  const writes = await mockChat(page);
  await openMessages(page);
  await page.getByRole('radio', { name: /^Requests/ }).click();
  const card = page.getByRole('region', { name: 'Request from Diego' });
  await expect(card).toContainText('Hola! Vi tu video del recital');
  await expect(page.getByText("They don't know if you read their message until you accept it.")).toBeVisible();

  // Block: a confirmation sheet, then the block record and the request removed.
  await card.getByRole('button', { name: 'Block Diego' }).click();
  const sheet = page.getByRole('dialog', { name: 'Block' });
  await expect(sheet).toContainText('Block Diego?');
  await sheet.getByRole('button', { name: 'Cancel' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(card).toBeVisible();

  // Accept: it leaves Requests and shows up in All.
  await card.getByRole('button', { name: 'Accept' }).click();
  await expect(page.getByText('No message requests')).toBeVisible();
  await expect.poll(() => writes.find((w) => w.method === 'acceptConvo')?.body).toEqual({ convoId: 'c5' });
  await page.getByRole('radio', { name: /^All/ }).click();
  await expect(row(page, 'Diego')).toBeVisible();
  expect(state.writes.filter((w) => w.method.includes('createRecord'))).toHaveLength(0);
});

test('blocking a request writes a block and removes it', async ({ page }) => {
  const { state } = await mockBluesky(page);
  const writes = await mockChat(page);
  await openMessages(page);
  await page.getByRole('radio', { name: /^Requests/ }).click();
  await page.getByRole('button', { name: 'Block Diego' }).click();
  await page.getByRole('dialog', { name: 'Block' }).getByRole('button', { name: 'Block' }).click();
  await expect(page.getByText('No message requests')).toBeVisible();
  await expect.poll(() => state.writes.find((w) => w.method.includes('createRecord'))?.body?.record?.subject).toBe('did:plc:peer8');
  await expect.poll(() => writes.find((w) => w.method === 'leaveConvo')?.body).toEqual({ convoId: 'c5' });
});

test('"New message": frequent people, people you follow, search, and a lock for who doesn\'t take messages', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  const bob = { did: 'did:plc:testuser2', handle: 'bob.mock.test', displayName: 'Bob Mock' };
  await page.route(/app\.bsky\.actor\.searchActors/, (route) => route.fulfill(reply({ actors: [
    { ...bob, viewer: { followedBy: 'at://did:plc:testuser2/app.bsky.graph.follow/1' } },
    { did: 'did:plc:closed', handle: 'closed.mock.test', displayName: 'Closed Account', associated: { chat: { allowIncoming: 'none' } }, viewer: {} },
  ] })));
  await page.route(/chat\.bsky\.convo\.getConvoForMembers/, (route) => route.fulfill(reply({ convo: {
    id: 'c9', rev: '1', members: [me, bob], muted: false, unreadCount: 0, status: 'accepted',
  } })));
  await openMessages(page);

  await page.getByRole('button', { name: 'New message' }).click();
  const drawer = page.getByRole('dialog', { name: 'New message' });
  const frequent = drawer.getByRole('region', { name: 'Frequent' });
  await expect(frequent.getByRole('button')).toHaveCount(5); // accepted chats only (no request)
  await expect(drawer.getByRole('region', { name: 'Following' })).toContainText('Bob Mock');

  // Back closes it.
  await page.goBack();
  await expect(drawer).toHaveCount(0);

  // A frequent person opens their existing chat.
  await page.getByRole('button', { name: 'New message' }).click();
  await frequent.getByRole('button', { name: /Lucía/ }).click();
  await expect(page.getByPlaceholder('Message...')).toBeVisible();
  await expect(page.getByRole('button', { name: /Lucía Fernández/ })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();

  // Search: someone new starts a chat; someone who doesn't take messages is locked.
  await page.getByRole('button', { name: 'New message' }).click();
  await drawer.getByPlaceholder('Search people').fill('o');
  const people = drawer.getByRole('region', { name: 'People' });
  await expect(people.getByRole('button', { name: "Closed Account, Doesn't take messages" })).toHaveAttribute('aria-disabled', 'true');
  await people.getByRole('button', { name: "Closed Account, Doesn't take messages" }).click({ force: true });
  await expect(drawer).toBeVisible();
  await people.getByRole('button', { name: 'Bob Mock' }).click();
  await expect(page.getByPlaceholder('Message...')).toBeVisible();
  await expect(page.getByRole('button', { name: /Bob Mock/ })).toBeVisible();
});

test('turning Demo Messages on in Settings fills Messages right away', async ({ page }) => {
  await mockBluesky(page);
  await openMessages(page);
  await expect(page.getByText('No messages yet')).toBeVisible();
  await page.getByRole('button', { name: 'Open menu' }).first().click();
  await page.getByText('Settings', { exact: true }).first().click();
  await expect(page.getByPlaceholder('Search preferences...')).toBeInViewport();
  await page.getByPlaceholder('Search preferences...').fill('demo');
  const toggle = page.getByRole('button', { name: /^Demo Messages/ });
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(row(page, 'Lucía Fernández')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Requests (2)' })).toBeVisible();
});

test('a person who only takes messages from people they follow shows a lock; a failed start says why', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  await page.route(/app\.bsky\.actor\.searchActors/, (route) => route.fulfill(reply({ actors: [
    // No chat setting: Bluesky's default is "people they follow" (and they don't follow me).
    { did: 'did:plc:quiet', handle: 'quiet.mock.test', displayName: 'Quiet Person', viewer: {} },
    { did: 'did:plc:friend', handle: 'friend.mock.test', displayName: 'Friend', viewer: { followedBy: 'at://did:plc:friend/app.bsky.graph.follow/1' } },
  ] })));
  await page.route(/chat\.bsky\.convo\.getConvoForMembers/, (route) => route.fulfill({
    status: 400, headers: CORS_HEADERS, contentType: 'application/json',
    body: JSON.stringify({ error: 'InvalidRequest', message: 'recipient requires incoming messages to come from someone they follow' }),
  }));
  await openMessages(page);
  await page.getByRole('button', { name: 'New message' }).click();
  const drawer = page.getByRole('dialog', { name: 'New message' });
  await drawer.getByPlaceholder('Search people').fill('q');
  const people = drawer.getByRole('region', { name: 'People' });
  await expect(people.getByRole('button', { name: 'Quiet Person, Only people they follow' })).toHaveAttribute('aria-disabled', 'true');
  await people.getByRole('button', { name: 'Friend' }).click();
  await expect(page.getByRole('alert')).toHaveText('They only take messages from people they follow');
});

// Dock design "S1" (owner 2026-12-08, docs/history/design/dock/options-4.png): the red dot on Messages and the side
// menu's badge count only unread messages in accepted conversations that aren't muted — never requests.
test('the dock’s red dot and the menu’s badge count only real unread messages, not requests', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  // Lucía: 2 unread; Tomás: 1; Mateo: 1 but muted; Diego's request: 1 (neither counts) → 3.
  const unread: Record<string, number> = { c0: 2, c4: 1, c1: 1, c5: 1 };
  const convos = CONVOS.map((c) => ({ ...c, unreadCount: unread[c.id] ?? 0, muted: c.id === 'c1' }));
  await page.route(/chat\.bsky\.convo\.listConvos/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS });
    const params = new URL(route.request().url()).searchParams;
    return route.fulfill(reply({ convos: convos.filter((c) =>
      (params.get('readState') !== 'unread' || c.unreadCount > 0) && (!params.get('status') || c.status === params.get('status'))) }));
  });
  const reads: string[] = [];
  await page.route(/chat\.bsky\.convo\.updateRead/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS_HEADERS });
    const { convoId } = route.request().postDataJSON();
    reads.push(convoId);
    const convo = convos.find((c) => c.id === convoId)!;
    convo.unreadCount = 0;
    return route.fulfill(reply({ convo }));
  });

  const messagesButton = page.locator('[data-dock-page="2"]');
  const dot = messagesButton.locator('[data-dock-dot]');
  const menuBadge = async () => {
    await page.getByRole('button', { name: 'Open menu' }).first().click();
    const row = page.locator('button').filter({ hasText: /^Messages/ }).first();
    await expect(row).toBeVisible();
    const text = (await row.innerText()).replace('Messages', '').trim();
    await page.keyboard.press('Escape');
    await expect(row).not.toBeInViewport();
    return text;
  };
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await expect(dot).toBeVisible();
  await expect.poll(menuBadge).toBe('3');
  // Home is solid, the others thin outlines; no glow.
  const look = await page.locator('[data-dock-page]').evaluateAll((buttons) => buttons.map((b) => {
    const path = b.querySelector('svg path, svg circle')!;
    return { active: b.hasAttribute('data-dock-current'), fill: getComputedStyle(path).fill, filter: getComputedStyle(b.querySelector('svg')!).filter };
  }));
  expect(look[0]).toMatchObject({ active: true, filter: 'none' });
  expect(look[0].fill).not.toBe('none');
  for (const other of look.slice(1)) expect(other).toMatchObject({ active: false, fill: 'none', filter: 'none' });

  // On Messages the dot stays.
  await messagesButton.click();
  await expect(page.getByRole('button', { name: 'Search messages' })).toBeInViewport();
  await expect(messagesButton).toHaveAttribute('data-dock-current', 'true');
  await expect(dot).toBeVisible();

  // Reading Lucía's chat leaves Tomás's message: still on.
  await row(page, 'Lucía Fernández').locator('[role="button"]').first().click();
  await expect.poll(() => reads).toContain('c0');
  await page.waitForTimeout(3500);
  await expect(dot).toBeVisible();
  await page.goBack();
  // Reading Tomás's: only the muted chat and the request are unread → off, and it stays off.
  await row(page, 'Tomás Ibarra').locator('[role="button"]').first().click();
  await expect.poll(() => reads).toContain('c4');
  await expect(dot).toHaveCount(0);
  await page.waitForTimeout(3500);
  await expect(dot).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1500);
  await expect(dot).toHaveCount(0);
  expect(await menuBadge()).toBe('');
});

test('an empty chat shows "No messages yet" in the middle; with the keyboard up the header stays in sight', async ({ page }) => {
  // A phone browser's keyboard: the page keeps its size, only the visible part shrinks and slides up.
  await page.addInitScript(() => {
    const vv = Object.assign(new EventTarget(), { height: window.innerHeight, offsetTop: 0, width: window.innerWidth, offsetLeft: 0, pageTop: 0, pageLeft: 0, scale: 1 });
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true });
    (window as any).__keyboard = (h: number, top: number) => { vv.height = window.innerHeight - h; vv.offsetTop = top; vv.dispatchEvent(new Event('resize')); };
  });
  await mockBluesky(page);
  const chat = await mockChat(page);
  chat.chat.messages = [];
  await openMessages(page);
  await openLuciaChat(page);
  const empty = page.locator('[data-chat-empty]');
  await expect(empty).toBeVisible();
  const box = (await empty.locator('svg').boundingBox())!;
  const vp = page.viewportSize()!;
  expect(Math.abs(box.x + box.width / 2 - vp.width / 2)).toBeLessThan(3);
  expect(Math.abs(box.y + box.height + 20 - vp.height / 2)).toBeLessThan(60);

  const back = page.getByRole('button', { name: 'Back' }).last();
  const before = (await back.boundingBox())!.y;
  await page.evaluate(() => (window as any).__keyboard(320, 180));
  // The app follows what is visible: as tall as it, moved down by as much as the browser slid the page up.
  await expect.poll(async () => (await back.boundingBox())!.y).toBeCloseTo(before + 180, 0);
  const input = (await page.getByPlaceholder('Message...').boundingBox())!;
  expect(input.y + input.height).toBeLessThanOrEqual(180 + vp.height - 320 + 1);
  await page.evaluate(() => (window as any).__keyboard(0, 0));
  await expect.poll(async () => (await back.boundingBox())!.y).toBeCloseTo(before, 0);
});

// Owner 2026-12-17: after leaving a chat with the dock, swipes on the profile opened the menu or the notifications
// instead of changing its tabs (the chat stays open behind, on Messages, and its swipes were taken for every page).
test('a chat left open on Messages does not take the swipes of another page', async ({ page }) => {
  await mockBluesky(page);
  await mockChat(page);
  await openMessages(page);
  await openLuciaChat(page);
  await page.locator('div[class*="z-[66]"] button').nth(4).click();
  await page.waitForTimeout(900);
  expect(await currentTab(page)).toBe(3);
  const activeTab = () => page.evaluate(() => [...document.querySelectorAll('[data-profile-tabs] button[aria-pressed="true"]')]
    .find((b) => b.getBoundingClientRect().width > 0)?.getAttribute('aria-label'));
  expect(await activeTab()).toBe('Posts');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 330, y: 450 }] });
  for (let i = 1; i <= 10; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 330 - 25 * i, y: 450 }] });
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(120);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(800);
  expect(await activeTab()).toBe('Reposts');
  await expect(page.getByRole('button', { name: 'Close notifications' })).toBeHidden();
});
