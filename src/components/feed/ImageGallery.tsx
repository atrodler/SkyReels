import React, { useState, useRef, useEffect } from 'react';
import { SWIPE_SLOP_PX } from '../../config';
import { feedImageSrc } from '../../utils/imageSize';
import { FullBox, type FullScreen } from './FullBox';
import { PhotoFrame } from './PhotoFrame';
import { UNKNOWN_SHAPE } from './postLayout';

/** A thread's dots (design "A", owner 2026-12-15, docs/history/design/round-12-15/thread-pill.png): the post on screen is a
 *  small **blue** pill with its number, so it never looks like a carousel's (white) one. */
export const ThreadDots: React.FC<{ count: number; index: number }> = ({ count, index }) => (
    <span className="flex items-center gap-1.5">
        {Array.from({ length: count }).map((_, i) => i === index
            ? <span key={i} data-thread-dot="on" className="h-[14px] min-w-[18px] px-1 rounded-full bg-blue-500 text-white text-[9px] font-black tabular-nums flex items-center justify-center">{i + 1}</span>
            : <span key={i} className="w-[5px] h-[5px] rounded-full bg-white/40" />)}
    </span>
);

/** A carousel's dots: the photo on screen is a small white pill with its number. */
export const PhotoDots: React.FC<{ count: number; index: number }> = ({ count, index }) => (
    <span className="flex items-center gap-1.5">
        {Array.from({ length: count }).map((_, idx) => idx === index
            ? <span key={idx} data-gallery-dot="on" className="h-[14px] min-w-[18px] px-1 rounded-full bg-white text-black text-[9px] font-black tabular-nums flex items-center justify-center">{idx + 1}</span>
            : <span key={idx} className="w-[5px] h-[5px] rounded-full bg-white/40" />)}
    </span>
);

interface ImageGalleryProps {
    images: string[];
    /** Aligned with `images`: each photo's small copy and shape, to load the small one when it looks the same. */
    thumbs?: string[];
    ratios?: (number | undefined)[];
    alts?: string[];
    isActive: boolean;
    /** The phone's full screen: each photo has its own box and light, so they are moved through already in it. */
    full?: FullScreen;
    onImageLoad?: (e: React.SyntheticEvent<HTMLImageElement>) => void;
    /** The shape (width / height) of the photo on screen, each time it changes: full screen fits its box to it, so
     *  every photo shows whole there, not cut to the first photo's shape (owner 2026-12-15). */
    onActiveShape?: (ratio: number) => void;
    /** The post menu's Picture choice (Fill / Fit), as for a single photo or a video. */
    fit?: 'cover' | 'contain';
    /** Where the counter sits (owner 2026-12-15, design "K2" / "K2b", docs/history/design/round-12-15/carousel.png): just under
     *  the app's header (Home, whose header has the feed pill) or inside the header bar (a post opened from a
     *  profile, a notification or search: room between ← and the bell). Always centred on the screen. */
    counterInHeader?: boolean;
    /** Part of a thread shown as a carousel (owner 2026-12-15): a swipe past the first or last photo is left to the
     *  post (FeedItem), which slides to the thread's previous / next post. */
    passEdges?: boolean;
    /** The post draws the counter itself (a thread: one pill for the thread and the photos, so it never redraws). */
    hideCounter?: boolean;
    onIndexChange?: (index: number) => void;
    /** Next / previous photo from outside: big screens' arrows and keyboard. */
    stepRef?: React.RefObject<((dir: 1 | -1) => void) | null>;
    /** Coming back from the thread's next post: start on the last photo, so going back retraces the way forward. */
    startAtEnd?: boolean;
}

const SLIDE = 'transform 350ms cubic-bezier(0.32,0.72,0,1)';

export const ImageGallery: React.FC<ImageGalleryProps> = React.memo(({ images, thumbs, ratios, alts, isActive, full, onImageLoad, onActiveShape, fit = 'cover', counterInHeader = false, passEdges, hideCounter, onIndexChange, stepRef, startAtEnd }) => {
    const [activeImageIndex, setActiveImageIndex] = useState(startAtEnd ? Math.max(0, images.length - 1) : 0);
    // The finger moves the strip itself: drawing every photo again at each step was heavy (owner 2026-12-29).
    const stripRef = useRef<HTMLDivElement>(null);
    const stripAt = (index: number, offset = 0) => `translateX(calc(${-index * (100 / images.length)}% + ${offset}px))`;
    const drag = (offset: number) => {
        if (!stripRef.current) return;
        stripRef.current.style.transition = 'none';
        stripRef.current.style.transform = stripAt(activeImageIndex, offset);
    };
    const isDraggingGallery = useRef(false);
    const galleryTouchStartX = useRef(0);
    const galleryTouchStartY = useRef(0);
    const galleryAxis = useRef<'x' | 'y' | null>(null);
    const galleryDragX = useRef(0);
    // Each photo's shape as loaded (the picture's own), else Bluesky's; told for the photo on screen.
    const [loadedShapes, setLoadedShapes] = useState<Record<number, number>>({});
    const activeShape = loadedShapes[activeImageIndex] ?? ratios?.[activeImageIndex];
    useEffect(() => { onIndexChange?.(activeImageIndex); }, [activeImageIndex, onIndexChange]);
    useEffect(() => { if (stepRef) stepRef.current = (dir) => setActiveImageIndex((i) => Math.min(images.length - 1, Math.max(0, i + dir))); }, [stepRef, images.length]);
    useEffect(() => { if (activeShape) onActiveShape?.(activeShape); }, [activeShape, onActiveShape]);

    return (
        <div
            className="relative w-full h-full overflow-hidden"
            // Swiping sideways changes photo, not tab (hooks/useTabSwipe.ts).
            data-no-tab-swipe={images.length > 1 || undefined}
            onTouchStart={(e) => {
                if (e.touches.length !== 1) return;
                galleryTouchStartX.current = e.touches[0].clientX;
                galleryTouchStartY.current = e.touches[0].clientY;
                galleryAxis.current = null;
                galleryDragX.current = 0;
                isDraggingGallery.current = true;
            }}
            onTouchMove={(e) => {
                if (!isDraggingGallery.current) return;
                const dx = e.touches[0].clientX - galleryTouchStartX.current;
                const dy = e.touches[0].clientY - galleryTouchStartY.current;
                if (!galleryAxis.current) {
                    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_SLOP_PX) return;
                    // Same rule as useSwipePager, so only one of them moves.
                    galleryAxis.current = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
                }
                if (galleryAxis.current === 'y') return;
                // At the first / last photo, a swipe outwards belongs to the thread: let the post have it.
                if (passEdges && ((dx > 0 && activeImageIndex === 0) || (dx < 0 && activeImageIndex === images.length - 1))) {
                    galleryDragX.current = 0;
                    drag(0);
                    return;
                }
                galleryDragX.current = dx;
                drag(dx);
                e.stopPropagation();
            }}
            onTouchEnd={() => {
                isDraggingGallery.current = false;
                const threshold = 60;
                const next = galleryDragX.current < -threshold ? Math.min(images.length - 1, activeImageIndex + 1)
                    : galleryDragX.current > threshold ? Math.max(0, activeImageIndex - 1) : activeImageIndex;
                galleryDragX.current = 0;
                if (stripRef.current) {
                    stripRef.current.style.transition = SLIDE;
                    stripRef.current.style.transform = stripAt(next);
                }
                setActiveImageIndex(next);
            }}
        >
            {/* Slide strip */}
            <div
                ref={stripRef}
                className="flex h-full will-change-transform"
                style={{
                    width: `${images.length * 100}%`,
                    transform: stripAt(activeImageIndex),
                    transition: SLIDE
                }}
            >
                {images.map((src, idx) => {
                    // Like a single photo (owner 2026-12-16): a photo wider than the post slides slowly from one side to
                    // the other (`.photo-pan`, a transform), only while it is on screen; the others wait at their start.
                    // Each photo is clipped to its own slot, so its hidden sides never show over the next one.
                    const shape = loadedShapes[idx] ?? ratios?.[idx];
                    const near = Math.abs(idx - activeImageIndex) <= 1;
                    const photo = (
                        <PhotoFrame
                            src={feedImageSrc(src, thumbs?.[idx], ratios?.[idx], fit)}
                            alt={alts?.[idx] || `Image ${idx + 1}`}
                            shape={shape}
                            fit={fit}
                            full={full}
                            pans={isActive && idx === activeImageIndex}
                            eager={isActive && near}
                            onLoad={(e) => {
                                if (idx === 0) onImageLoad?.(e);
                                const img = e.currentTarget;
                                if (img.naturalWidth && img.naturalHeight) {
                                    const r = img.naturalWidth / img.naturalHeight;
                                    setLoadedShapes((prev) => (prev[idx] === r ? prev : { ...prev, [idx]: r }));
                                }
                            }}
                        />
                    );
                    return (
                        <div key={idx} data-gallery-slot className="relative h-full flex-shrink-0 overflow-hidden flex items-center justify-center" style={{ width: `${100 / images.length}%`, containerType: 'size' }}>
                            {full ? <FullBox shape={shape || UNKNOWN_SHAPE} full={full} whole={!!shape}>{photo}</FullBox> : photo}
                        </div>
                    );
                })}
            </div>
            {/* The counter pill (design "D1", owner 2026-12-15, docs/history/design/round-12-15/carousel-dots.png): only dots,
                one per picture, centred at the top; the dot of the picture on screen stretches into a small white pill
                with its number. In a thread, the thread's dots first, a thin line, then these. */}
            {!hideCounter && <div
                data-gallery-counter={counterInHeader ? 'header' : 'under-header'}
                aria-label={`Photo ${activeImageIndex + 1} of ${images.length}`}
                className={`absolute left-1/2 -translate-x-1/2 z-[1] flex items-center gap-1.5 rounded-full bg-black/45 backdrop-blur-xl border border-white/15 text-white pointer-events-none transition-opacity duration-300 ${counterInHeader ? 'h-7 px-2.5' : 'h-6 px-2.5'} ${full?.on ? 'opacity-0' : 'opacity-100'}`}
                style={{ top: `calc(${counterInHeader ? 13 : 51}px + var(--sat))` }}
            >
                <PhotoDots count={images.length} index={activeImageIndex} />
            </div>}
        </div>
    );
});
