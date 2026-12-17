import type { TextPostStyle } from './deviceSettings';

/**
 * The fonts a text-only post can use (owner 2026-12-15, docs/specs/feed.md "Text-only posts"): each style
 * offers fonts of its own kind — sans for Sans, serif for Serif, monospace for Mono. All are free (SIL OFL or
 * Apache 2.0). The first of each list is the style's own (already loaded by index.html); the others load
 * from Google Fonts only when chosen.
 */
export interface TextFont {
    family: string;
    /** The weight used in posts (each font's closest to the style's: bold for sans, medium for serif / mono). */
    weight: number;
    /** One short line for Settings. */
    note: string;
    licence: 'OFL' | 'Apache 2.0';
}

const f = (family: string, weight: number, note: string, licence: TextFont['licence'] = 'OFL'): TextFont => ({ family, weight, note, licence });

export const TEXT_FONTS: Record<TextPostStyle, TextFont[]> = {
    sans: [
        f('Inter', 700, 'The app’s font; neutral, very readable'),
        f('Roboto Flex', 700, 'Android’s own; feels native', 'Apache 2.0'),
        f('Geist', 700, 'Modern and technical'),
        f('DM Sans', 700, 'Geometric, compact, friendly'),
        f('Manrope', 700, 'Wide and open'),
        f('Plus Jakarta Sans', 700, 'Elegant, made for titles'),
        f('Figtree', 700, 'Soft and very readable'),
        f('Public Sans', 700, 'Sober, almost official'),
        f('Space Grotesk', 700, 'A little quirky, techy'),
        f('Bricolage Grotesque', 700, 'Expressive, with personality'),
        f('Outfit', 700, 'Round and clean'),
        f('Work Sans', 700, 'Plain, a little wide'),
    ],
    serif: [
        f('Newsreader', 500, 'Made for reading news; calm'),
        f('Source Serif 4', 500, 'Clear and sturdy'),
        f('Literata', 500, 'Made for e-books'),
        f('Lora', 500, 'Soft curves, warm'),
        f('Fraunces', 500, 'Old style, a bit playful'),
        f('Playfair Display', 500, 'High contrast, magazine titles'),
        f('EB Garamond', 500, 'Classic book typeface'),
        f('Merriweather', 500, 'Sturdy, easy on screens'),
        f('Libre Baskerville', 400, 'Traditional, bookish'),
        f('DM Serif Display', 400, 'Bold contrast, for big words'),
        f('Instrument Serif', 400, 'Narrow and elegant'),
    ],
    mono: [
        f('JetBrains Mono', 500, 'Made for code; tall letters'),
        f('IBM Plex Mono', 500, 'Typewriter elegance'),
        f('Geist Mono', 500, 'Clean and modern'),
        f('Roboto Mono', 500, 'Android’s mono; neutral', 'Apache 2.0'),
        f('DM Mono', 500, 'Soft and rounded'),
        f('Space Mono', 400, 'Retro, wide letters'),
        f('Fira Code', 500, 'The classic programmer’s font'),
        f('Source Code Pro', 500, 'Plain and balanced'),
    ],
};

/** A style's chosen font (its own when none chosen or the name is unknown). */
export const textFontFor = (style: TextPostStyle, family?: string): TextFont => {
    const list = TEXT_FONTS[style] ?? TEXT_FONTS.sans;
    return list.find((x) => x.family === family) ?? list[0];
};

const googleFamily = (font: TextFont) => `family=${font.family.replace(/ /g, '+')}:wght@${font.weight}`;
/** index.html already loads these (Inter, JetBrains Mono, Newsreader). */
const loaded = new Set<string>(['Inter', 'JetBrains Mono', 'Newsreader']);
const addSheet = (href: string) => {
    if (typeof document === 'undefined') return;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
};

/** Loads a font for posts (once). Resolves when it can be drawn, or after a few seconds if it can't. */
export const loadTextFont = (font: TextFont): Promise<void> => {
    if (!loaded.has(font.family)) {
        loaded.add(font.family);
        addSheet(`https://fonts.googleapis.com/css2?${googleFamily(font)}&display=swap`);
    }
    if (typeof document === 'undefined' || !document.fonts) return Promise.resolve();
    const ready = document.fonts.load(`${font.weight} 20px "${font.family}"`).then(() => undefined, () => undefined);
    return Promise.race([ready, new Promise<void>((r) => setTimeout(r, 4000))]);
};

/**
 * Settings shows each font's name in the font itself: only the letters of the names are downloaded for that
 * (Google Fonts' `text=`), a few KB for the whole list.
 */
const previewed = new Set<TextPostStyle>();
export const previewTextFonts = (style: TextPostStyle) => {
    if (previewed.has(style)) return;
    previewed.add(style);
    const list = TEXT_FONTS[style];
    const letters = [...new Set(list.map((x) => x.family).join('') + 'Aa')].join('');
    addSheet(`https://fonts.googleapis.com/css2?${list.map(googleFamily).join('&')}&text=${encodeURIComponent(letters)}&display=swap`);
};

/** "Text Post Size": the largest size the words may take; they still shrink to fit. */
export const TEXT_SIZE_CAPS: Record<'large' | 'medium' | 'small', number> = { large: 34, medium: 26, small: 20 };

/** Text posts' background colours, chosen in Settings → Text Posts. Sober (owner 2026-12-17, design "B · Stone",
 *  `docs/design/text-posts/backgrounds-sober.png`): greys with only a hint of colour; the first ones were too
 *  colourful. The words turn black or white by themselves, whichever contrasts more (`textInkFor`). */
export interface TextBackground { id: string; name: string; color: string }
export const TEXT_BACKGROUNDS: { dark: TextBackground[]; light: TextBackground[] } = {
    dark: [
        { id: 'graphite', name: 'Graphite', color: '#18191c' },
        { id: 'black', name: 'Black', color: '#000000' },
        { id: 'steel', name: 'Steel', color: '#1b1e23' },
        { id: 'olive', name: 'Olive', color: '#1d201d' },
        { id: 'smoke', name: 'Smoke', color: '#201e22' },
        { id: 'clay', name: 'Clay', color: '#231f1f' },
        { id: 'taupe', name: 'Taupe', color: '#221f1c' },
    ],
    light: [
        { id: 'paper', name: 'Paper', color: '#f3efe6' },
        { id: 'white', name: 'White', color: '#ffffff' },
        { id: 'fog', name: 'Fog', color: '#eaecef' },
        { id: 'stone', name: 'Stone', color: '#e8eae5' },
        { id: 'ash', name: 'Ash', color: '#eae8ec' },
        { id: 'linen', name: 'Linen', color: '#efeae7' },
        { id: 'bone', name: 'Bone', color: '#efebe1' },
    ],
};
/** The first, more colourful backgrounds: a saved choice moves to the sober colour in its place. */
const RENAMED: Record<string, string> = { navy: 'steel', forest: 'olive', plum: 'smoke', wine: 'clay', cocoa: 'taupe', sky: 'fog', mint: 'stone', lilac: 'ash', blush: 'linen', butter: 'bone' };
export const textBackgroundFor = (id?: string): TextBackground => {
    const wanted = (id && RENAMED[id]) || id;
    return [...TEXT_BACKGROUNDS.dark, ...TEXT_BACKGROUNDS.light].find((b) => b.id === wanted) ?? TEXT_BACKGROUNDS.dark[0];
};

const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const INK_DARK = '#141414';
const INK_LIGHT = '#f4f5f7';
/** Black or white words, whichever has more contrast with the background (WCAG contrast ratio). */
export const textInkFor = (background: string): { ink: string; light: boolean } => {
    const bg = luminance(background);
    const onWhite = (luminance(INK_LIGHT) + 0.05) / (bg + 0.05);
    const onBlack = (bg + 0.05) / (luminance(INK_DARK) + 0.05);
    return onBlack > onWhite ? { ink: INK_DARK, light: true } : { ink: INK_LIGHT, light: false };
};
