import { Capacitor } from '@capacitor/core';
import { Post, User } from '../types';

/*
 * Share drawer helpers (design: docs/design/share/options-5.png + options-6.png Q1):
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

export interface ShareApp {
    id: string;
    name: string;
    /** The address that opens the app with the link (and text) ready to send. */
    href: (url: string, text: string) => string;
}

const enc = encodeURIComponent;
const withText = (url: string, text: string) => (text ? `${text} ${url}` : url);

export const SHARE_APPS: ShareApp[] = [
    { id: 'whatsapp', name: 'WhatsApp', href: (u, t) => `https://wa.me/?text=${enc(withText(u, t))}` },
    { id: 'telegram', name: 'Telegram', href: (u, t) => `https://t.me/share/url?url=${enc(u)}${t ? `&text=${enc(t)}` : ''}` },
    { id: 'x', name: 'X', href: (u, t) => `https://x.com/intent/post?url=${enc(u)}${t ? `&text=${enc(t)}` : ''}` },
    { id: 'facebook', name: 'Facebook', href: (u) => `https://www.facebook.com/sharer/sharer.php?u=${enc(u)}` },
    { id: 'threads', name: 'Threads', href: (u, t) => `https://www.threads.net/intent/post?text=${enc(withText(u, t))}` },
    { id: 'reddit', name: 'Reddit', href: (u, t) => `https://www.reddit.com/submit?url=${enc(u)}${t ? `&title=${enc(t)}` : ''}` },
    { id: 'linkedin', name: 'LinkedIn', href: (u) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(u)}` },
    { id: 'email', name: 'Email', href: (u, t) => `mailto:?subject=${enc(t || 'SkyReels')}&body=${enc(u)}` },
    { id: 'sms', name: 'SMS', href: (u, t) => `sms:?&body=${enc(withText(u, t))}` },
];

/** Opens an app's share address: web links in a new tab (the phone hands them to the app), mailto:/sms: in place. */
export const openShareApp = (app: ShareApp, url: string, text: string) => {
    const href = app.href(url, text);
    if (/^https?:/.test(href)) window.open(href, '_blank', 'noopener,noreferrer');
    else window.location.href = href;
    rememberApp(app.id);
};

// ── The apps used last (this device only) ──
const RECENT_KEY = 'skyreels_share_recent';
export const RECENT_SHOWN = 2;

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
    } catch (e: any) {
        if (e?.name === 'AbortError' || /cancel/i.test(String(e?.message))) return true;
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
        catch (e: any) { if (!/cancel/i.test(String(e?.message))) throw e; }
        return 'shared';
    }
    const file = new File([blob], fileName, { type: blob.type });
    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title }); }
        catch (e: any) { if (e?.name !== 'AbortError') throw e; }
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
