import React, { useState, useRef } from 'react';
import { SWIPE_SLOP_PX } from '../config';
import { feedImageSrc } from '../utils/imageSize';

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
}

export const ImageGallery: React.FC<ImageGalleryProps> = React.memo(({ images, thumbs, ratios, alts, isActive, isFocused, onImageLoad, fit = 'cover' }) => {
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
            {/* Image counter badge */}
            <div className="absolute top-3 right-3 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded-full text-[11px] font-bold text-white pointer-events-none">
                {activeImageIndex + 1} / {images.length}
            </div>
            {/* Dot indicators */}
            <div className={`absolute bottom-14 left-0 right-0 flex justify-center gap-1.5 pointer-events-none transition-opacity duration-300 ${isFocused ? 'opacity-0' : 'opacity-100'}`}>
                {images.map((_, idx) => (
                    <div
                        key={idx}
                        className={`rounded-full transition-all duration-300 ${idx === activeImageIndex
                            ? 'w-4 h-1.5 bg-white'
                            : 'w-1.5 h-1.5 bg-white/40'
                            }`}
                    />
                ))}
            </div>
        </div>
    );
});
