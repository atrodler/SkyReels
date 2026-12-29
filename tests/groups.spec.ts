import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, NOW } from './mockBluesky';

// Group chats (owner 2026-12-27, docs/history/design/messages-groups): the list (two photos + a counter), the chat
// (photo beside, name above), the invitation, the group's drawer (mine and someone else's) and creating one.

const HEADERS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization, atproto-proxy, atproto-accept-labelers, content-type' };
const DEFS = 'chat.bsky.convo.defs#';
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * 60000).toISOString();
const person = (n: number, handle: string, displayName: string) => ({ did: `did:plc:peer${n}`, handle, displayName, avatar: `https://img.mock.test/avatar-${n}.svg` });
const ME = { did: ALICE.did, handle: ALICE.handle, displayName: ALICE.displayName, avatar: ALICE.avatar };
const LUCIA = person(3, 'lucia.mock.test', 'Lucía Fernández');
const MATEO = person(4, 'mateo.mock.test', 'Mateo Ruiz');
const SOFI = person(6, 'sofi.mock.test', 'Sofi R.');
const TOMAS = person(7, 'tomas.mock.test', 'Tomás Ibarra');
const NORA = person(9, 'nora.mock.test', 'Nora');
const member = (p: typeof ME, role = 'standard', addedBy?: typeof ME) => ({ ...p, kind: { $type: 'chat.bsky.actor.defs#groupConvoMember', role, ...(addedBy ? { addedBy } : {}) } });
const message = (id: string, text: string, from: string, minutes: number, extra = {}) => ({ $type: `${DEFS}messageView`, id, rev: '1', text, sender: { did: from }, sentAt: ago(minutes), ...extra });
const notice = (id: string, type: string, minutes: number, data = {}) => ({ $type: `${DEFS}systemMessageView`, id, rev: '1', sentAt: ago(minutes), data: { $type: `${DEFS}systemMessageData${type}`, ...data } });

const mockGroups = async (page: Page, { mine = false, request = false } = {}) => {
  await mockBluesky(page);
  const state = {
    writes: [] as { method: string; body: any }[],
    fail: {} as Record<string, string>,
    members: mine
      ? [member(ME, 'owner'), member(LUCIA), member(SOFI), member(MATEO)]
      : [member(MATEO, 'owner'), member(ME, 'standard', MATEO), member(LUCIA), member(SOFI, 'standard', MATEO)],
    group: {
      $type: `${DEFS}groupConvo`, name: 'Salida del sábado', createdAt: '2026-01-20T10:00:00Z', memberCount: 4, memberLimit: 100,
      lockStatus: 'unlocked', lockStatusModerationOverride: false, ...(mine ? { joinRequestCount: 0 } : {}),
    } as any,
    status: request ? 'request' : 'accepted',
    muted: false,
    gone: false,
    asking: [TOMAS],
    messages: [
      notice('n0', 'AddMember', 42, { member: { did: SOFI.did }, addedBy: { did: MATEO.did }, role: 'standard' }),
      message('g0', 'Che, ¿salimos el sábado temprano?', MATEO.did, 40),
      message('g1', 'Yo llevo la carpa, ¿quién lleva luz?', MATEO.did, 39, { reactions: [LUCIA, SOFI].map((p) => ({ value: '❤️', sender: { did: p.did }, createdAt: ago(38) })) }),
      message('g2', 'Yo tengo dos linternas 🔦', LUCIA.did, 35),
      message('g3', 'Llevo mate y algo para comer', ME.did, 30),
      message('g4', 'Esa sirve, la mía no anda', SOFI.did, 25, { replyTo: message('g2', 'Yo tengo dos linternas 🔦', LUCIA.did, 35) }),
    ] as any[],
  };
  const convo = () => ({ id: 'group1', rev: '1', members: state.members, muted: state.muted, unreadCount: 0, status: state.status, kind: state.group, lastMessage: state.messages[state.messages.length - 1] });
  const direct = { id: 'c0', rev: '1', members: [ME, MATEO], muted: false, unreadCount: 1, status: 'accepted', kind: { $type: `${DEFS}directConvo` }, lastMessage: message('d0', 'Hola solo a vos', MATEO.did, 50) };
  const link = (patch: any) => { state.group.joinLink = { code: 'abc1234', enabledStatus: 'enabled', requireApproval: true, joinRule: 'anyone', createdAt: ago(1), ...state.group.joinLink, ...patch }; return { joinLink: state.group.joinLink }; };
  const answers: Record<string, (body: any) => unknown> = {
    listConvos: () => ({ convos: state.gone ? [direct] : [convo(), direct] }),
    getConvo: () => ({ convo: convo() }),
    getConvoMembers: () => ({ members: state.members }),
    getMessages: () => ({ messages: [...state.messages].reverse(), relatedProfiles: [ME, MATEO, LUCIA, SOFI, TOMAS] }),
    sendMessage: (b) => { const m = message(`s${state.messages.length}`, b.message.text, ME.did, 0, b.message.replyTo ? { replyTo: state.messages.find((x) => x.id === b.message.replyTo.messageId) } : {}); state.messages.push(m); return m; },
    acceptConvo: () => { state.status = 'accepted'; return { rev: '2' }; },
    leaveConvo: () => { state.gone = true; return { convoId: 'group1', rev: '2' }; },
    muteConvo: () => { state.muted = true; return { convo: convo() }; },
    updateRead: () => ({ convo: convo() }),
    lockConvo: () => { state.group.lockStatus = 'locked'; return { convo: convo() }; },
    unlockConvo: () => { state.group.lockStatus = 'unlocked'; return { convo: convo() }; },
    editGroup: (b) => { state.group.name = b.name; return { convo: convo() }; },
    removeMembers: (b) => { state.members = state.members.filter((m) => !b.members.includes(m.did)); state.group.memberCount--; return { convo: convo() }; },
    addMembers: () => ({ convo: convo() }),
    createJoinLink: (b) => link({ joinRule: b.joinRule, requireApproval: b.requireApproval }),
    editJoinLink: (b) => link({ joinRule: b.joinRule, requireApproval: b.requireApproval }),
    disableJoinLink: () => link({ enabledStatus: 'disabled' }),
    listJoinRequests: () => ({ requests: state.asking.map((p) => ({ convoId: 'group1', requestedBy: p, requestedAt: ago(5) })) }),
    updateJoinRequestsRead: () => ({}),
    approveJoinRequest: () => { state.asking = []; state.members.push(member(TOMAS)); state.group.memberCount++; return { convo: convo() }; },
    createGroup: (b) => {
      state.group = { ...state.group, name: b.name, memberCount: 1 + b.members.length };
      state.members = [member(ME, 'owner'), member(LUCIA)];
      state.messages = [];
      state.gone = false;
      return { convo: { ...convo(), lastMessage: undefined } };
    },
  };
  await page.route(/chat\.bsky\.(convo|group)\.\w+/, async (route) => {
    const r = route.request();
    if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: HEADERS });
    const method = new URL(r.url()).pathname.split('.').pop()!;
    if (!answers[method]) return route.fallback();
    const body = r.method() === 'POST' ? r.postDataJSON() : {};
    const json = (status: number, value: unknown) => route.fulfill({ status, headers: HEADERS, contentType: 'application/json', body: JSON.stringify(value) });
    if (r.method() === 'POST') state.writes.push({ method, body });
    if (state.fail[method]) return json(400, { error: state.fail[method], message: 'no' });
    return json(200, answers[method](body));
  });
  return state;
};
const openMessages = async (page: Page) => {
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await page.waitForTimeout(1200);
  await page.locator('[data-dock-page="2"]').click();
  await expect(page.getByRole('button', { name: 'Search messages' })).toBeInViewport();
  await page.waitForTimeout(400);
};
const groupRow = (page: Page) => page.locator('[data-convo-row="group1"]');
const openGroup = async (page: Page) => {
  await openMessages(page);
  await groupRow(page).locator('[role="button"]').first().click();
  await expect(page.getByPlaceholder('Message the group...')).toBeVisible();
};
const openDrawer = async (page: Page) => {
  await openGroup(page);
  await page.getByRole('button', { name: /Salida del sábado/ }).click();
  const drawer = page.getByRole('dialog', { name: 'Group' });
  await expect(drawer.locator('[data-group-person]').first()).toBeVisible();
  await page.waitForTimeout(450);
  return drawer;
};
const wrote = (state: { writes: { method: string; body: any }[] }, method: string) => state.writes.filter((w) => w.method === method).map((w) => w.body);

test('a group in the list has its own name, two photos, a counter and who wrote last; a chat with one of its people is apart', async ({ page }) => {
  await mockGroups(page);
  await openMessages(page);
  await expect(groupRow(page)).toContainText('Salida del sábado');
  await expect(groupRow(page)).toContainText('Sofi: Esa sirve, la mía no anda');
  await expect(groupRow(page).locator('[data-group-count]')).toHaveText('4');
  await expect(groupRow(page).locator('[data-group-picture] img')).toHaveCount(2);
  await expect(page.locator('[data-convo-row="c0"]')).toContainText('Mateo Ruiz');
  // Its people are not "Frequent" because of the group, nor is the group itself.
  await page.getByRole('button', { name: 'New message' }).click();
  await expect(page.getByRole('region', { name: 'Frequent' }).getByRole('button')).toHaveCount(1);
});

test('inside a group: names, photos, notices, what a message answers, and writing to everyone', async ({ page }) => {
  const state = await mockGroups(page);
  await openGroup(page);
  await expect(page.locator('[data-chat-notice="joined"]')).toHaveText('Mateo added Sofi');
  // One name and one photo per run of messages; none for mine.
  await expect(page.locator('[data-sender-name]')).toHaveText(['Mateo', 'Lucía', 'Sofi']);
  await expect(page.locator('[data-sender-photo]')).toHaveCount(3);
  await expect(page.locator('[data-message-id="g4"] [data-reply-quote]')).toContainText('Yo tengo dos linternas');
  await expect(page.locator('[data-message-id="g1"] [data-reaction]')).toContainText('2');
  // The photo ends level with the last bubble, whatever is under it.
  const gap = await page.locator('[data-message-id="g1"]').evaluate((el) => {
    const bottom = (s: string) => el.querySelector(s)!.getBoundingClientRect().bottom;
    return Math.abs(bottom('[data-sender-photo]') - bottom('[data-bubble]'));
  });
  expect(gap).toBeLessThan(1.5);

  await page.getByPlaceholder('Message the group...').fill('Yo llevo música');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.locator('[data-bubble="mine"]').last()).toHaveText('Yo llevo música');
  expect(wrote(state, 'sendMessage')[0].convoId).toBe('group1');

  // A notice that arrives brings the group's new name to the header.
  state.group.name = 'Salida del domingo';
  state.messages.push(notice('n1', 'EditGroup', 0, { oldName: 'Salida del sábado', newName: 'Salida del domingo' }));
  await expect(page.locator('[data-chat-notice="renamed"]')).toHaveText('The group is now called “Salida del domingo”');
  await expect(page.getByRole('button', { name: /Salida del domingo/ })).toBeVisible();

  await page.locator('[data-sender-photo]').first().click();
  await expect(page.locator('div[class*="z-[900]"]')).toBeVisible();
});

test('Reply in the message menu: the quote waits over the text field, can be cancelled, and goes with the message', async ({ page }) => {
  const state = await mockGroups(page);
  await openGroup(page);
  const reply = async (id: string) => {
    await page.locator(`[data-message-id="${id}"] [data-bubble]`).click({ button: 'right' });
    await page.getByRole('menuitem', { name: 'Reply' }).click();
  };
  const bar = page.locator('[data-replying-to]');
  const field = page.getByPlaceholder('Message the group...');
  await reply('g3');
  await expect(bar).toContainText('You');
  await expect(field).toBeFocused();
  // Escape takes the quote away, not the chat.
  await page.keyboard.press('Escape');
  await expect(bar).toHaveCount(0);
  await expect(field).toBeVisible();
  await reply('g3');
  await page.getByRole('button', { name: 'Cancel reply' }).click();
  await expect(bar).toHaveCount(0);
  await reply('g2');
  await expect(bar).toContainText('Lucía');
  await field.fill('Genial, gracias');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(bar).toHaveCount(0);
  await expect(page.locator('[data-bubble="mine"]').last()).toContainText('Genial, gracias');
  await expect(page.locator('[data-bubble="mine"]').last().locator('[data-reply-quote]')).toContainText('Yo tengo dos linternas');
  await field.fill('Otra cosa');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect.poll(() => wrote(state, 'sendMessage').map((b) => b.message)).toEqual([{ text: 'Genial, gracias', replyTo: { messageId: 'g2' } }, { text: 'Otra cosa' }]);
  // Nothing can be written in a closed group: no Reply.
  state.group.lockStatus = 'locked';
  state.messages.push(notice('n2', 'LockConvo', 0, { lockedBy: { did: MATEO.did } }));
  await expect(page.locator('[data-group-bar]')).toBeVisible();
  await page.locator('[data-message-id="g2"] [data-bubble]').click({ button: 'right' });
  await expect(page.getByRole('menuitem', { name: 'Copy text' })).toBeVisible();
  await expect(page.getByRole('menuitem', { name: 'Reply' })).toHaveCount(0);
});

test('added to a group: it waits in Requests; Join lets me write, Decline asks first', async ({ page }) => {
  const state = await mockGroups(page, { request: true });
  await openMessages(page);
  await expect(groupRow(page)).toHaveCount(0);
  await page.getByRole('radio', { name: /Requests/ }).click();
  const card = page.locator('[data-request="group1"]');
  await expect(card).toContainText('Group · 4 people');
  await expect(card.locator('[data-added-by]')).toHaveText('Mateo Ruiz added you to this group');
  await card.getByRole('button', { name: 'Decline' }).click();
  const sheet = page.getByRole('dialog', { name: 'Decline the invitation' });
  await sheet.getByRole('button', { name: 'Cancel' }).click();
  await expect(sheet).toHaveCount(0);
  expect(wrote(state, 'leaveConvo')).toHaveLength(0);
  // Reading it before joining: no text field yet.
  await card.getByRole('button', { name: /Open the message/ }).click();
  await expect(page.locator('[data-group-bar]')).toContainText('Join to write in this group');
  await page.getByRole('button', { name: 'Join', exact: true }).click();
  await expect(page.getByPlaceholder('Message the group...')).toBeVisible();
  expect(wrote(state, 'acceptConvo')).toEqual([{ convoId: 'group1' }]);
});

test("a group's drawer: its people, mute, report the group, leave; nothing of the owner's", async ({ page }) => {
  const state = await mockGroups(page);
  const drawer = await openDrawer(page);
  await expect(drawer.locator('[data-group-person]')).toHaveCount(4);
  await expect(drawer.locator('[data-group-person]').first()).toContainText('Owner');
  await expect(drawer.locator('[data-group-person]').filter({ hasText: 'Sofi' })).toContainText('added by Mateo');
  for (const name of ['Change the name', 'Add', 'Invite link', 'Close the group']) await expect(drawer.getByRole('button', { name, exact: true })).toHaveCount(0);
  await expect(drawer.getByRole('switch')).toHaveCount(0);
  await drawer.getByRole('button', { name: 'Mute' }).click();
  await expect(drawer.getByRole('button', { name: 'Unmute' })).toBeVisible();

  await drawer.getByRole('button', { name: 'Leave' }).click();
  const sheet = page.getByRole('dialog', { name: 'Leave the group' });
  await expect(sheet).toContainText('someone has to add you again');
  // Escape closes the question, not the drawer under it; back too.
  await page.waitForTimeout(450);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: 'Leave' }).click();
  await sheet.getByRole('button', { name: 'Leave' }).click();
  await expect(page.getByRole('button', { name: 'Search messages' })).toBeInViewport();
  await expect(groupRow(page)).toHaveCount(0);
  expect(wrote(state, 'leaveConvo')).toEqual([{ convoId: 'group1' }]);
  expect(wrote(state, 'lockConvo')).toHaveLength(0);
});

test('reporting a group sends the whole conversation in its owner\'s name', async ({ page }) => {
  await mockGroups(page);
  let sent: any;
  await page.route(/com\.atproto\.moderation\.createReport/, (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: HEADERS });
    sent = route.request().postDataJSON();
    return route.fulfill({ status: 200, headers: HEADERS, contentType: 'application/json', body: JSON.stringify({ id: 1, ...sent, reportedBy: ME.did, createdAt: ago(0) }) });
  });
  const drawer = await openDrawer(page);
  await drawer.getByRole('button', { name: 'Report' }).click();
  const report = page.getByRole('dialog', { name: 'Report group' });
  await expect(report).toContainText('Salida del sábado');
  await report.locator('button').filter({ hasText: /Spam|Misleading/ }).first().click();
  await report.locator('button').filter({ hasText: /Spam/ }).first().click();
  await report.getByRole('button', { name: /Send|Submit/ }).click();
  await expect.poll(() => sent?.subject).toEqual({ $type: 'chat.bsky.convo.defs#convoRef', did: MATEO.did, convoId: 'group1' });
});

test('my group: rename, remove someone, invite link and its rules, requests to join, close and open', async ({ page }) => {
  const state = await mockGroups(page, { mine: true });
  const drawer = await openDrawer(page);
  await expect(drawer.getByRole('button', { name: 'Report' })).toHaveCount(0);
  await drawer.getByRole('button', { name: 'Change the name' }).click();
  await drawer.getByRole('textbox', { name: 'Group name' }).fill('Campamento');
  await drawer.getByRole('button', { name: 'Save' }).click();
  await expect(drawer.getByRole('heading', { name: 'Campamento' })).toBeVisible();
  expect(wrote(state, 'editGroup')).toEqual([{ convoId: 'group1', name: 'Campamento' }]);

  await drawer.getByRole('button', { name: 'Options for Sofi R.' }).click();
  await drawer.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(drawer.locator('[data-group-person]')).toHaveCount(3);
  expect(wrote(state, 'removeMembers')).toEqual([{ convoId: 'group1', members: [SOFI.did] }]);

  await drawer.getByRole('switch', { name: 'Invite link' }).click();
  await expect(drawer).toContainText('bsky.app/chat/abc1234');
  expect(wrote(state, 'createJoinLink')).toEqual([{ convoId: 'group1', joinRule: 'anyone', requireApproval: true }]);
  await drawer.getByRole('switch', { name: 'Only people I follow' }).click();
  await expect(drawer).toContainText('People you follow · you approve each person');
  expect(wrote(state, 'editJoinLink')).toEqual([{ convoId: 'group1', joinRule: 'followedByOwner', requireApproval: true }]);

  await drawer.getByRole('button', { name: 'Requests to join' }).click();
  const requests = page.getByRole('dialog', { name: 'Requests to join' });
  await requests.getByRole('button', { name: 'Let in' }).click();
  await expect(requests).toContainText('No one is waiting');
  expect(wrote(state, 'approveJoinRequest')).toEqual([{ convoId: 'group1', member: TOMAS.did }]);
  // Back returns to the group, not to the chat.
  await page.goBack();
  await expect(drawer.locator('[data-group-person]')).toHaveCount(4);

  await drawer.getByRole('switch', { name: 'Close the group' }).click();
  await expect(drawer.getByRole('switch', { name: 'Close the group' })).toBeChecked();
  await page.goBack();
  await expect(page.locator('[data-group-bar]')).toContainText('nobody can write');
});

test('leaving a group of mine says it closes for good, and closes it before leaving', async ({ page }) => {
  const state = await mockGroups(page, { mine: true });
  const drawer = await openDrawer(page);
  await drawer.getByRole('button', { name: 'Leave' }).click();
  const sheet = page.getByRole('dialog', { name: 'Leave the group' });
  await expect(sheet).toContainText('closes it for good');
  await sheet.getByRole('button', { name: 'Close and leave' }).click();
  await expect(groupRow(page)).toHaveCount(0);
  await expect.poll(() => state.writes.map((w) => w.method).filter((m) => /lock|leave/.test(m))).toEqual(['lockConvo', 'leaveConvo']);
});

test('New group: a name and people; a lock for who takes no invites; a refusal says why; it opens when created', async ({ page }) => {
  const state = await mockGroups(page);
  await page.route(/app\.bsky\.actor\.searchActors/, (route) => route.fulfill({ status: 200, headers: HEADERS, contentType: 'application/json', body: JSON.stringify({ actors: [
    { ...LUCIA, viewer: {}, associated: { chat: { allowIncoming: 'all' } } },
    { ...NORA, viewer: { followedBy: 'at://did:plc:peer9/app.bsky.graph.follow/1' }, associated: { chat: { allowIncoming: 'all', allowGroupInvites: 'none' } } },
  ] }) }));
  await openMessages(page);
  await page.getByRole('button', { name: 'New message' }).click();
  await page.getByRole('button', { name: /New group/ }).click();
  const drawer = page.getByRole('dialog', { name: 'New group' });
  const create = drawer.getByRole('button', { name: 'Create' });
  await expect(create).toBeDisabled();
  await drawer.getByPlaceholder('Group name').fill('Cine');
  await drawer.getByPlaceholder('Search people').fill('a');
  await expect(drawer.getByRole('checkbox', { name: 'Nora, No group invites' })).toHaveAttribute('aria-disabled', 'true');
  await expect(create).toBeDisabled();
  await drawer.getByRole('checkbox', { name: 'Lucía Fernández' }).click();
  await expect(drawer.locator('[data-chosen]')).toContainText('Lucía');
  state.fail.createGroup = 'NewAccountCannotCreateGroup';
  await create.click();
  await expect(drawer.getByRole('alert')).toHaveText('Your account is too new to create groups');
  state.fail = {};
  await create.click();
  await expect(page.getByPlaceholder('Message the group...')).toBeVisible();
  await expect(page.getByRole('button', { name: /Cine.*2 people/ })).toBeVisible();
  expect(wrote(state, 'createGroup').pop()).toEqual({ name: 'Cine', members: [LUCIA.did] });
});
