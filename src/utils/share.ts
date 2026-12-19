import { Capacitor } from '@capacitor/core';
import { Post, User, ErrorLike } from '../types';

/*
 * Share drawer helpers (design: docs/history/design/share/options-5.png + options-6.png Q1):
 * links to the post/profile on bsky.app, "Share to" apps (web share links that
 * open the app on a phone), the last apps used (this device only), the phone's
 * own share menu and the clipboard.
 */

const isNative = Capacitor.isNativePlatform();

const handleOrDid = (user: User) => (user.handle && user.handle !== 'handle.invalid' ? user.handle : user.id);

/** The post on bsky.app: opens in any browser or in the Bluesky app. */
export const postLink = (post: Post) => {
    const rkey = (post.uri || post.id).split('/').pop();
    return `https://bsky.app/profile/${handleOrDid(post.author)}/post/${rkey}`;
};
export const profileLink = (user: User) => `https://bsky.app/profile/${handleOrDid(user)}`;

/** A custom feed to share: what the Share drawer needs from the feed details drawer. */
export interface SharedFeed { uri: string; name: string; avatar?: string; creatorHandle?: string; creatorDid?: string }
/** The feed on bsky.app: /profile/{creator}/feed/{rkey}. */
export const feedLink = (feed: SharedFeed) => {
    const parts = String(feed.uri || '').split('/');
    const who = feed.creatorHandle && feed.creatorHandle !== 'handle.invalid' ? feed.creatorHandle : parts[2];
    return `https://bsky.app/profile/${who}/feed/${parts[4] || ''}`;
};

export interface ShareApp {
    id: string;
    name: string;
    /** The web address that opens the app (or its site) with the link ready to send. */
    href: (url: string) => string;
    /**
     * On Android: the app's own address, so the phone opens the app directly
     * instead of a browser tab (it falls back to `href` when the app isn't installed).
     */
    android?: { scheme: string; pkg: string; path: (url: string) => string };
}

const enc = encodeURIComponent;

/** Only the link is shared, never the post's text (owner 2026-12-06). */
export const SHARE_APPS: ShareApp[] = [
    { id: 'whatsapp', name: 'WhatsApp', href: (u) => `https://wa.me/?text=${enc(u)}`,
        android: { scheme: 'whatsapp', pkg: 'com.whatsapp', path: (u) => `send?text=${enc(u)}` } },
    { id: 'telegram', name: 'Telegram', href: (u) => `https://t.me/share/url?url=${enc(u)}`,
        android: { scheme: 'tg', pkg: 'org.telegram.messenger', path: (u) => `msg_url?url=${enc(u)}` } },
    { id: 'x', name: 'X', href: (u) => `https://x.com/intent/post?url=${enc(u)}`,
        android: { scheme: 'twitter', pkg: 'com.twitter.android', path: (u) => `post?message=${enc(u)}` } },
    { id: 'facebook', name: 'Facebook', href: (u) => `https://www.facebook.com/sharer/sharer.php?u=${enc(u)}` },
    { id: 'threads', name: 'Threads', href: (u) => `https://www.threads.net/intent/post?text=${enc(u)}` },
    { id: 'reddit', name: 'Reddit', href: (u) => `https://www.reddit.com/submit?url=${enc(u)}` },
    { id: 'linkedin', name: 'LinkedIn', href: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(u)}` },
    { id: 'email', name: 'Email', href: (u) => `mailto:?subject=SkyReels&body=${enc(u)}` },
    { id: 'sms', name: 'SMS', href: (u) => `sms:?&body=${enc(u)}` },
];

const isAndroidBrowser = () => !isNative && /Android/i.test(navigator.userAgent);

/**
 * Android's "intent:" address: Chrome opens the installed app straight away, or the
 * web address when it isn't installed. (A page can't list the apps a phone has.)
 */
const androidIntent = (app: ShareApp, url: string) => {
    const a = app.android!;
    return `intent://${a.path(url)}#Intent;scheme=${a.scheme};package=${a.pkg};S.browser_fallback_url=${enc(app.href(url))};end`;
};

/**
 * Opens an app with the link: on an Android phone its own app directly when it has
 * one; otherwise web links in a new tab (the phone may hand them to the app) and
 * mailto:/sms: in place.
 */
export const openShareApp = (app: ShareApp, url: string) => {
    const href = app.android && isAndroidBrowser() ? androidIntent(app, url) : app.href(url);
    if (/^https?:/.test(href)) window.open(href, '_blank', 'noopener,noreferrer');
    else window.location.href = href;
    rememberApp(app.id);
};

// ── The apps used last (this device only) ──
const RECENT_KEY = 'skyreels_share_recent';
const RECENT_SHOWN = 2;

export const recentApps = (): ShareApp[] => {
    try {
        const ids: string[] = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
        return ids.map(id => SHARE_APPS.find(a => a.id === id)).filter((a): a is ShareApp => !!a).slice(0, RECENT_SHOWN);
    } catch { return []; }
};
const rememberApp = (id: string) => {
    try {
        const ids: string[] = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
        localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...ids.filter(x => x !== id)].slice(0, SHARE_APPS.length)));
    } catch { /* storage off: no recents */ }
};

// ── Clipboard ──
export const copyText = async (text: string) => {
    try {
        await navigator.clipboard.writeText(text);
        return;
    } catch { /* older browsers / no permission: the textarea way */ }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (!ok) throw new Error('Copy failed');
};

// ── The phone's own share menu ──
/** Whether this browser/app can open the system share menu. */
export const canSystemShare = () => isNative || typeof navigator.share === 'function';

/** Opens the system share menu. Resolves false when it isn't available; a cancel is not an error. */
export const systemShare = async (data: { title?: string; text?: string; url?: string }) => {
    try {
        if (isNative) {
            const { Share } = await import('@capacitor/share');
            await Share.share({ ...data, dialogTitle: data.title });
            return true;
        }
        if (typeof navigator.share !== 'function') return false;
        await navigator.share(data);
        return true;
    } catch (e) {
        const err = e as ErrorLike;
        if (err?.name === 'AbortError' || /cancel/i.test(String(err?.message))) return true;
        throw e;
    }
};

const blobToBase64 = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
});

/** Shares an image file through the system menu (falls back to saving it). Resolves 'shared' or 'saved'. */
export const shareImage = async (blob: Blob, fileName: string, title: string): Promise<'shared' | 'saved'> => {
    if (isNative) {
        const { Filesystem, Directory } = await import('@capacitor/filesystem');
        const { Share } = await import('@capacitor/share');
        const { uri } = await Filesystem.writeFile({ path: fileName, data: await blobToBase64(blob), directory: Directory.Cache });
        try { await Share.share({ title, files: [uri], dialogTitle: title }); }
        catch (e) { if (!/cancel/i.test(String((e as ErrorLike)?.message))) throw e; }
        return 'shared';
    }
    const file = new File([blob], fileName, { type: blob.type });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title }); }
        catch (e) { if ((e as ErrorLike)?.name !== 'AbortError') throw e; }
        return 'shared';
    }
    await saveImage(blob, fileName);
    return 'saved';
};

/** Saves an image: a download in the browser, the Documents folder in the Android app. */
export const saveImage = async (blob: Blob, fileName: string) => {
    if (isNative) {
        const { Filesystem, Directory } = await import('@capacitor/filesystem');
        await Filesystem.writeFile({ path: `SkyReels/${fileName}`, data: await blobToBase64(blob), directory: Directory.Documents, recursive: true });
        return;
    }
    const href = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = href;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 10_000);
};
