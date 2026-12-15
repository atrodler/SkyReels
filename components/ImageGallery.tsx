import React, { useState, useRef } from 'react';
import { SWIPE_SLOP_PX } from '../config';
import { feedImageSrc } from '../utils/imageSize';
import { Icons } from '../constants';

interface ImageGalleryProps {
    images: string[];
    /** Aligned with `images`: each photo's small copy and shape, to load the small one when it looks the same. */
    thumbs?: string[];
    ratios?: (number | undefined)[];
    alts?: string[];
    isActive: boolean;
    isFocused: boolean;
    onImageLoad?: (e: React.SyntheticEvent<HTMLImageElement>) => void;
    /** The post menu's Picture choice (Fill / Fit), as for a single photo or a video. */
    fit?: 'cover' | 'contain';
    /** Where the counter sits (owner 2026-12-15, design "K2" / "K2b", docs/design/round-12-15/carousel.png): just under
     *  the app's header (Home, whose header has the feed pill) or inside the header bar (a post opened from a
     *  profile, a notification or search: room between ← and the bell). Always centred on the screen. */
    counterInHeader?: boolean;
}

export const ImageGallery: React.FC<ImageGalleryProps> = React.memo(({ images, thumbs, ratios, alts, isActive, isFocused, onImageLoad, fit = 'cover', counterInHeader = false }) => {
    const [activeImageIndex, setActiveImageIndex] = useState(0);
    const [galleryDragOffset, setGalleryDragOffset] = useState(0);
    const isDraggingGallery = useRef(false);
    const galleryTouchStartX = useRef(0);
    const galleryTouchStartY = useRef(0);
    const galleryAxis = useRef<'x' | 'y' | null>(null);
    const galleryDragX = useRef(0);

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
                galleryDragX.current = dx;
                setGalleryDragOffset(dx);
                e.stopPropagation();
            }}
            onTouchEnd={() => {
                isDraggingGallery.current = false;
                const threshold = 60;
                if (galleryDragX.current < -threshold && activeImageIndex < (images.length - 1)) {
                    setActiveImageIndex(prev => prev + 1);
                } else if (galleryDragX.current > threshold && activeImageIndex > 0) {
                    setActiveImageIndex(prev => prev - 1);
                }
                galleryDragX.current = 0;
                setGalleryDragOffset(0);
            }}
        >
            {/* Slide strip */}
            <div
                className="flex h-full will-change-transform"
                style={{
                    width: `${images.length * 100}%`,
                    transform: `translateX(calc(${-activeImageIndex * (100 / images.length)}% + ${galleryDragOffset / images.length}px))`,
                    transition: isDraggingGallery.current ? 'none' : 'transform 350ms cubic-bezier(0.32,0.72,0,1)'
                }}
            >
                {images.map((src, idx) => (
                    <img
                        key={idx}
                        src={feedImageSrc(src, thumbs?.[idx], ratios?.[idx], fit as 'cover' | 'contain')}
                        alt={alts?.[idx] || `Image ${idx + 1}`}
                        loading={isActive && Math.abs(idx - activeImageIndex) <= 1 ? 'eager' : 'lazy'}
                        className={`block h-full object-${fit} flex-shrink-0 pointer-events-none`}
                        style={{ width: `${100 / images.length}%` }}
                        onLoad={idx === 0 ? onImageLoad : undefined}
                    />
                ))}
            </div>
            {/* The counter pill: ▣ 1 / 3 and a dot per picture, centred at the top (the dots by the caption are gone). */}
            <div
                data-gallery-counter={counterInHeader ? 'header' : 'under-header'}
                className={`absolute left-1/2 -translate-x-1/2 z-[1] flex items-center gap-2 rounded-full bg-black/45 backdrop-blur-xl border border-white/15 font-bold text-white pointer-events-none transition-opacity duration-300 ${counterInHeader ? 'h-8 px-3 text-[12px]' : 'h-7 px-2.5 text-[11px]'} ${isFocused ? 'opacity-0' : 'opacity-100'}`}
                style={{ top: `calc(${counterInHeader ? 11 : 56}px + env(safe-area-inset-top, 0px))` }}
            >
                <Icons.Copy size={counterInHeader ? 13 : 12} strokeWidth={2.5} />
                <span className="tabular-nums">{activeImageIndex + 1} / {images.length}</span>
                <span className="flex items-center gap-1">
                    {images.map((_, idx) => (
                        <span key={idx} className={`w-[5px] h-[5px] rounded-full transition-colors duration-300 ${idx === activeImageIndex ? 'bg-white' : 'bg-white/40'}`} />
                    ))}
                </span>
            </div>
        </div>
    );
});
