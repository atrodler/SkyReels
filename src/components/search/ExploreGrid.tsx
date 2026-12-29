/** Explore's grid tiles and the glow behind its header. Split from SearchTab.tsx 2026-12-19, unchanged. */
import { Post } from '../../types';
import { Icons } from '../../constants';
import React, { useState } from 'react';
import { LiveTile } from '../desktop/LiveTile';
import { TextPostThumbnail } from '../shared/TextPostThumbnail';

export const ExploreGlow = React.forwardRef<HTMLDivElement, { posts: Post[]; visible: boolean; style?: React.CSSProperties; pullTarget?: Record<string, number> }>(({ posts, visible, style, pullTarget }, ref) => {
    const pics = posts.slice(0, 3).map(p => p.thumbUrl || p.imageUrl).filter(Boolean) as string[];
    if (!pics.length) return null;
    // Fades in and out with the header's background (300 ms) as Explore is entered / left.
    return (
        <div ref={ref} {...pullTarget} data-explore-glow data-visible={visible || undefined} aria-hidden className={`absolute top-0 inset-x-0 h-[150px] z-[5] overflow-hidden pointer-events-none transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`} style={{ WebkitMaskImage: 'linear-gradient(to bottom, #000 35%, transparent)', maskImage: 'linear-gradient(to bottom, #000 35%, transparent)', ...style }}>
            <div className="absolute inset-0 flex opacity-60 scale-125" style={{ filter: 'blur(28px) saturate(1.5)' }}>
                {pics.map((src, i) => <img key={i} src={src} alt="" className={`h-full object-cover ${i === 0 ? 'flex-[2]' : 'flex-1'} min-w-0`} />)}
            </div>
        </div>
    );
});

export const exploreTileSpan = (index: number) => index % 12 === 0 ? 'col-span-2 row-span-2' : index % 12 === 7 ? 'col-span-2 row-span-2 col-start-2' : '';

export const ExploreGridItem: React.FC<{ post: Post, index: number, onClick: () => void, onSourceClick?: (source: { uri: string; name: string }) => void }> = ({ post, index, onClick, onSourceClick }) => {
    const [status, setStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
    const [displayUrl, setDisplayUrl] = useState<string>(post.thumbUrl || post.imageUrl || '');
    const span = exploreTileSpan(index);

    const handleError = () => {
        if (displayUrl === post.thumbUrl && post.imageUrl && post.imageUrl !== post.thumbUrl) setDisplayUrl(post.imageUrl);
        else setStatus('error');
    };

    const source = post.exploreSource;
    const overlay = (
        <>
            {source && (
                <button
                    type="button"
                    data-explore-source={source.uri}
                    onClick={(e) => { e.stopPropagation(); onSourceClick?.(source); }}
                    aria-label={`From the feed ${source.name}`}
                    className={`absolute left-1.5 top-1.5 z-10 ${(post.images?.length ?? 0) > 1 || post.videoUrl ? 'max-w-[calc(100%-52px)]' : 'max-w-[85%]'} h-[18px] px-1.5 rounded-full bg-black/45 backdrop-blur-md text-[9px] font-bold text-white/90 flex items-center gap-1 active:scale-95`}
                >
                    <Icons.Rss size={8} strokeWidth={3} className="shrink-0" /><span className="truncate">{source.name}</span>
                </button>
            )}
            {/* Top right: a carousel and how many pictures it has (owner 2026-12-15), or a video. */}
            {(post.images?.length ?? 0) > 1 ? (
                <span data-explore-carousel className="absolute right-1.5 top-1.5 z-10 h-[18px] px-1.5 rounded-full bg-black/45 backdrop-blur-md text-[9px] font-black text-white flex items-center gap-1 pointer-events-none">
                    <Icons.Copy size={10} strokeWidth={2.75} /> {post.images!.length}
                </span>
            ) : post.videoUrl ? <Icons.Play size={11} filled data-play-sign className="absolute right-2 top-2 text-white drop-shadow" /> : null}
            {/* Only the feed's name (top left) and the likes (bottom left, owner 2026-12-15); no author (owner 2026-12-13). */}
            <div data-explore-likes className="absolute left-1.5 bottom-1.5 flex items-center gap-1 text-[10px] font-bold text-white drop-shadow-lg">
                <Icons.Heart size={9} strokeWidth={2.5} className="shrink-0" />{post.likesCount.toLocaleString()}
            </div>
        </>
    );

    if (status === 'error' || !displayUrl) {
        return (
            <div
                onClick={onClick}
                role="button"
                tabIndex={0}
                aria-label={post.text || "View Explore Post"}
                onKeyDown={(e) => { if (e.key === 'Enter') onClick(); }}
                className={`relative desk-tile phone-tile rounded-xl overflow-hidden cursor-pointer bg-white/5 ${span}`}
            >
                <TextPostThumbnail text={post.text || "View Post"} className="absolute inset-0 z-0" />
                <LiveTile post={post} />
                {overlay}
            </div>
        );
    }

    return (
        <div
            onClick={onClick}
            role="button"
            tabIndex={0}
            aria-label={post.text || "View Explore Post"}
            onKeyDown={(e) => { if (e.key === 'Enter') onClick(); }}
            className={`relative desk-tile phone-tile rounded-xl bg-[#09090b] overflow-hidden group cursor-pointer ${span}`}
        >
            {status !== 'success' && <div className="absolute inset-0 bg-white/[0.05] animate-pulse desk:animate-none" />}
            <img
                src={displayUrl}
                className={`w-full h-full object-cover transition-all desk:transition-[opacity,scale,transform] duration-700 group-hover:scale-105 ${status === 'success' ? 'opacity-100' : 'opacity-0'}`}
                alt=""
                loading="lazy"
                onLoad={() => setStatus('success')}
                onError={handleError}
            />
            <LiveTile post={post} />
            <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/60 to-transparent pointer-events-none" />
            {overlay}
        </div>
    );
};
