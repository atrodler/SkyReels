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
        if (call.methodName === 'addListener') return;
        setTimeout(() => bridge.onmessage?.({ data: JSON.stringify({ callbackId: call.callbackId, pluginId: call.pluginId, methodName: call.methodName, success: true, data: {} }) }));
      },
    };
    w.androidBridge = bridge;
    const methods = (names: string[]) => names.map((name) => ({ name, rtype: 'promise' }));
    w.Capacitor = { PluginHeaders: [
      { name: 'SplashScreen', methods: methods(['show', 'hide']) },
      { name: 'StatusBar', methods: methods(['setStyle', 'setBackgroundColor', 'setOverlaysWebView']) },
      { name: 'App', methods: [...methods(['exitApp', 'removeListener']), { name: 'addListener', rtype: 'callback' }] },
      { name: 'Haptics', methods: methods(['impact']) },
    ] };
  });
  await page.addInitScript({ content: BRIDGE });
  return errors;
};
const asked = (page: Page) => page.evaluate(() => (window as unknown as { asked: string[] }).asked);

test('the Android app shows the login page on a new install: the splash goes with no account', async ({ page }) => {
  const errors = await asAndroid(page);
  await mockBluesky(page, { accounts: [] });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Sign In' }).first()).toBeVisible();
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
test('in the Android app small buttons are plain glass and nothing pulses forever; the web page keeps its own', async ({ page }) => {
  await mockBluesky(page);
  await page.goto('/');
  await expect(page.getByText('A portrait photo with a caption').first()).toBeVisible();
  const menu = page.getByRole('button', { name: 'Open menu' }).first();
  const dot = page.locator('[data-unread-dot]').first();
  await expect(menu).toHaveCSS('backdrop-filter', /blur/);
  await expect(dot).toHaveCSS('animation-iteration-count', 'infinite');
  await page.evaluate(() => { document.documentElement.dataset.androidApp = ''; });
  await expect(menu).toHaveCSS('backdrop-filter', 'none');
  await expect(dot).toHaveCSS('animation-iteration-count', '3');
  await page.locator('div[class*="z-[66]"] button').nth(1).click();
  await expect(page.locator('[data-explore-header]')).toHaveCSS('backdrop-filter', 'blur(20px)');
});
