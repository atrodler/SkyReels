import { readFileSync } from 'node:fs';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { mockBluesky } from './mockBluesky';

// The Android app's start (docs/specs/navigation.md, *The Android app's start*): Capacitor's own bridge script with a stand-in
// for the phone's side, which only writes down what the app asks for. The splash is a black page over everything until hidden.

const BRIDGE = readFileSync(path.resolve(import.meta.dirname, '../node_modules/@capacitor/android/capacitor/src/main/assets/native-bridge.js'), 'utf8');

const asAndroid = async (page: Page) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown> & { asked: string[] };
    w.asked = [];
    const bridge: { postMessage: (text: string) => void; onmessage?: (e: { data: string }) => void } = {
      postMessage: (text) => {
        const call = JSON.parse(text);
        if (!call.pluginId) return;
        w.asked.push(`${call.pluginId}.${call.methodName}`);
        // A listener is answered only when its event happens (the back button: never here).
        if (call.methodName === 'addListener') { if (call.options?.eventName === 'appUrlOpen') w.comeBack = (url: string) => bridge.onmessage?.({ data: JSON.stringify({ save: true, callbackId: call.callbackId, pluginId: 'App', methodName: 'addListener', success: true, data: { url } }) }); return; }
        setTimeout(() => bridge.onmessage?.({ data: JSON.stringify({ callbackId: call.callbackId, pluginId: call.pluginId, methodName: call.methodName, success: true, data: {} }) }));
      },
    };
    w.androidBridge = bridge;
    const methods = (names: string[]) => names.map((name) => ({ name, rtype: 'promise' }));
    w.Capacitor = { PluginHeaders: [
      { name: 'SplashScreen', methods: methods(['show', 'hide']) },
      { name: 'StatusBar', methods: methods(['setStyle', 'setBackgroundColor', 'setOverlaysWebView']) },
      { name: 'App', methods: [...methods(['exitApp', 'removeListener', 'getLaunchUrl']), { name: 'addListener', rtype: 'callback' }] },
      { name: 'Haptics', methods: methods(['impact']) },
    ] };
  });
  await page.addInitScript({ content: BRIDGE });
  return errors;
};
const asked = (page: Page) => page.evaluate(() => (window as unknown as { asked: string[] }).asked);

test('the Android app opens with no account on a new install: the splash goes with the first posts', async ({ page }) => {
  const errors = await asAndroid(page);
  await mockBluesky(page, { accounts: [] });
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await expect.poll(() => asked(page)).toContain('SplashScreen.hide');
  expect(await asked(page)).toContain('StatusBar.setOverlaysWebView');
  expect(await asked(page)).not.toContain('App.exitApp');
  expect(errors).toEqual([]);
});

test('with an account, the splash goes with the first posts, and also when the feed fails', async ({ page }) => {
  await asAndroid(page);
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  await expect.poll(() => asked(page)).toContain('SplashScreen.hide');

  await page.evaluate(() => indexedDB.databases().then((all) => all.forEach((d) => indexedDB.deleteDatabase(d.name!))));
  await page.route(/app\.bsky\.feed\.get(Timeline|Feed)\b/, (r) => r.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: '{}' }));
  await page.reload();
  await expect.poll(() => asked(page), { timeout: 15_000 }).toContain('SplashScreen.hide');
});

// Owner 2026-12-29: the Android app felt drawn with fewer frames. Its page is drawn whole again at each step of any animation.
test('in the Android app small buttons are plain glass, but what lies over a post (its buttons and pills, the feed tabs, the menu, the bell) keeps the frosted one; the web page keeps its own; the red dot beats three times on both', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  const menu = page.getByRole('button', { name: 'Open menu' }).first();
  const dot = page.locator('[data-unread-dot]').first();
  await expect(menu).toHaveCSS('backdrop-filter', /blur/);
  await expect(dot).toHaveCSS('animation-iteration-count', '3');
  await page.evaluate(() => { document.documentElement.dataset.androidApp = ''; });
  const post = page.locator('[data-active]').first();
  const frosted = [menu, page.getByRole('button', { name: 'Open notifications' }).first(), page.locator('[data-tight-text]').filter({ hasText: 'Following' }).first(),
    post.locator('[data-username-pill] > div').first(), post.locator('[data-more-pill]').first()];
  for (const piece of frosted) await expect(piece).toHaveCSS('backdrop-filter', /blur/);
  await expect(menu).toHaveCSS('background-color', 'rgba(0, 0, 0, 0.6)');
  expect(await post.evaluate((el) => [...el.querySelectorAll('[class*="backdrop-blur"]')].filter((e) => getComputedStyle(e).backdropFilter === 'none').length)).toBe(0);
  await expect(dot).toHaveCSS('animation-iteration-count', '3');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await expect(page.locator('[data-explore-header] > [data-bar-blur]')).toHaveCount(1);
  await page.locator('div[class*="z-[66]"] button').nth(4).click();
  await expect(page.locator('[data-profile-tile]').first()).toBeInViewport();
  const small = page.locator('.rounded-full[class*="backdrop-blur"]').filter({ visible: true });
  expect(await small.evaluateAll((all) => all.some((e) => !e.closest('[data-real-glass]') && getComputedStyle(e).backdropFilter === 'none'))).toBe(true);
});

// Owner 2026-12-29: the app had only the password sign-in. Bluesky's page opens in the phone's browser and comes back through an
// address only this app opens (services/oauth.ts).
test('the Android app signs in with Bluesky: it asks as itself, and the answer that comes back is used once', async ({ page }) => {
  await asAndroid(page);
  await mockBluesky(page, { accounts: [] });
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*' };
  const server = 'https://bsky.social';
  const answer = (body: object, status = 200) => ({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(`${server}/.well-known/oauth-protected-resource`, (r) => r.fulfill(answer({ resource: server, authorization_servers: [server] })));
  await page.route(`${server}/.well-known/oauth-authorization-server`, (r) => r.fulfill(answer({
    issuer: server, authorization_endpoint: `${server}/oauth/authorize`, token_endpoint: `${server}/oauth/token`, pushed_authorization_request_endpoint: `${server}/oauth/par`,
    require_pushed_authorization_requests: true, client_id_metadata_document_supported: true, authorization_response_iss_parameter_supported: true,
    response_types_supported: ['code'], grant_types_supported: ['authorization_code', 'refresh_token'], code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'], scopes_supported: ['atproto'], dpop_signing_alg_values_supported: ['ES256'], subject_types_supported: ['public'], response_modes_supported: ['query'],
  })));
  let asked = new URLSearchParams();
  await page.route(`${server}/oauth/par`, (r) => {
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    const body = r.request().postData() ?? '';
    asked = body.startsWith('{') ? new URLSearchParams(JSON.parse(body)) : new URLSearchParams(body);
    return r.fulfill(answer({ request_uri: 'urn:ietf:params:oauth:request_uri:one', expires_in: 300 }, 201));
  });
  let opened = '';
  // The phone's side opens the browser; the page stays.
  await page.route(`${server}/oauth/authorize**`, (r) => { opened = r.request().url(); return r.fulfill({ status: 204 }); });
  await page.goto('/');
  await page.locator('[data-logo-button]').click();
  await page.locator('[data-sign-in]').getByRole('button', { name: 'Sign in with Bluesky' }).click();
  await expect.poll(() => opened).toContain('client_id=https%3A%2F%2Fapp.skyreels-mock.com%2Foauth-client-metadata-android.json');
  expect(asked.get('redirect_uri')).toBe('com.skyreels-mock.app:/oauth');

  // The person said no there: back in the app, still without an account, with a clean address; the same answer again does nothing.
  const comeBack = () => page.evaluate((url) => (window as unknown as { comeBack: (url: string) => void }).comeBack(url), `com.skyreels-mock.app:/oauth?state=${asked.get('state')}&error=access_denied&iss=${encodeURIComponent(server)}`);
  let loads = 0;
  page.on('load', () => { loads++; });
  await comeBack();
  await expect.poll(() => loads).toBe(1);
  await expect(page.locator('[data-logo-button]')).toBeVisible();
  await expect.poll(() => new URL(page.url()).search).toBe('');
  await comeBack();
  await page.waitForTimeout(600);
  expect(loads).toBe(1);
});
