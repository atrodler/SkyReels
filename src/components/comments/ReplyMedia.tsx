import React, { useEffect, useRef, useState } from 'react';
import { useInFront } from '../../hooks/useInFront';
import { createPortal } from 'react-dom';
import { loadHls } from '../../utils/loadHls';
import { watchEndStall } from '../../utils/endStall';
import { useDesktop } from '../../utils/desktop';
import { Icons } from '../../constants';
import type { Comment, CommentMedia, Post } from '../../types';
import { saveImage } from '../../utils/share';

/*
 * What a reply can carry in the comments drawer (design round 2, owner 2026-12-08,
 * docs/history/design/comments/options-2.png): photos / a video / a GIF, a link card, a quoted post, and
 * the viewer a tap opens.
 * - With text: the first one as a 56 px thumbnail on the right of the text ("1/3", ▶, GIF, ALT).
 * - Without text: bigger, lined up with the text (option "B"); several photos as a small row.
 * - Covered (blurred, an eye) while the account's settings ask for a warning; a tap uncovers it.
 */

const Badge: React.FC<{ className: string; children: React.ReactNode }> = ({ className, children }) => (
    <span className={`absolute text-[8px] font-black leading-none rounded px-1 py-[3px] bg-black/60 text-white ${className}`}>{children}</span>
);

const PlayDot: React.FC<{ big?: boolean }> = ({ big }) => (
    <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <span className={`${big ? 'w-9 h-9' : 'w-5 h-5'} rounded-full bg-black/50 backdrop-blur flex items-center justify-center`}>
            <Icons.Play size={big ? 15 : 9} strokeWidth={3} className="fill-white text-white ml-px" />
        </span>
    </span>
);

/** A covered photo: blurred, an eye; a tap shows it (and is not passed on). */
const Cover: React.FC<{ reason: string; onShow: () => void; big?: boolean }> = ({ reason, onShow, big }) => (
    <button
       
        aria-label={`Show media: ${reason}`}
        onClick={(e) => { e.stopPropagation(); onShow(); }}
        className="absolute inset-0 backdrop-blur-xl bg-black/40 flex flex-col items-center justify-center gap-1 text-zinc-200"
    >
        <Icons.EyeOff size={big ? 20 : 15} />
        {big && <span className="text-[10px] font-bold px-2 text-center leading-tight">{reason}</span>}
    </button>
);

/** A GIF plays in place (its file, often on another site, e.g. Tenor or GIPHY); if it can't load, its still picture. */
const pictureOf = (m: CommentMedia, failed: boolean) => (m.kind === 'gif' && !failed ? m.url : m.thumb);

/** The small picture on the right of a reply's text. */
export const ReplyThumb: React.FC<{ media: CommentMedia[]; warning?: string; onOpen: (index: number) => void }> = ({ media, warning, onOpen }) => {
    const [shown, setShown] = useState(false);
    const [failed, setFailed] = useState(false);
    const first = media[0];
    return (
        <div
            data-reply-thumb
            role="button"
            aria-label={first.kind === 'video' ? 'Play video' : 'Open photo'}
            onClick={(e) => { e.stopPropagation(); onOpen(0); }}
            className="relative w-14 h-14 rounded-lg overflow-hidden flex-shrink-0 border border-white/5 bg-zinc-900 cursor-zoom-in active:scale-95 transition-transform"
        >
            {pictureOf(first, failed) && <img src={pictureOf(first, failed)} alt={first.alt || ''} className="w-full h-full object-cover" draggable={false} onError={() => setFailed(true)} />}
            {first.kind === 'video' && <PlayDot />}
            {media.length > 1 && <Badge className="top-1 right-1">1/{media.length}</Badge>}
            {first.kind === 'gif' && <Badge className="bottom-1 left-1">GIF</Badge>}
            {first.kind === 'image' && first.alt && <Badge className="bottom-1 left-1">ALT</Badge>}
            {warning && !shown && <Cover reason={warning} onShow={() => setShown(true)} />}
        </div>
    );
};

const BIG_W = 200, BIG_H = 220;
/** A photo, video or GIF without text: bigger, keeping its shape; several photos: a small row. */
export const ReplyMediaBlock: React.FC<{ media: CommentMedia[]; warning?: string; onOpen: (index: number) => void }> = ({ media, warning, onOpen }) => {
    const [shown, setShown] = useState(false);
    const [failed, setFailed] = useState(false);
    // A picture from a link doesn't say its size: its shape once it loads.
    const [natural, setNatural] = useState<number | undefined>(undefined);
    if (media.length > 1) {
        return (
            <div data-reply-media className="mt-1 mb-1.5 flex gap-1 pr-1">
                {media.map((m, i) => (
                    <div key={i} role="button" aria-label={`Open photo ${i + 1}`} onClick={(e) => { e.stopPropagation(); onOpen(i); }}
                        className="relative flex-1 max-w-[78px] h-[96px] rounded-lg overflow-hidden border border-white/5 bg-zinc-900 cursor-zoom-in active:scale-95 transition-transform">
                        <img src={m.thumb} alt={m.alt || ''} className="w-full h-full object-cover" draggable={false} />
                        {m.alt && <Badge className="bottom-1 left-1">ALT</Badge>}
                        {warning && !shown && <Cover reason={warning} onShow={() => setShown(true)} />}
                    </div>
                ))}
            </div>
        );
    }
    const m = media[0];
    const ratio = m.aspectRatio || natural || (m.kind === 'video' ? 16 / 9 : 1);
    let w = BIG_W, h = BIG_W / ratio;
    if (h > BIG_H) { h = BIG_H; w = BIG_H * ratio; }
    if (w < 90) w = 90;
    return (
        <div data-reply-media className="mt-1 mb-1.5">
            <div role="button" aria-label={m.kind === 'video' ? 'Play video' : 'Open photo'} onClick={(e) => { e.stopPropagation(); onOpen(0); }}
                className="relative rounded-xl overflow-hidden border border-white/5 bg-zinc-900 cursor-zoom-in active:scale-[0.98] transition-transform"
                style={{ width: Math.round(w), height: Math.round(h) }}>
                {pictureOf(m, failed) && <img src={pictureOf(m, failed)} alt={m.alt || ''} className="w-full h-full object-cover" draggable={false}
                    onError={() => setFailed(true)}
                    onLoad={(e) => { const i = e.currentTarget; if (!m.aspectRatio && i.naturalWidth && i.naturalHeight) setNatural(i.naturalWidth / i.naturalHeight); }} />}
                {m.kind === 'video' && <PlayDot big />}
                {m.kind === 'gif' && <Badge className="bottom-1.5 left-1.5">GIF</Badge>}
                {m.kind === 'image' && m.alt && <Badge className="bottom-1.5 left-1.5">ALT</Badge>}
                {warning && !shown && <Cover big reason={warning} onShow={() => setShown(true)} />}
            </div>
        </div>
    );
};

const hostOf = (uri: string) => { try { return new URL(uri).host.replace(/^www\./, ''); } catch { return uri; } };

/** A link with its preview: picture, title, site. Opens in a new tab. */
export const ReplyLinkCard: React.FC<{ external: NonNullable<Comment['external']> }> = ({ external }) => (
    <a
        data-reply-link
        href={external.uri}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => e.stopPropagation()}
        className="mb-1.5 mr-1 flex items-center gap-2 rounded-lg bg-white/[0.04] border border-white/5 overflow-hidden active:bg-white/[0.08] transition-colors"
    >
        {external.thumb
            ? <img src={external.thumb} alt="" className="w-11 h-11 object-cover flex-shrink-0" draggable={false} />
            : <span className="w-11 h-11 flex-shrink-0 bg-white/5 flex items-center justify-center text-zinc-500"><Icons.Link size={15} /></span>}
        <span className="min-w-0 py-1 pr-2">
            <span className="block text-[11px] font-bold text-zinc-200 truncate">{external.title}</span>
            <span className="flex items-center gap-1 text-[9.5px] text-zinc-500 truncate"><Icons.Link size={9} className="flex-shrink-0" />{hostOf(external.uri)}</span>
        </span>
    </a>
);

/** A quoted post: its author, 2 lines, its picture; a tap opens it. */
export const ReplyQuoteCard: React.FC<{ quote: Post | null; onOpen?: (post: Post) => void }> = ({ quote, onOpen }) => {
    if (!quote) {
        return (
            <div data-reply-quote className="mb-1.5 mr-1 rounded-lg bg-white/[0.04] border border-white/5 px-2.5 py-2 flex items-center gap-2 text-[11px] text-zinc-500">
                <Icons.EyeOff size={12} />Quoted post not available
            </div>
        );
    }
    const pic = quote.thumbUrl || quote.imageUrl;
    return (
        <div data-reply-quote role="button" onClick={(e) => { e.stopPropagation(); onOpen?.(quote); }}
            className="mb-1.5 mr-1 rounded-lg bg-white/[0.04] border border-white/5 p-2 flex gap-2 cursor-pointer active:bg-white/[0.08] transition-colors">
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1 text-[10px] min-w-0">
                    <img src={quote.author.avatarUrl} alt="" className="w-[13px] h-[13px] rounded-full object-cover flex-shrink-0" />
                    <b className="text-zinc-300 truncate">{quote.author.displayName || quote.author.handle}</b>
                </div>
                {quote.text && <div className="text-[11px] text-zinc-400 leading-snug mt-0.5 line-clamp-2 break-words">{quote.text}</div>}
            </div>
            {pic && (
                <div className="relative w-9 h-9 rounded-md overflow-hidden flex-shrink-0 bg-zinc-900">
                    <img src={pic} alt="" className="w-full h-full object-cover" draggable={false} />
                    {quote.videoUrl && <PlayDot />}
                </div>
            )}
        </div>
    );
};

/** A video from Bluesky (an HLS playlist): native where the browser plays HLS, hls.js elsewhere. */
const HlsVideo: React.FC<{ src: string; poster?: string; active: boolean; onShape?: (ratio: number) => void }> = ({ src, poster, active, onShape }) => {
    const ref = useRef<HTMLVideoElement>(null);
    const activeRef = useRef(active);
    activeRef.current = active;
    useEffect(() => {
        const video = ref.current;
        if (!video) return;
        // A GIF that stops just before its end starts over (utils/endStall.ts).
        const unwatch = watchEndStall(video);
        const start = () => { if (activeRef.current) video.play().catch(() => { /* needs a tap */ }); };
        const useOwn = () => { video.src = src; start(); };
        if (!/\.m3u8(\?|$)/.test(src)) { useOwn(); return unwatch; }
        // Like the full post view (hooks/useVideoPlayback.ts): hls.js first, the browser's own HLS only where
        // hls.js can't run (iPhone). Chrome for Android says it "maybe" plays HLS itself, and then often stayed
        // on the first frame (owner 2026-12-17).
        let hls: { destroy: () => void } | null = null, cancelled = false;
        loadHls().then((Hls) => {
            if (cancelled) return;
            if (!Hls.isSupported()) { useOwn(); return; }
            const h = new Hls({ maxBufferLength: 20 });
            h.on(Hls.Events.MANIFEST_PARSED, start);
            h.loadSource(src);
            h.attachMedia(video);
            hls = h;
        }).catch(() => { if (!cancelled) useOwn(); });
        return () => { cancelled = true; unwatch(); try { hls?.destroy(); } catch { /* gone */ } };
    }, [src]);
    useEffect(() => {
        const video = ref.current;
        if (!video) return;
        if (active) { if (video.currentSrc || video.src) video.play().catch(() => { /* needs a tap */ }); }
        else video.pause();
    }, [active]);
    return (
        <video ref={ref} poster={poster} onLoadedMetadata={(e) => { const v = e.currentTarget; if (v.videoWidth) onShape?.(v.videoWidth / v.videoHeight); }} controls playsInline loop muted
            className={`max-w-full max-h-full rounded-2xl object-contain ${onShape ? 'w-full h-full' : ''}`} onClick={(e) => e.stopPropagation()} />
    );
};

interface MediaViewerProps {
    media: CommentMedia[];
    index: number;
    onClose: () => void;
    likes?: { count: number; liked: boolean; onToggle: () => void };
    onShare?: () => void;
}

/**
 * The viewer for a reply's photos / video / GIF (owner 2026-12-08: "me gusta mucho"): swipe between
 * them ("1 / 3" and dots), pinch or double tap to zoom, its ALT description below, and ♥ / Save / Share.
 */
export const MediaViewer: React.FC<MediaViewerProps> = ({ media, index: startIndex, onClose, likes, onShare }) => {
    useInFront(true);
    const [index, setIndex] = useState(Math.min(startIndex, media.length - 1));
    const [visible, setVisible] = useState(false);
    const [scale, setScale] = useState(1);
    const [pos, setPos] = useState({ x: 0, y: 0 });
    const [dragX, setDragX] = useState(0);
    const [touching, setTouching] = useState(false);
    const [saved, setSaved] = useState<'idle' | 'saving' | 'done'>('idle');
    const touch = useRef({ x: 0, y: 0, dist: 0, scale: 1, px: 0, py: 0, mode: '' as '' | 'swipe' | 'pan' | 'pinch' });
    const lastTap = useRef(0);
    const closeRef = useRef<() => void>(() => {});

    useEffect(() => { requestAnimationFrame(() => setVisible(true)); }, []);
    // Big screens (owner 2026-12-26): as big as the window lets it be, whatever its own size, and over all of it: the
    // columns and their edges too (Share, opened from it, goes over it).
    const desktop = useDesktop();
    const [shapes, setShapes] = useState<Record<number, { ratio: number; widest?: number }>>({});
    const setShape = (i: number, ratio: number, widest?: number) => setShapes((s) => ({ ...s, [i]: { ratio, widest } }));
    const sizeOf = (i: number): React.CSSProperties | undefined => {
        const ratio = shapes[i]?.ratio ?? media[i].aspectRatio;
        return desktop && ratio ? { width: `min(100cqw, calc(100cqh * ${ratio}), ${shapes[i]?.widest ?? 9999}px)`, aspectRatio: ratio } : undefined;
    };
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') { e.stopImmediatePropagation(); closeRef.current(); return; }
            if (e.key === 'ArrowRight') setIndex((i) => Math.min(media.length - 1, i + 1));
            if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [media.length]);
    useEffect(() => { setScale(1); setPos({ x: 0, y: 0 }); setSaved('idle'); }, [index]);

    const close = () => { setVisible(false); setTimeout(onClose, 200); };
    closeRef.current = close;
    const current = media[index];

    const onTouchStart = (e: React.TouchEvent) => {
        setTouching(true);
        const t = touch.current;
        if (e.touches.length === 2) {
            const dx = e.touches[0].clientX - e.touches[1].clientX, dy = e.touches[0].clientY - e.touches[1].clientY;
            Object.assign(t, { mode: 'pinch', dist: Math.hypot(dx, dy), scale });
        } else {
            Object.assign(t, { mode: '', x: e.touches[0].clientX, y: e.touches[0].clientY, px: e.touches[0].clientX - pos.x, py: e.touches[0].clientY - pos.y });
        }
    };
    const onTouchMove = (e: React.TouchEvent) => {
        const t = touch.current;
        if (e.touches.length === 2 && t.mode === 'pinch') {
            const dx = e.touches[0].clientX - e.touches[1].clientX, dy = e.touches[0].clientY - e.touches[1].clientY;
            const next = Math.max(1, Math.min(5, (Math.hypot(dx, dy) / t.dist) * t.scale));
            setScale(next);
            if (next === 1) setPos({ x: 0, y: 0 });
            return;
        }
        if (e.touches.length !== 1) return;
        const { clientX, clientY } = e.touches[0];
        if (scale > 1) { setPos({ x: clientX - t.px, y: clientY - t.py }); return; }
        if (!t.mode && Math.abs(clientX - t.x) > 8 && Math.abs(clientX - t.x) > Math.abs(clientY - t.y)) t.mode = 'swipe';
        if (t.mode === 'swipe') {
            const dx = clientX - t.x;
            const atEdge = (dx > 0 && index === 0) || (dx < 0 && index === media.length - 1);
            setDragX(atEdge ? dx / 3 : dx);
        }
    };
    const onTouchEnd = () => {
        setTouching(false);
        const t = touch.current;
        if (t.mode === 'swipe') {
            if (dragX < -50 && index < media.length - 1) setIndex(index + 1);
            else if (dragX > 50 && index > 0) setIndex(index - 1);
        }
        t.mode = '';
        setDragX(0);
    };
    const onMediaClick = (e: React.MouseEvent) => {
        e.stopPropagation();
        const now = Date.now();
        if (now - lastTap.current < 300) {
            if (scale > 1) { setScale(1); setPos({ x: 0, y: 0 }); } else setScale(2.5);
        }
        lastTap.current = now;
    };

    const handleSave = async () => {
        if (!current || current.kind === 'video' || saved === 'saving') return;
        setSaved('saving');
        try {
            const res = await fetch(current.url);
            const blob = await res.blob();
            const ext = (blob.type.split('/')[1] || (current.kind === 'gif' ? 'gif' : 'jpg')).replace('jpeg', 'jpg');
            await saveImage(blob, `skyreels-${Date.now()}.${ext}`);
            setSaved('done');
        } catch {
            window.open(current.url, '_blank', 'noopener');
            setSaved('idle');
        }
    };

    const viewer = (
        <div data-media-viewer role="dialog" aria-modal="true" aria-label="Media viewer"
            className={`absolute inset-0 ${desktop ? 'z-[200]' : 'z-[1000]'} flex justify-center pointer-events-auto overflow-hidden`} onClick={close}>
            <div className={`absolute inset-0 bg-black/95 transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`} />
            <div className={`relative w-full ${desktop ? '' : 'md:max-w-md'} h-full flex flex-col transition-opacity duration-300 ${visible ? 'opacity-100' : 'opacity-0'}`}>
                <div className="flex-shrink-0 h-[calc(76px+var(--sat))] flex items-center justify-between px-5 pt-[var(--sat)]">
                    <span data-viewer-count className="text-[11px] font-black text-white/70 tabular-nums">{media.length > 1 ? `${index + 1} / ${media.length}` : ''}</span>
                    <button onClick={(e) => { e.stopPropagation(); close(); }} aria-label="Close"
                        className="w-10 h-10 rounded-full bg-white/10 flex items-center justify-center text-white border border-white/10 backdrop-blur-md">
                        <Icons.X size={20} strokeWidth={2.5} />
                    </button>
                </div>

                <div className="relative flex-1 min-h-0 overflow-hidden" onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} style={{ touchAction: 'none' }}>
                    <div className="absolute inset-0 flex"
                        style={{ transform: `translate3d(calc(${-index * 100}% + ${dragX}px), 0, 0)`, transition: touching ? 'none' : 'transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)' }}>
                        {media.map((m, i) => (
                            <div key={i} className={`w-full h-full flex-shrink-0 flex items-center justify-center ${desktop ? 'px-12 [container-type:size]' : 'px-4'}`}>
                                <div className="allow-zoom max-w-full max-h-full flex items-center justify-center" onClick={onMediaClick}
                                    style={{ ...sizeOf(i), ...(i === index ? { transform: `translate3d(${pos.x}px, ${pos.y}px, 0) scale(${scale})`, transition: touching ? 'none' : 'transform 0.3s cubic-bezier(0.32, 0.72, 0, 1)' } : undefined) }}>
                                    {m.kind === 'video'
                                        ? <HlsVideo src={m.url} poster={m.thumb} active={i === index} onShape={desktop ? (r) => setShape(i, r) : undefined} />
                                        : <img src={m.url} alt={m.alt || ''} draggable={false}
                                            // A small picture grows to twice its size at most.
                                            onLoad={desktop ? (e) => { const p = e.currentTarget; if (p.naturalWidth) setShape(i, p.naturalWidth / p.naturalHeight, p.naturalWidth * 2); } : undefined}
                                            className={`max-w-full rounded-2xl object-contain border border-white/5 ${desktop ? 'max-h-full w-full h-full' : 'max-h-[calc(100dvh-260px)]'}`} />}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="flex-shrink-0 px-5 pt-3 flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
                    {media.length > 1 && (
                        <div className="flex justify-center gap-1.5">
                            {media.map((_, i) => <span key={i} className={`w-1.5 h-1.5 rounded-full transition-colors ${i === index ? 'bg-white' : 'bg-white/30'}`} />)}
                        </div>
                    )}
                    {current?.alt && (
                        <div data-viewer-alt className="rounded-xl bg-white/10 border border-white/10 p-3 max-h-[96px] overflow-y-auto no-scrollbar">
                            <div className="text-[8.5px] font-black text-white/50 tracking-widest mb-1">ALT</div>
                            <div className="text-[12px] text-zinc-200 leading-snug">{current.alt}</div>
                        </div>
                    )}
                    <div className="flex justify-center gap-6 text-zinc-300 text-[11px] font-bold pb-[calc(24px+env(safe-area-inset-bottom))] pt-1">
                        {likes && (
                            <button onClick={likes.onToggle} aria-label={likes.liked ? 'Unlike' : 'Like'} className={`flex items-center gap-1.5 active:scale-95 ${likes.liked ? 'text-pink-500' : ''}`}>
                                <Icons.Heart size={16} className={likes.liked ? 'fill-current' : ''} />{likes.count}
                            </button>
                        )}
                        {current?.kind !== 'video' && (
                            <button onClick={handleSave} className="flex items-center gap-1.5 active:scale-95">
                                {saved === 'done' ? <Icons.Check size={16} className="text-green-400" /> : <Icons.Download size={16} />}{saved === 'done' ? 'Saved' : 'Save'}
                            </button>
                        )}
                        {onShare && (
                            <button onClick={onShare} className="flex items-center gap-1.5 active:scale-95"><Icons.Share size={16} />Share</button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
    return desktop ? createPortal(viewer, document.body) : viewer;
};
