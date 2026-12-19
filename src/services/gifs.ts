import { env } from './env';

/**
 * GIFs for the post composer and replies, from KLIPY (owner 2026-12-13). Its Tenor-style API
 * (`https://api.klipy.com/v2/featured|search`, key in `?key=`, pages by `pos` / `next`), as used by
 * Zulip and Fluxer — KLIPY's own docs can't be read from the cloud sessions.
 * Posted the way Bluesky's app posts GIFs: an external link to the .gif file (with its size in
 * ?hh=&ww=), which SkyReels shows as the GIF.
 */
export interface Gif {
    id: string;
    title: string;
    /** Small animated preview for the picker. */
    preview: string;
    /** The GIF file that is posted. */
    url: string;
    /** A still picture, used as the link's thumbnail. */
    still: string;
    width: number;
    height: number;
}

const API = 'https://api.klipy.com/v2';

/**
 * The app's KLIPY key (made by the owner, 2026-12-13). A GIF key always ships inside the app's code —
 * every browser that asks for GIFs sends it — so it is not a secret. VITE_KLIPY_API_KEY replaces it;
 * a key saved on the device wins (tests).
 */
const APP_KEY = 'okYe2K2sYwJBTemD0BxkUEuCSuiXDmuIikGpnZxhkRpd4D7iF6P99FK09nu2EMKa';
const klipyKey = (): string => {
    try { const k = localStorage.getItem('skyreels_klipy_key'); if (k) return k; } catch { /* private mode */ }
    return env.klipyApiKey || APP_KEY;
};

/** The picker's categories: trending first, then moods (searched by name). */
export const GIF_CATEGORIES = ['Trending', 'Happy', 'LOL', 'Love', 'Sad', 'Wow', 'Angry', 'Yes', 'No', 'Thank you', 'Dance', 'Excited', 'Hugs', 'Cats'];

/** KLIPY wants the locale as xx_YY. */
const locale = () => {
    try {
        const l = new Intl.Locale(navigator.language || 'en-US').maximize();
        return `${l.language}_${l.region || 'US'}`;
    } catch { return 'en_US'; }
};

type Media = { url: string; width: number; height: number };
/** One format, in either of the shapes KLIPY answers with ({url, dims:[w,h]} or {url, width, height}). */
/** A format as KLIPY sends it: a bare address, or an object with the address and the size. */
type KlipyMedia = string | { url?: string; dims?: number[]; width?: number; height?: number } | null | undefined;
type KlipyFormats = Record<string, KlipyMedia>;
/** One GIF as KLIPY answers it (Tenor-style `media_formats`, or its own `file` by size). */
type KlipyGif = { id?: string | number; title?: string; content_description?: string; media_formats?: KlipyFormats; file?: Record<string, KlipyFormats | undefined> } | null | undefined;
const media = (m: KlipyMedia): Media | null => {
    const url = typeof m === 'string' ? m : m?.url;
    if (!url) return null;
    const o = typeof m === 'string' ? undefined : m;
    const [w, h] = Array.isArray(o?.dims) ? o.dims : [o?.width, o?.height];
    return { url, width: Number(w) || 0, height: Number(h) || 0 };
};

const mapGif = (g: KlipyGif): Gif | null => {
    const f: KlipyFormats = g?.media_formats ?? {};
    const file = g?.file ?? {};
    const big = media(f.mediumgif) ?? media(f.gif) ?? media(file.md?.gif) ?? media(file.hd?.gif);
    const small = media(f.tinygif) ?? media(file.sm?.gif) ?? media(file.sm?.webp) ?? big;
    const still = media(f.gifpreview) ?? media(f.tinygifpreview) ?? media(file.sm?.jpg) ?? media(file.md?.jpg) ?? small;
    if (g?.id == null || !big || !small) return null;
    const size = big.width && big.height ? big : small;
    return {
        id: String(g!.id),
        title: String(g!.title || g!.content_description || '').trim(),
        preview: small.url,
        url: big.url,
        still: still?.url || small.url,
        width: size.width || 1,
        height: size.height || 1,
    };
};

/** One page of GIFs: trending (no query) or a search. `pos` is the page cursor KLIPY gave. Throws on failure. */
export const fetchGifs = async (query: string, pos = '', limit = 24): Promise<{ gifs: Gif[]; next: string | null }> => {
    const params = new URLSearchParams({ key: klipyKey(), limit: String(limit), locale: locale(), contentfilter: 'low', media_filter: 'gif,mediumgif,tinygif,gifpreview' });
    if (query) params.set('q', query);
    if (pos) params.set('pos', pos);
    const res = await fetch(`${API}/${query ? 'search' : 'featured'}?${params}`);
    if (!res.ok) throw new Error(`KLIPY answered ${res.status}`);
    const body = await res.json();
    const gifs = (body?.results ?? []).map(mapGif).filter(Boolean) as Gif[];
    const next = body?.next ? String(body.next) : '';
    return { gifs, next: gifs.length && next && next !== '0' && next !== pos ? next : null };
};

/** Tells KLIPY a GIF was chosen (asked by Tenor-style APIs, it improves their results). Never fails. */
export const registerGifShare = (gif: Gif, query: string) => {
    const params = new URLSearchParams({ key: klipyKey(), id: gif.id, locale: locale() });
    if (query) params.set('q', query);
    fetch(`${API}/registershare?${params}`).catch(() => { /* only a statistic */ });
};

/** The link that is posted for a GIF (Bluesky's way: the size rides along). */
export const gifLink = (gif: Gif) => {
    try {
        const u = new URL(gif.url);
        u.searchParams.set('hh', String(gif.height));
        u.searchParams.set('ww', String(gif.width));
        return u.toString();
    } catch { return gif.url; }
};

/** The reply / post fields for a GIF (an external link with its still as thumbnail). */
export const gifExternal = (gif: Gif, alt: string) => ({ uri: gifLink(gif), title: gif.title, description: alt ? `Alt: ${alt}` : '', thumbUrl: gif.still });
