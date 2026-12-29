import { accountLocal } from './accountStorage';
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
    /** "When it ends": false = videos repeat (photos/text stay), true = go to
     *  the next post when a video ends (photos/text: after a few seconds). */
    autoScroll: boolean;
    /** HLS level: automatic, highest (HD), or lowest (SD). */
    videoQuality: 'auto' | 'hd' | 'saver';
    /** How a text-only post looks in the full post view (owner 2026-12-15, docs/specs/feed.md): each style
     *  brings its own font and background. */
    textStyle: TextPostStyle;
    /** The alignment of a text-only post's words, whatever the style. */
    textAlign: TextPostAlign;
    /** The font chosen for each style (its family name; none = the style's own). */
    textFonts: Partial<Record<TextPostStyle, string>>;
    /** How big the words may get: 'fill' = as big as fits; the others cap it (they still shrink to fit). */
    textSize: TextPostSize;
    /** The space between a text post's lines, around its style's own (owner 2026-12-20). */
    textLineSpacing: TextPostSpacing;
    /** The text posts' background colour (an id of TEXT_BACKGROUNDS in utils/textFonts.ts; unknown = Graphite). */
    textBackground: string;
    /** The size of the app's letters, in % (Settings → App Text Size, owner 2026-12-29). On top of the phone's own. */
    textScale: number;
}

export const TEXT_SCALE = { min: 80, max: 130, step: 5 };
const textScaleOr100 = (value: unknown) => typeof value === 'number' && value >= TEXT_SCALE.min && value <= TEXT_SCALE.max ? value : 100;
/** Every letter in the app follows this one CSS variable (scripts/tailwind-v3-compat.ts). A text-only post's words don't: they fit their card. */
export const applyTextScale = (percent: number) => {
    const root = document.documentElement.style;
    if (percent === 100) { root.removeProperty('--text-scale'); root.removeProperty('--text-scale-tight'); return; }
    root.setProperty('--text-scale', String(percent / 100));
    // The bars at the top have a fixed height and share it with the menu and the bell (`data-tight-text`, src/index.css).
    root.setProperty('--text-scale-tight', String(Math.min(percent, 110) / 100));
};

export type TextPostSize = 'fill' | 'large' | 'medium' | 'small';
const TEXT_SIZES: TextPostSize[] = ['fill', 'large', 'medium', 'small'];

export type TextPostSpacing = 'tight' | 'normal' | 'relaxed' | 'loose';
const TEXT_SPACINGS: TextPostSpacing[] = ['tight', 'normal', 'relaxed', 'loose'];
/** Each spacing as a multiple of the style's own line height. */
export const TEXT_SPACING_FACTORS: Record<TextPostSpacing, number> = { tight: 0.92, normal: 1, relaxed: 1.18, loose: 1.36 };

export type TextPostStyle = 'sans' | 'serif' | 'mono';
export type TextPostAlign = 'left' | 'right' | 'center' | 'justify';
const TEXT_STYLES: TextPostStyle[] = ['sans', 'serif', 'mono'];
const TEXT_ALIGNS: TextPostAlign[] = ['left', 'right', 'center', 'justify'];

export const PLAYBACK_RATES = [0.5, 1, 1.5, 2];
/** Auto scroll: how long a photo or text post stays before moving on. */
export const AUTO_SCROLL_STILL_MS = 6000;

const STORAGE_KEY = 'skyreels_device_settings';

const DEFAULT_DEVICE_SETTINGS: DeviceSettings = {
    autoplayVideos: true,
    haptics: true,
    contentLanguages: [],
    postLanguage: '',
    playbackRate: 1,
    videoFit: 'cover',
    autoScroll: false,
    videoQuality: 'auto',
    textStyle: 'sans',
    textAlign: 'left',
    textFonts: {},
    textSize: 'fill',
    textLineSpacing: 'normal',
    textBackground: 'graphite',
    textScale: 100,
};

export const readDeviceSettings = (): DeviceSettings => {
    try {
        const raw = accountLocal.getItem(STORAGE_KEY);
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
            videoQuality: ['hd', 'saver'].includes(stored.videoQuality) ? stored.videoQuality : 'auto',
            textStyle: TEXT_STYLES.includes(stored.textStyle) ? stored.textStyle : 'sans',
            textAlign: TEXT_ALIGNS.includes(stored.textAlign) ? stored.textAlign : 'left',
            textFonts: stored.textFonts && typeof stored.textFonts === 'object'
                ? Object.fromEntries(TEXT_STYLES.filter((k) => typeof stored.textFonts[k] === 'string').map((k) => [k, stored.textFonts[k]]))
                : {},
            textSize: TEXT_SIZES.includes(stored.textSize) ? stored.textSize : 'fill',
            textLineSpacing: TEXT_SPACINGS.includes(stored.textLineSpacing) ? stored.textLineSpacing : 'normal',
            textBackground: typeof stored.textBackground === 'string' ? stored.textBackground : 'graphite',
            textScale: textScaleOr100(stored.textScale),
        };
    } catch {
        return { ...DEFAULT_DEVICE_SETTINGS };
    }
};

export const writeDeviceSettings = (changes: Partial<DeviceSettings>): DeviceSettings => {
    const next = { ...readDeviceSettings(), ...changes };
    try { accountLocal.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* private mode */ }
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
