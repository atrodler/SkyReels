/**
 * Notifications of the phone in the Android app, also with the app closed (owner 2027-01-02, docs/specs/navigation.md,
 * *Alerts on the phone*): the page's side of android/.../AlertsPlugin.java. What is new is worked out in `alertCheck.ts`.
 * In a browser everything here does nothing.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { accountLocal } from '../utils/accountStorage';

export interface PhoneAlert {
    /** One alert on the phone for each tag: a newer one takes its place. */
    tag: string;
    title: string;
    body?: string;
    picture?: string;
    /** Android's own categories, each with its sound in the phone's settings. */
    channel: 'talk' | 'messages' | 'activity';
    /** ISO time of the newest thing in it. */
    at: string;
    opens: AlertTarget;
}
/** What a tap on an alert opens: the notification itself, a chat with someone, or else a place of the app. */
export interface AlertTarget { did: string; path: string; notification?: string; chatWith?: string }

interface AlertsPlugin {
    status(): Promise<{ on: boolean }>;
    setOn(options: { on: boolean }): Promise<{ on: boolean }>;
    /** Takes away the alerts whose tag starts with one of these. */
    clear(options: { tags: string[] }): Promise<void>;
    /** The answer to a `check`. */
    done(options: { alerts: string }): Promise<void>;
    addListener(event: 'check', listener: () => void): Promise<PluginListenerHandle>;
    addListener(event: 'opened', listener: (e: { target: string }) => void): Promise<PluginListenerHandle>;
}
const plugin = registerPlugin<AlertsPlugin>('Alerts');
export const hasPhoneAlerts = Capacitor.isPluginAvailable('Alerts');

// -- What was already told, per account --
const SINCE = 'skyreels_alerts_since';
export type Since = { notifications: string; messages: string };
export const readSince = (): Since | null => { try { return JSON.parse(accountLocal.getItem(SINCE) ?? 'null'); } catch { return null; } };
export const saveSince = (since: Since) => accountLocal.setItem(SINCE, JSON.stringify(since));
/** What there is now has been seen in the app: only what comes later is told. */
const startFromNow = () => { const now = new Date().toISOString(); saveSince({ notifications: now, messages: now }); };

// -- The switch --
let on = false;
const listeners = new Set<() => void>();
const setState = (next: boolean) => { on = next; listeners.forEach((l) => l()); };
const readStatus = () => { void plugin.status().then((s) => setState(s.on)).catch(() => { /* an older APK */ }); };
export const usePhoneAlertsOn = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => on);
/** False when the phone doesn't allow the app's notifications. */
export const setPhoneAlerts = async (next: boolean): Promise<boolean> => {
    if (next) startFromNow();
    setState((await plugin.setOn({ on: next })).on);
    return on === next;
};

/** Seen in the app: their alerts go away. */
export const clearPhoneAlerts = (...tags: string[]) => { if (hasPhoneAlerts) void plugin.clear({ tags }).catch(() => { /* an older APK */ }); };

/** While the app is there: looks for news when the phone asks, and opens what an alert is about. */
export const usePhoneAlerts = (ready: boolean, findAlerts: () => Promise<PhoneAlert[]>, onOpen: (target: AlertTarget) => void) => {
    const now = useRef({ findAlerts, onOpen });
    now.current = { findAlerts, onOpen };
    useEffect(() => {
        if (!hasPhoneAlerts || !ready) return;
        readStatus();
        const listening = [
            plugin.addListener('check', () => { void now.current.findAlerts().catch(() => []).then((alerts) => plugin.done({ alerts: JSON.stringify(alerts) })); }),
            plugin.addListener('opened', ({ target }) => now.current.onOpen(JSON.parse(target))),
        ];
        // Back in the app: the phone's own settings may have changed. Leaving it: what there was has been seen.
        const onVisibility = () => { if (!document.hidden) readStatus(); else if (on) startFromNow(); };
        document.addEventListener('visibilitychange', onVisibility);
        return () => { document.removeEventListener('visibilitychange', onVisibility); listening.forEach((l) => void l.then((h) => h.remove())); };
    }, [ready]);
};
