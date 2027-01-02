/** The profile photo enlarged from where it was, after a tap on it. Split from ProfileTab.tsx 2026-12-19, unchanged. */
import React, { useState, useRef, useLayoutEffect } from 'react';

export const AvatarLightbox: React.FC<{ rect: DOMRect; src: string; onClose: () => void }> = ({ rect, src, onClose }) => {
    const [isActive, setIsActive] = useState(false);
    const [isClosing, setIsClosing] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const [imgStyle, setImgStyle] = useState<React.CSSProperties>({
        position: 'absolute',
        top: 0,
        left: 0,
        width: rect.width,
        height: rect.height,
        borderRadius: '50%',
        transform: 'translateZ(0)',
        opacity: 0
    });

    useLayoutEffect(() => {
        if (!containerRef.current) return;
        const containerRect = containerRef.current.getBoundingClientRect();
        const startTop = rect.top - containerRect.top;
        const startLeft = rect.left - containerRect.left;

        setImgStyle({
            position: 'absolute',
            top: startTop,
            left: startLeft,
            width: rect.width,
            height: rect.height,
            borderRadius: '50%',
            transform: 'translateZ(0)',
            transition: 'none',
            opacity: 1
        });

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                setIsActive(true);
                const size = Math.min(containerRect.width * 0.9, 380);
                const targetTop = (containerRect.height - size) / 2;
                const targetLeft = (containerRect.width - size) / 2;

                setImgStyle({
                    position: 'absolute',
                    top: targetTop,
                    left: targetLeft,
                    width: size,
                    height: size,
                    borderRadius: '50%',
                    transform: 'translateZ(0)',
                    opacity: 1,
                    transition: 'all 0.4s ease-[cubic-bezier(0.2,0.8,0.2,1)]',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)'
                });
            });
        });
    }, [rect]);

    const handleClose = () => {
        if (!containerRef.current || isClosing) return;
        setIsClosing(true);
        setIsActive(false);

        const containerRect = containerRef.current.getBoundingClientRect();
        const endTop = rect.top - containerRect.top;
        const endLeft = rect.left - containerRect.left;

        setImgStyle({
            position: 'absolute',
            top: endTop,
            left: endLeft,
            width: rect.width,
            height: rect.height,
            borderRadius: '50%',
            transform: 'translateZ(0)',
            opacity: 1,
            transition: 'all 0.35s ease-[cubic-bezier(0.32,0.72,0,1)]',
            boxShadow: 'none'
        });
        setTimeout(onClose, 350);
    };

    return (
        <div ref={containerRef} data-keeps-tab className="absolute inset-0 z-[200] flex items-center justify-center" onClick={handleClose}>
            <div className={`absolute inset-0 bg-black/90 backdrop-blur-xl transition-opacity duration-300 ease-out ${isActive ? 'opacity-100' : 'opacity-0'}`} />
            <img
                src={src}
                className="z-[210] object-cover cursor-zoom-out"
                style={imgStyle}
                alt="Enlarged profile"
                onClick={(e) => { e.stopPropagation(); handleClose(); }}
            />
        </div>
    );
};
