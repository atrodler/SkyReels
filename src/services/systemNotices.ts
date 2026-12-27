import { useSyncExternalStore } from 'react';
import type { Notification as AppNotification } from '../types';

/** Notices of the computer itself while the app is open in the background (big screens, owner 2026-12-27, idea 10): off until
 *  its switch in Settings → Notifications is turned on, which is when the browser asks for permission. On this device. */
const KEY = 'skyreels_system_notices';
export const canNotify = () => typeof window !== 'undefined' && 'Notification' in window && window.isSecureContext;
let on = (() => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } })();
const listeners = new Set<() => void>();
const isOn = () => on && canNotify() && Notification.permission === 'granted';
export const useSystemNotices = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, isOn);

/** Turns them on or off; false when the browser doesn't allow them. */
export const setSystemNotices = async (next: boolean): Promise<boolean> => {
    if (next && (!canNotify() || (await Notification.requestPermission()) !== 'granted')) return false;
    on = next;
    try { localStorage.setItem(KEY, next ? '1' : '0'); } catch { /* only until the page closes */ }
    listeners.forEach((l) => l());
    return true;
};

/** What a notification says, after the person's name; the ones without words of their own aren't shown. */
const SAYS: Partial<Record<AppNotification['type'], string>> = {
    LIKE: 'liked your post', COMMENT: 'replied to you', FOLLOW: 'followed you', REPOST: 'reposted your post', QUOTE: 'quoted you',
    MENTION: 'mentioned you', POST: 'posted', STARTERPACK: 'joined with your starter pack', VERIFIED: 'verified you',
};
export const wordsOf = (n: AppNotification): string | null => {
    const says = SAYS[n.type];
    return says ? `${n.user.displayName || n.user.handle} ${says}` : null;
};

export const showSystemNotice = (title: string, { body, icon, tag, onClick }: { body?: string; icon?: string; tag: string; onClick: () => void }) => {
    const options = { body, icon: icon || '/icon-192.png', tag };
    try {
        const notice = new Notification(title, options);
        notice.onclick = () => { window.focus(); notice.close(); onClick(); };
    } catch {
        // Android only shows them through the service worker (a tap brings the app back, public/sw.js).
        navigator.serviceWorker?.ready.then((r) => r.showNotification(title, options)).catch(() => { /* none, then */ });
    }
};
