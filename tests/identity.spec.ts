import { test, expect, type Page } from '@playwright/test';
import { mockBluesky, ALICE, BOB, NOW } from './mockBluesky';

// The Network identity drawer (docs/specs/profile.md, *Network identity*; docs/history/design/identity/options-2.png).

const ago = (days: number) => new Date(NOW.getTime() - days * 86_400_000).toISOString();
const HOST = 'morel.us-east.host.bsky.network';
const op = (days: number, handle: string, pds = `https://${HOST}`) => ({ createdAt: ago(days), nullified: false, operation: { type: 'plc_operation', alsoKnownAs: [`at://${handle}`], services: { atproto_pds: { endpoint: pds } } } });
const LOG = [op(900, 'old-name.bsky.social'), op(800, ALICE.handle), op(300, ALICE.handle, 'https://pds.mock.test'), op(100, ALICE.handle)];

interface Network { log: object[] | 'down'; resolvesTo: string | null; account: object; relayHost: string; hostDown: boolean }

/** Opens my profile's identity drawer; `net` can be changed afterwards. */
const open = async (page: Page, over: Partial<Network> = {}) => {
  await mockBluesky(page);
  const net: Network = { log: LOG, resolvesTo: ALICE.did, account: { did: ALICE.did, active: true }, relayHost: 'active', hostDown: false, ...over };
  const asked: string[] = [];
  const json = (body: object, status = 200) => ({ status, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(/plc\.directory\/.*\/log\/audit/, (r) => { asked.push('log'); return net.log === 'down' ? r.abort() : r.fulfill(json(net.log)); });
  await page.route(/identity\.resolveHandle/, (r) => { asked.push('handle'); return r.fulfill(net.resolvesTo ? json({ did: net.resolvesTo }) : json({ error: 'InvalidRequest', message: 'Unable to resolve handle' }, 400)); });
  await page.route(/sync\.getRepoStatus/, (r) => { asked.push(new URL(r.request().url()).hostname); return net.hostDown ? r.abort() : r.fulfill(json(net.account)); });
  await page.route(/sync\.getHostStatus/, (r) => { asked.push('relay'); return r.fulfill(json({ status: net.relayHost })); });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  expect(asked.filter((a) => a !== 'handle')).toEqual([]); // nothing is asked until the drawer opens
  await page.locator('div[class*="z-[66]"] button').nth(4).click();
  await page.getByRole('button', { name: 'Identity details' }).filter({ visible: true }).first().click();
  await expect(page.getByRole('button', { name: 'Check again' })).toBeEnabled();
  return { net, asked };
};
const row = (page: Page, title: string) => page.locator(`[data-identity-row="${title}"]`);
const DID = 'Decentralized ID (DID)', PDS = 'Personal Data Server (PDS)';

test('all in order: real data, a green sign on each row and no notice', async ({ page }) => {
  await open(page);
  await expect(row(page, DID)).toContainText(`${ALICE.did}Active account`);
  await expect(row(page, 'Handle')).toContainText('It leads to this account');
  await expect(row(page, PDS)).toContainText(new RegExp(`${HOST}Online · \\d+ ms · run by Bluesky`));
  for (const title of [DID, 'Handle', PDS]) await expect(row(page, title)).toHaveAttribute('data-sign', 'ok');
  await expect(page.locator('[data-identity-drawer]').getByRole('alert')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Check again' })).toContainText('Checked just now');
  // The server's name isn't cut.
  expect(await row(page, PDS).getByText(HOST).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test('the history opens with a tap; old handles are never shown', async ({ page }) => {
  await open(page);
  const history = row(page, 'History');
  await expect(history).toContainText('3 changes · last one Oct 2025');
  await expect(history.getByRole('button')).toHaveAttribute('aria-expanded', 'false');
  await history.getByRole('button').click();
  await expect(history.locator('li')).toHaveText([/Moved to Bluesky’s servers/, /Moved to an independent server/, /Started using a domain as handle/, /Account created/]);
  await expect(history.locator('li').last()).toBeInViewport();
  await expect(page.getByText('old-name')).toHaveCount(0);
});

test('a handle that belongs to another account: red, with a notice on top', async ({ page }) => {
  await open(page, { resolvesTo: BOB.did });
  await expect(row(page, 'Handle')).toHaveAttribute('data-sign', 'bad');
  await expect(row(page, 'Handle')).toContainText('Belongs to another account');
  await expect(page.locator('[data-identity-drawer]').getByRole('alert')).toContainText('This handle isn’t theirs');
});

test('facts to weigh are amber, without a notice', async ({ page }) => {
  await open(page, { log: [op(5, 'a.bsky.social'), op(3, ALICE.handle)], resolvesTo: null, account: { active: false, status: 'deactivated' } });
  await expect(row(page, 'History')).toContainText('5 days ago · 1 change since');
  await expect(row(page, 'Handle')).toContainText('The domain points nowhere now');
  await expect(row(page, DID)).toContainText('Deactivated for now');
  for (const title of [DID, 'Handle', 'History']) await expect(row(page, title)).toHaveAttribute('data-sign', 'warn');
  await expect(page.locator('[data-identity-drawer]').getByRole('alert')).toHaveCount(0);
});

test('a suspended account: red', async ({ page }) => {
  await open(page, { account: { active: false, status: 'suspended' } });
  await expect(row(page, DID)).toHaveAttribute('data-sign', 'bad');
  await expect(page.locator('[data-identity-drawer]').getByRole('alert')).toContainText('This account isn’t active');
});

test('an independent server is asked about at Bluesky’s relay', async ({ page }) => {
  const { net, asked } = await open(page, { log: [op(900, ALICE.handle, 'https://pds.mock.test')] });
  await expect(row(page, PDS)).toContainText('Online · independent');
  expect(asked).toContain('relay');
  expect(asked).not.toContain('pds.mock.test');
  net.relayHost = 'offline';
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(row(page, PDS)).toContainText('Offline · independent');
  await expect(row(page, PDS)).toHaveAttribute('data-sign', 'warn');
});

test('what can’t be checked is grey, never their fault; "Check again" fills it in', async ({ page }) => {
  const { net } = await open(page, { log: 'down' });
  for (const title of [DID, PDS]) {
    await expect(row(page, title)).toContainText('Couldn’t check it now');
    await expect(row(page, title)).toHaveAttribute('data-sign', 'none');
  }
  net.log = LOG;
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(row(page, DID)).toContainText('Active account');
  await expect(row(page, PDS)).toHaveAttribute('data-sign', 'ok');
  net.hostDown = true;
  await page.getByRole('button', { name: 'Check again' }).click();
  await expect(row(page, PDS)).toContainText('No answer · run by Bluesky');
});

test('"What is this?" explains the network and links to the public record', async ({ page }) => {
  await open(page);
  await expect(page.getByText('Federated Network')).toHaveCount(0);
  await page.getByRole('button', { name: 'What is this?' }).click();
  await expect(page.getByText('An open network')).toBeVisible();
  await expect(page.getByRole('link', { name: 'See the public record' })).toHaveAttribute('href', `https://web.plc.directory/did/${ALICE.did}`);
});

test('the "What is this?" box closes with a click anywhere outside it, and the drawer stays', async ({ page }) => {
  await open(page);
  const box = page.getByText('An open network');
  for (const outside of [() => page.getByText('Network Identity').click(), () => page.getByRole('button', { name: 'What is this?' }).click(), () => page.mouse.click(8, 8)]) {
    await page.getByRole('button', { name: 'What is this?' }).click();
    await expect(box).toBeVisible();
    // Inside: it stays.
    await box.click();
    await expect(box.locator('xpath=ancestor::*[@inert]')).toHaveCount(0);
    await outside();
    await expect(box.locator('xpath=ancestor::*[@inert]')).toHaveCount(1);
    await expect(row(page, PDS)).toBeInViewport();
    await page.waitForTimeout(350);
  }
});
