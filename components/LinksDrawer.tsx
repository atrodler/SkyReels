
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useOpeningSlide } from '../hooks/useOpeningSlide';
import { useSheetDrag } from '../hooks/useSheetDrag';
import { Icons } from '../constants';
import { useProfileLinks } from '../hooks/useProfileLinks';

import { User } from '../types';

interface LinksDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    user?: User | null;
    /** A mention: open that account inside SkyReels. */
    onOpenMention?: (handle: string) => void;
    /** A hashtag: search it inside SkyReels. */
    onOpenTag?: (tag: string) => void;
}

const LinksDrawer: React.FC<LinksDrawerProps> = ({ isOpen, onClose, user, onOpenMention, onOpenTag }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const drawerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setIsRendered(true);
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered, onClose);




    const gathered = useProfileLinks(user);
    type Row = { key: string; title: string; detail: string; icon: any; color: string; badge: string; href?: string; open?: () => void };
    const rows: Row[] = useMemo(() => [
        ...gathered.links.map((l): Row => {
            const clean = l.url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
            return {
                key: `l-${l.url}`, title: clean.split('/')[0], detail: clean, icon: Icons.Link,
                color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20', badge: l.fromPost ? 'From a post' : 'Link',
                href: /^https?:\/\//i.test(l.url) ? l.url : `https://${l.url}`,
            };
        }),
        // Mentions and hashtags open inside SkyReels (owner 2026-12-14): the account's card, the hashtag's search.
        ...gathered.mentions.map((h): Row => ({
            key: `m-${h}`, title: h, detail: `@${h}`, icon: Icons.AtSign, color: 'text-blue-400 bg-blue-500/10 border-blue-500/20', badge: 'Mention',
            open: () => onOpenMention?.(h),
        })),
        ...gathered.tags.map((t): Row => ({
            key: `t-${t}`, title: `#${t}`, detail: 'Search posts with this hashtag', icon: Icons.Hash, color: 'text-violet-400 bg-violet-500/10 border-violet-500/20', badge: 'Hashtag',
            open: () => onOpenTag?.(`#${t}`),
        })),
    ], [gathered, onOpenMention, onOpenTag]);

    if (!isRendered) return null;

    return (
        <div className="absolute inset-0 z-[940] flex items-end justify-center pointer-events-none">
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-400 ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />
            <div
                ref={drawerRef}
                className={`w-full md:max-w-md bg-[#121212]/80 backdrop-blur-xl border-t border-white/10 rounded-t-[30px] p-6 pb-10 pointer-events-auto transform transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] shadow-2xl ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mb-6" />
                {rows.length === 0 ? (
                    <div className="py-10 text-center text-gray-500 font-bold uppercase tracking-widest text-xs">No links or mentions</div>
                ) : (
                    <div data-profile-links className="space-y-2 max-h-[60dvh] overflow-y-auto no-scrollbar">
                        {rows.map((row) => {
                            const inner = (
                                <>
                                    <div className={`w-10 h-10 rounded-[10px] flex items-center justify-center border transition-transform group-hover:scale-105 shrink-0 ${row.color}`}>
                                        <row.icon size={18} />
                                    </div>
                                    <div className="flex-1 min-w-0 text-left">
                                        <div className="flex items-center gap-2 mb-0.5">
                                            <h4 className="font-bold text-white text-[13px] tracking-tight truncate">{row.title}</h4>
                                            <span className="text-[8px] uppercase tracking-wider bg-white/10 px-1.5 py-0.5 rounded text-gray-300 border border-white/5 font-bold shrink-0">{row.badge}</span>
                                        </div>
                                        <p className="text-[11px] text-gray-500 truncate font-mono">{row.detail}</p>
                                    </div>
                                    <div className="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-gray-500 group-hover:text-white transition-colors shrink-0">
                                        {row.href ? <Icons.ExternalLink size={12} /> : <Icons.ChevronRight size={14} />}
                                    </div>
                                </>
                            );
                            const cls = 'w-full flex items-center gap-3 p-2.5 bg-white/5 hover:bg-white/10 rounded-xl border border-white/5 transition-all active:scale-95 group';
                            return row.href
                                ? <a key={row.key} data-profile-link={row.badge} href={row.href} target="_blank" rel="noopener noreferrer" className={cls}>{inner}</a>
                                : <button key={row.key} type="button" data-profile-link={row.badge} onClick={row.open} className={cls}>{inner}</button>;
                        })}
                    </div>
                )}
            </div>
        </div>
    )
};

export default LinksDrawer;
