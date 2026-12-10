import { env } from './env';

/**
 * GIFs for the post composer, from GIPHY (https://developers.giphy.com).
 * Posted the way Bluesky's app posts GIFs: an external link to the .gif file
 * (with its size in ?hh=&ww=), which SkyReels and Bluesky show as the GIF.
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

const API = 'https://api.giphy.com/v1/gifs';

/** The key: VITE_GIPHY_API_KEY at build time (a key saved on the device wins, used by tests). */
export const giphyKey = (): string => {
    try { const k = localStorage.getItem('skyreels_giphy_key'); if (k) return k; } catch { /* private mode */ }
    return env.giphyApiKey || '';
};

/** The picker's categories: trending first, then moods (searched by name). */
export const GIF_CATEGORIES = ['Trending', 'Happy', 'LOL', 'Love', 'Sad', 'Wow', 'Angry', 'Yes', 'No', 'Thank you', 'Dance', 'Excited', 'Hugs', 'Cats'];

const mapGif = (g: any): Gif | null => {
    const img = g?.images ?? {};
    const small = img.fixed_width ?? img.fixed_width_downsampled ?? img.downsized ?? img.original;
    const orig = img.downsized_medium?.url ? img.downsized_medium : img.original;
    if (!g?.id || !small?.url || !orig?.url) return null;
    return {
        id: String(g.id),
        title: String(g.title || '').trim(),
        preview: small.webp || small.url,
        url: `https://i.giphy.com/${g.id}.gif`,
        still: img.original_still?.url || img.fixed_width_still?.url || small.url,
        width: Number(orig.width) || Number(small.width) || 1,
        height: Number(orig.height) || Number(small.height) || 1,
    };
};

/** One page of GIFs: trending (no query) or a search. Throws on failure. */
export const fetchGifs = async (query: string, offset = 0, limit = 24): Promise<{ gifs: Gif[]; next: number | null }> => {
    const key = giphyKey();
    if (!key) throw new Error('NO_KEY');
    const params = new URLSearchParams({ api_key: key, limit: String(limit), offset: String(offset), rating: 'pg-13', bundle: 'messaging_non_clips' });
    if (query) params.set('q', query);
    const res = await fetch(`${API}/${query ? 'search' : 'trending'}?${params}`);
    if (!res.ok) throw new Error(`GIPHY answered ${res.status}`);
    const body = await res.json();
    const gifs = (body?.data ?? []).map(mapGif).filter(Boolean) as Gif[];
    const total = Number(body?.pagination?.total_count) || 0;
    const nextOffset = offset + (Number(body?.pagination?.count) || gifs.length);
    return { gifs, next: gifs.length && nextOffset < total ? nextOffset : null };
};

/** The link that is posted for a GIF (Bluesky's way: the size rides along). */
export const gifLink = (gif: Gif) => `${gif.url}?hh=${gif.height}&ww=${gif.width}`;
