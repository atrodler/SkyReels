/**
 * Text notices ("Saved to your library", "Link copied"…), shown by `components/app/Notices.tsx` at the top right,
 * like a desktop notification (owner 2026-12-13, design "N2", docs/history/design/toasts/options-1.png). Any part of
 * the app calls `notify(text)`; the icon is picked from the words unless one is given.
 * The like heart and "Show more / less like this" keep their own animations.
 */
export type NoticeIcon = 'BookmarkCheck' | 'Bookmark' | 'Link' | 'Copy' | 'VolumeX' | 'Ban' | 'Flag' | 'EyeOff' | 'Eye' | 'Pin' | 'Trash2' | 'CircleAlert' | 'Check' | 'Send' | 'Languages' | 'Bell' | 'UserPlus' | 'ListPlus';
export interface Notice { id: number; text: string; icon: NoticeIcon }

type Listener = (n: Notice) => void;
const listeners = new Set<Listener>();
let next = 1;

/** The icon that says what happened, from the notice's words. */
const iconFor = (text: string): NoticeIcon => {
    const t = text.toLowerCase();
    if (/couldn|didn.t|can.t|failed|error|wrong|not found|isn.t|try again|already/.test(t)) return 'CircleAlert';
    if (/removed from saved|unsaved/.test(t)) return 'Bookmark';
    if (/saved|bookmark/.test(t)) return 'BookmarkCheck';
    if (/link|copied/.test(t)) return /link/.test(t) ? 'Link' : 'Copy';
    if (/unmute|unhid|shown|show /.test(t)) return 'Eye';
    if (/mute/.test(t)) return 'VolumeX';
    if (/unblock|block/.test(t)) return 'Ban';
    if (/report/.test(t)) return 'Flag';
    if (/hid/.test(t)) return 'EyeOff';
    if (/pin/.test(t)) return 'Pin';
    if (/delet|removed/.test(t)) return 'Trash2';
    if (/sent/.test(t)) return 'Send';
    if (/translat|language/.test(t)) return 'Languages';
    if (/notif/.test(t)) return 'Bell';
    if (/follow/.test(t)) return 'UserPlus';
    if (/list|pack/.test(t)) return 'ListPlus';
    return 'Check';
};

export const notify = (text: string, icon?: NoticeIcon) => {
    const n = { id: next++, text, icon: icon ?? iconFor(text) };
    listeners.forEach((l) => l(n));
};

export const onNotice = (l: Listener) => { listeners.add(l); return () => { listeners.delete(l); }; };
