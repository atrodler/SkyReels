/**
 * Settings that belong to this device, like the official app's own local
 * options (autoplay, haptics, languages). Kept in localStorage; read
 * synchronously by services (haptics, new posts, request headers).
 */
export interface DeviceSettings {
    /** Start videos on their own when they come into view. */
    autoplayVideos: boolean;
    /** Vibrate on likes, long presses... (Android app only). */
    haptics: boolean;
    /** Languages you want to see in feeds (empty = all). Sent to feeds as Accept-Language. */
    contentLanguages: string[];
    /** Language your new posts are tagged with ('' = don't tag). */
    postLanguage: string;
    // Playback (post menu → three dots). Apply to every video, not just one post.
    /** 0.5–2. */
    playbackRate: number;
    /** 'cover' fills the screen (edges cropped), 'contain' shows the whole picture. */
    videoFit: 'cover' | 'contain';
    /** Go to the next post when a video ends (photos/text: after a few seconds). */
    autoScroll: boolean;
    /** Repeat videos (off while auto scroll is on). */
    loopVideos: boolean;
    /** HLS level: automatic, highest, or lowest (data saver). */
    videoQuality: 'auto' | 'hd' | 'saver';
}

export const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];
/** Auto scroll: how long a photo or text post stays before moving on. */
export const AUTO_SCROLL_STILL_MS = 6000;

const STORAGE_KEY = 'skyreels_device_settings';

export const DEFAULT_DEVICE_SETTINGS: DeviceSettings = {
    autoplayVideos: true,
    haptics: true,
    contentLanguages: [],
    postLanguage: '',
    playbackRate: 1,
    videoFit: 'cover',
    autoScroll: false,
    loopVideos: true,
    videoQuality: 'auto',
};

export const readDeviceSettings = (): DeviceSettings => {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return { ...DEFAULT_DEVICE_SETTINGS };
        const stored = JSON.parse(raw);
        return {
            autoplayVideos: typeof stored.autoplayVideos === 'boolean' ? stored.autoplayVideos : DEFAULT_DEVICE_SETTINGS.autoplayVideos,
            haptics: typeof stored.haptics === 'boolean' ? stored.haptics : DEFAULT_DEVICE_SETTINGS.haptics,
            contentLanguages: Array.isArray(stored.contentLanguages) ? stored.contentLanguages.filter((l: unknown) => typeof l === 'string') : [],
            postLanguage: typeof stored.postLanguage === 'string' ? stored.postLanguage : '',
            playbackRate: PLAYBACK_RATES.includes(stored.playbackRate) ? stored.playbackRate : 1,
            videoFit: stored.videoFit === 'contain' ? 'contain' : 'cover',
            autoScroll: stored.autoScroll === true,
            loopVideos: stored.loopVideos !== false,
            videoQuality: ['hd', 'saver'].includes(stored.videoQuality) ? stored.videoQuality : 'auto',
        };
    } catch {
        return { ...DEFAULT_DEVICE_SETTINGS };
    }
};

export const writeDeviceSettings = (changes: Partial<DeviceSettings>): DeviceSettings => {
    const next = { ...readDeviceSettings(), ...changes };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
};

/** Languages offered in Settings → Languages (ISO 639-1). */
export const LANGUAGES: { code: string; name: string }[] = [
    { code: 'en', name: 'English' }, { code: 'es', name: 'Español' }, { code: 'pt', name: 'Português' },
    { code: 'fr', name: 'Français' }, { code: 'de', name: 'Deutsch' }, { code: 'it', name: 'Italiano' },
    { code: 'ja', name: '日本語' }, { code: 'ko', name: '한국어' }, { code: 'zh', name: '中文' },
    { code: 'ru', name: 'Русский' }, { code: 'uk', name: 'Українська' }, { code: 'pl', name: 'Polski' },
    { code: 'nl', name: 'Nederlands' }, { code: 'sv', name: 'Svenska' }, { code: 'fi', name: 'Suomi' },
    { code: 'da', name: 'Dansk' }, { code: 'no', name: 'Norsk' }, { code: 'tr', name: 'Türkçe' },
    { code: 'ar', name: 'العربية' }, { code: 'he', name: 'עברית' }, { code: 'hi', name: 'हिन्दी' },
    { code: 'id', name: 'Bahasa Indonesia' }, { code: 'th', name: 'ไทย' }, { code: 'vi', name: 'Tiếng Việt' },
    { code: 'ca', name: 'Català' }, { code: 'eu', name: 'Euskara' }, { code: 'gl', name: 'Galego' },
    { code: 'el', name: 'Ελληνικά' }, { code: 'cs', name: 'Čeština' }, { code: 'hu', name: 'Magyar' },
    { code: 'ro', name: 'Română' }, { code: 'fa', name: 'فارسی' },
];

export const languageName = (code: string) => LANGUAGES.find(l => l.code === code)?.name ?? code;
