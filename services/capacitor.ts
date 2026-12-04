import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';
import { App as CapApp } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { readDeviceSettings } from '../utils/deviceSettings';

/**
 * Centralized Capacitor native bridge utilities.
 * All functions are safe to call on both web and native — they
 * silently no-op when running in a browser.
 */

const isNative = Capacitor.isNativePlatform();

// ── Status Bar ──────────────────────────────────────────────────

/** Make the status bar transparent and overlay it over the WebView. */
export const initStatusBar = async () => {
    if (!isNative) return;
    try {
        await StatusBar.setStyle({ style: Style.Dark });
        await StatusBar.setBackgroundColor({ color: '#00000000' });
        await StatusBar.setOverlaysWebView({ overlay: true });
    } catch (e) {
        console.debug('StatusBar init skipped', e);
    }
};

// ── Splash Screen ───────────────────────────────────────────────

/** Hide the native splash screen (call after React mounts + first data loads). */
export const hideSplash = async () => {
    if (!isNative) return;
    try {
        await SplashScreen.hide({ fadeOutDuration: 300 });
    } catch (e) {
        console.debug('SplashScreen hide skipped', e);
    }
};

// ── Haptics ─────────────────────────────────────────────────────

export const hapticLight = async () => {
    if (!isNative || !readDeviceSettings().haptics) return;
    try {
        await Haptics.impact({ style: ImpactStyle.Light });
    } catch {}
};

export const hapticMedium = async () => {
    if (!isNative || !readDeviceSettings().haptics) return;
    try {
        await Haptics.impact({ style: ImpactStyle.Medium });
    } catch {}
};

export const hapticHeavy = async () => {
    if (!isNative || !readDeviceSettings().haptics) return;
    try {
        await Haptics.impact({ style: ImpactStyle.Heavy });
    } catch {}
};

// ── Hardware Back Button ────────────────────────────────────────

/**
 * Register a listener for the Android hardware back button.
 * @param handler — Return `true` to indicate the event was handled.
 *   Return `false` to close the app. (Registering a listener turns off
 *   Android's default behavior, so closing must be done explicitly.)
 * @returns Cleanup function to remove the listener.
 */
export const onHardwareBack = (handler: () => boolean) => {
    if (!isNative) return () => {};

    const listener = CapApp.addListener('backButton', () => {
        if (!handler()) CapApp.exitApp();
    });

    return () => {
        listener.then(h => h.remove());
    };
};

// ── Bootstrap ───────────────────────────────────────────────────

/** Call once at app startup to configure all native APIs. */
export const initCapacitor = async () => {
    await initStatusBar();
};
