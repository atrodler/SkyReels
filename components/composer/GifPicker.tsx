import React, { useEffect, useRef, useState } from 'react';
import { Icons } from '../../constants';
import { fetchGifs, giphyKey, GIF_CATEGORIES, type Gif } from '../../services/gifs';

/**
 * The GIF picker (inside a composer SubDrawer): search, categories (Trending
 * + moods), a two-column grid that loads more at the end. GIPHY.
 */
const GifPicker: React.FC<{ onPick: (gif: Gif) => void }> = ({ onPick }) => {
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('Trending');
    const [gifs, setGifs] = useState<Gif[]>([]);
    const [next, setNext] = useState<number | null>(0);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const term = query.trim() || (category === 'Trending' ? '' : category);
    const reqRef = useRef(0);
    const hasKey = !!giphyKey();

    const load = async (offset: number) => {
        const req = ++reqRef.current;
        setLoading(true);
        setError('');
        try {
            const page = await fetchGifs(term, offset);
            if (req !== reqRef.current) return;
            setGifs((prev) => (offset === 0 ? page.gifs : [...prev, ...page.gifs]));
            setNext(page.next);
        } catch (e: any) {
            if (req !== reqRef.current) return;
            setError(e?.message === 'NO_KEY' ? '' : 'GIFs could not be loaded. Try again.');
        } finally {
            if (req === reqRef.current) setLoading(false);
        }
    };

    // A new search waits a moment for the typing to stop.
    useEffect(() => {
        if (!hasKey) return;
        setGifs([]);
        const t = setTimeout(() => load(0), query ? 350 : 0);
        return () => clearTimeout(t);
    }, [term, hasKey]);

    const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const el = e.currentTarget;
        if (!loading && next && el.scrollTop + el.clientHeight > el.scrollHeight - 300) load(next);
    };

    if (!hasKey) {
        return (
            <div className="px-6 py-8 text-center" data-gif-no-key>
                <Icons.ImagePlay size={28} className="mx-auto mb-2 text-zinc-500" />
                <p className="text-[13px] text-zinc-300 font-bold">GIFs aren't set up yet</p>
                <p className="text-[12px] text-zinc-500 mt-1">They need a free GIPHY key in the app's settings (VITE_GIPHY_API_KEY).</p>
            </div>
        );
    }

    const columns: Gif[][] = [[], []];
    const heights = [0, 0];
    gifs.forEach((g) => {
        const col = heights[0] <= heights[1] ? 0 : 1;
        columns[col].push(g);
        heights[col] += g.height / g.width;
    });

    return (
        <div className="flex flex-col flex-1 min-h-0">
            <div className="px-3 flex-shrink-0">
                <div className="h-10 rounded-full bg-white/[0.07] border border-white/10 flex items-center gap-2 px-3">
                    <Icons.Search size={15} className="text-zinc-500 flex-shrink-0" />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search GIPHY" aria-label="Search GIFs"
                        className="flex-1 min-w-0 bg-transparent text-[14px] text-white placeholder:text-zinc-500 focus:outline-none" />
                    {query && <button onClick={() => setQuery('')} aria-label="Clear search" className="text-zinc-400"><Icons.X size={14} /></button>}
                </div>
            </div>
            {!query.trim() && (
                <div className="flex gap-1.5 px-3 pt-2.5 overflow-x-auto no-scrollbar flex-shrink-0" role="tablist" aria-label="GIF categories" data-no-sheet-drag>
                    {GIF_CATEGORIES.map((c) => (
                        <button key={c} role="tab" aria-selected={c === category} onClick={() => setCategory(c)}
                            className={`h-7 px-3 rounded-full flex-shrink-0 text-[12px] font-bold ${c === category ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'}`}>{c}</button>
                    ))}
                </div>
            )}
            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 pt-3" onScroll={onScroll} data-gif-grid>
                <div className="flex gap-1.5">
                    {columns.map((col, i) => (
                        <div key={i} className="flex-1 min-w-0 flex flex-col gap-1.5">
                            {col.map((g) => (
                                <button key={g.id} onClick={() => onPick(g)} aria-label={g.title || 'GIF'} data-gif
                                    className="block w-full rounded-xl overflow-hidden bg-white/5 active:scale-[0.98] transition-transform"
                                    style={{ aspectRatio: `${g.width} / ${g.height}` }}>
                                    <img src={g.preview} alt="" loading="lazy" className="w-full h-full object-cover" />
                                </button>
                            ))}
                        </div>
                    ))}
                </div>
                {loading && <div className="py-4 flex justify-center"><Icons.Loader2 size={18} className="animate-spin text-zinc-500" /></div>}
                {error && <button onClick={() => load(gifs.length ? next ?? 0 : 0)} className="w-full py-4 text-[12px] text-red-300">{error}</button>}
                {!loading && !error && gifs.length === 0 && <p className="py-6 text-center text-[12px] text-zinc-500">No GIFs found</p>}
                <p className="text-center text-[10px] font-bold text-zinc-500 tracking-wide py-3">Powered by GIPHY</p>
            </div>
        </div>
    );
};

export default GifPicker;
