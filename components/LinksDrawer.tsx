
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Icons, extractProfileLinks } from '../constants';

import { User } from '../types';

interface LinksDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    user?: User | null;
}

const LinksDrawer: React.FC<LinksDrawerProps> = ({ isOpen, onClose, user }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [isDragging, setIsDragging] = useState(false);
    const drawerRef = useRef<HTMLDivElement>(null);
    const startYRef = useRef(0);
    const [dragOffset, setDragOffset] = useState(0);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setIsRendered(true);
            setDragOffset(0);
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    setIsAnimating(true);
                });
            });
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);

    const handleTouchStart = (e: React.TouchEvent) => {
        setIsDragging(true);
        startYRef.current = e.touches[0].clientY;
        if (drawerRef.current) drawerRef.current.style.transition = 'none';
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        if (!isDragging) return;
        const currentY = e.touches[0].clientY;
        const deltaY = currentY - startYRef.current;
        if (deltaY > 0) setDragOffset(deltaY);
    };

    const handleTouchEnd = () => {
        if (!isDragging) return;
        setIsDragging(false);
        if (drawerRef.current) drawerRef.current.style.transition = 'transform 0.4s cubic-bezier(0.32, 0.72, 0, 1)';

        if (dragOffset > 100) onClose();
        else setDragOffset(0);
    };

    const allLinks = useMemo(() => {
        const rawDescription = (user?.description || '').slice(0, 2000);
        const { links: bioLinks } = extractProfileLinks(rawDescription);
        const mentions = Array.from(rawDescription.matchAll(/(?:^|\s)(@[\w.-]+)/g)).map(m => m[1]);
        const uniqueMentions = Array.from(new Set(mentions as string[])).map((mention: string) => {
            const cleanHandle = mention.replace(/^@/, '');
            return {
                title: cleanHandle,
                url: mention,
                fullUrl: `https://bsky.app/profile/${cleanHandle}`,
                icon: Icons.AtSign,
                color: 'text-blue-400 bg-blue-500/10 border-blue-500/20',
                badge: 'Mention'
            };
        });
        const parsedLinks = bioLinks.length > 0 ? bioLinks.map((url) => {
            const cleanUrl = url.replace(/https?:\/\//, '').replace(/\/$/, '');
            return {
                title: cleanUrl.split('/')[0],
                url: cleanUrl,
                fullUrl: url.startsWith('http') ? url : `https://${url}`,
                icon: Icons.Link,
                color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
                badge: 'Link'
            };
        }) : [];
        return [...uniqueMentions, ...parsedLinks];
    }, [user?.description]);

    if (!isRendered) return null;

    const currentTransform = `translateY(${isAnimating ? dragOffset : 100}%)`;

    return (
        <div className="absolute inset-0 z-[940] flex items-end justify-center pointer-events-none">
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-400 ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />
            <div
                ref={drawerRef}
                className="w-full max-w-md bg-[#121212]/80 backdrop-blur-xl border-t border-white/10 rounded-t-[30px] p-6 pb-10 pointer-events-auto transform transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] shadow-2xl"
                style={{ transform: currentTransform }}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
            >
                <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-6" />
                {allLinks.length === 0 ? (
                    <div className="py-10 text-center text-gray-500 font-bold uppercase tracking-widest text-xs">No links or mentions</div>
                ) : (
                    <div className="space-y-2">
                        {allLinks.map((link, i) => (
                            <a key={i} href={link.fullUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 p-2.5 bg-white/5 hover:bg-white/10 rounded-xl border border-white/5 transition-all active:scale-95 group">
                                <div className={`w-10 h-10 rounded-[10px] flex items-center justify-center border transition-transform group-hover:scale-105 ${link.color}`}>
                                    <link.icon size={18} />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-0.5">
                                        <h4 className="font-bold text-white text-[13px] tracking-tight">{link.title}</h4>
                                        {link.badge && <span className="text-[8px] uppercase tracking-wider bg-white/10 px-1.5 py-0.5 rounded text-gray-300 border border-white/5 font-bold">{link.badge}</span>}
                                    </div>
                                    <p className="text-[11px] text-gray-500 truncate font-mono">{link.url}</p>
                                </div>
                                <div className="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-gray-500 group-hover:text-white transition-colors">
                                    <Icons.ExternalLink size={12} />
                                </div>
                            </a>
                        ))}
                    </div>
                )}
            </div>
        </div>
    )
};

export default LinksDrawer;
