import React, { useState, useRef } from 'react';

interface ImageGalleryProps {
    images: string[];
    alts?: string[];
    isActive: boolean;
    isFocused: boolean;
    onImageLoad?: (e: React.SyntheticEvent<HTMLImageElement>) => void;
}

export const ImageGallery: React.FC<ImageGalleryProps> = React.memo(({ images, alts, isActive, isFocused, onImageLoad }) => {
    const [activeImageIndex, setActiveImageIndex] = useState(0);
    const [galleryDragOffset, setGalleryDragOffset] = useState(0);
    const isDraggingGallery = useRef(false);
    const galleryTouchStartX = useRef(0);
    const galleryDragX = useRef(0);

    return (
        <div
            className="relative w-full h-full overflow-hidden"
            onTouchStart={(e) => {
                if (e.touches.length !== 1) return;
                galleryTouchStartX.current = e.touches[0].clientX;
                isDraggingGallery.current = true;
            }}
            onTouchMove={(e) => {
                if (!isDraggingGallery.current) return;
                const dx = e.touches[0].clientX - galleryTouchStartX.current;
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
                        src={src}
                        alt={alts?.[idx] || `Image ${idx + 1}`}
                        loading={isActive && Math.abs(idx - activeImageIndex) <= 1 ? 'eager' : 'lazy'}
                        className="block h-full object-cover flex-shrink-0 pointer-events-none"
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
