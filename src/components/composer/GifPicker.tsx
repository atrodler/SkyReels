import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icons } from '../../constants';
import { fetchGifs, registerGifShare, GIF_CATEGORIES, type Gif } from '../../services/gifs';

/** Each category as a white icon (owner 2026-12-20, option A, docs/history/design/gif-picker/options-1.png); its name is read out. */
const CATEGORY_ICONS: Record<string, React.ElementType> = {
    Trending: Icons.TrendingUp, Happy: Icons.Smile, LOL: Icons.Laugh, Love: Icons.Heart, Sad: Icons.Frown, Wow: Icons.Sparkles,
    Angry: Icons.Angry, Yes: Icons.ThumbsUp, No: Icons.ThumbsDown, 'Thank you': Icons.HandHeart, Dance: Icons.Music,
    Excited: Icons.PartyPopper, Hugs: Icons.HeartHandshake, Cats: Icons.Cat,
};

const GLASS = 'blur(28px) saturate(130%)';

/**
 * The GIF picker (inside a composer SubDrawer): search, categories (Trending
 * + moods, as white round icons), a two-column grid that loads more at the end. KLIPY (owner 2026-12-13: no title; the search box
 * at the top says "Search a GIF from KLIPY"). It fills the drawer: the GIFs pass behind the header, frosted glass like the
 * emoji drawer's, up to the drawer's top (owner 2026-12-29). Used by the post composer and the comments drawer.
 */
const GifPicker: React.FC<{ onPick: (gif: Gif) => void }> = ({ onPick }) => {
    const [query, setQuery] = useState('');
    const [category, setCategory] = useState('Trending');
    const [gifs, setGifs] = useState<Gif[]>([]);
    const [next, setNext] = useState<string | null>('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const term = query.trim() || (category === 'Trending' ? '' : category);
    const reqRef = useRef(0);
    const headerRef = useRef<HTMLDivElement>(null);
    const [headerRoom, setHeaderRoom] = useState(130);
    useLayoutEffect(() => {
        const header = headerRef.current;
        if (!header) return;
        const measure = () => setHeaderRoom(header.offsetHeight);
        measure();
        const sizes = new ResizeObserver(measure);
        sizes.observe(header);
        return () => sizes.disconnect();
    }, []);

    const load = async (pos: string) => {
        const req = ++reqRef.current;
        setLoading(true);
        setError('');
        try {
            const page = await fetchGifs(term, pos);
            if (req !== reqRef.current) return;
            setGifs((prev) => (!pos ? page.gifs : [...prev, ...page.gifs]));
            setNext(page.next);
        } catch (e) {
            if (req !== reqRef.current) return;
            setError('GIFs could not be loaded. Try again.');
        } finally {
            if (req === reqRef.current) setLoading(false);
        }
    };

    // A new search waits a moment for the typing to stop.
    useEffect(() => {
        setGifs([]);
        const t = setTimeout(() => load(''), query ? 350 : 0);
        return () => clearTimeout(t);
    }, [term]);

    const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const el = e.currentTarget;
        if (!loading && next && el.scrollTop + el.clientHeight > el.scrollHeight - 300) load(next);
    };

    const columns: Gif[][] = [[], []];
    const heights = [0, 0];
    gifs.forEach((g) => {
        const col = heights[0] <= heights[1] ? 0 : 1;
        columns[col].push(g);
        heights[col] += g.height / g.width;
    });

    return (
        <>
            {/* Solid under the header, so its glass blurs all it covers (same as the emoji drawer's, owner 2026-12-29). */}
            <div aria-hidden data-glass-floor className="absolute top-0 inset-x-0 rounded-t-[inherit] bg-[#121212] pointer-events-none" style={{ height: headerRoom }} />
            <div ref={headerRef} data-gif-header
                className="absolute top-0 inset-x-0 z-20 pt-7 desk:pt-3.5 pb-2.5 rounded-t-[35px] desk:rounded-t-[27px] border-b border-white/[0.08]"
                style={{ backgroundColor: 'rgba(18,18,18,0.66)', backdropFilter: GLASS, WebkitBackdropFilter: GLASS }}>
            <div className="px-3">
                <div className="h-10 rounded-full bg-white/[0.07] border border-white/10 flex items-center gap-2 px-3">
                    <Icons.Search size={15} className="text-white/60 flex-shrink-0" />
                    <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search a GIF from KLIPY" aria-label="Search GIFs"
                        className="flex-1 min-w-0 bg-transparent text-[14px] text-white placeholder:text-white/60 focus:outline-none" />
                    {query && <button onClick={() => setQuery('')} aria-label="Clear search" className="text-zinc-400"><Icons.X size={14} /></button>}
                </div>
            </div>
            {!query.trim() && (
                <div className="flex gap-1 px-3 pt-2.5 overflow-x-auto no-scrollbar" role="tablist" aria-label="GIF categories" data-no-sheet-drag>
                    {GIF_CATEGORIES.map((c) => {
                        const Icon = CATEGORY_ICONS[c] ?? Icons.Smile;
                        return (
                            <button key={c} role="tab" aria-selected={c === category} aria-label={c} title={c} onClick={() => setCategory(c)}
                                className={`w-[34px] h-[34px] rounded-full flex-shrink-0 flex items-center justify-center transition-colors ${c === category ? 'bg-white text-black' : 'bg-white/10 text-white'}`}>
                                <Icon size={17} strokeWidth={2} />
                            </button>
                        );
                    })}
                </div>
            )}
            </div>
            <div className="absolute inset-0 rounded-[inherit] overflow-y-auto no-scrollbar px-3 pb-[calc(16px+var(--sab))]" style={{ paddingTop: headerRoom + 8 }} onScroll={onScroll} data-gif-grid>
                <div className="flex gap-1.5">
                    {columns.map((col, i) => (
                        <div key={i} className="flex-1 min-w-0 flex flex-col gap-1.5">
                            {col.map((g) => (
                                <button key={g.id} onClick={() => { registerGifShare(g, term); onPick(g); }} aria-label={g.title || 'GIF'} data-gif
                                    className="block w-full rounded-xl overflow-hidden bg-white/5 active:scale-[0.98] transition-transform"
                                    style={{ aspectRatio: `${g.width} / ${g.height}` }}>
                                    <img src={g.preview} alt="" loading="lazy" className="w-full h-full object-cover" />
                                </button>
                            ))}
                        </div>
                    ))}
                </div>
                {loading && <div className="py-4 flex justify-center"><Icons.Loader2 size={18} className="animate-spin text-zinc-500" /></div>}
                {error && <button onClick={() => load(gifs.length ? next ?? '' : '')} className="w-full py-4 text-[12px] text-red-300">{error}</button>}
                {!loading && !error && gifs.length === 0 && <p className="py-6 text-center text-[12px] text-zinc-500">No GIFs found</p>}
                <p className="text-center text-[10px] font-bold text-zinc-500 tracking-wide py-3">Powered by KLIPY</p>
            </div>
        </>
    );
};

export default GifPicker;
