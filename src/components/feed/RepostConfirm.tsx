import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useInFront } from '../../hooks/useInFront';
import { isDesktop } from '../../utils/desktop';
import { Icons } from '../../constants';

/** "Repost or Quote", over the post. Fades and pops in; stays drawn 200 ms after closing for the fade out. */
export const RepostConfirm: React.FC<{ isOpen: boolean; onClose: () => void; onRepost: () => void; onQuote: () => void }> = ({ isOpen, onClose, onRepost, onQuote }) => {
    const [isVisible, setIsVisible] = useState(false);
    const [shouldRender, setShouldRender] = useState(false);
    useInFront(isOpen);

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setShouldRender(true);
            requestAnimationFrame(() => {
                requestAnimationFrame(() => {
                    setIsVisible(true);
                });
            });
        } else {
            setIsVisible(false);
            timer = setTimeout(() => {
                setShouldRender(false);
            }, 200);
        }
        return () => clearTimeout(timer);
    }, [isOpen]);

    // Opened with the keyboard (big screens): the arrows go through it (hooks/usePromptKeys.ts), Enter chooses, Escape or R closes only this.
    const boxRef = useRef<HTMLDivElement>(null);
    const repostRef = useRef<HTMLButtonElement>(null);
    const close = useRef(onClose);
    close.current = onClose;
    // As soon as it is drawn: a quick Escape came before and was lost.
    useLayoutEffect(() => {
        if (!isOpen || !shouldRender || !isDesktop()) return;
        const box = boxRef.current;
        repostRef.current?.focus({ preventScroll: true });
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' || (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey)) { e.preventDefault(); e.stopImmediatePropagation(); close.current(); } };
        window.addEventListener('keydown', onKey, true);
        return () => {
            window.removeEventListener('keydown', onKey, true);
            // The keyboard goes back to the feed.
            const at = document.activeElement as HTMLElement | null;
            if (box?.contains(at)) at?.blur();
        };
    }, [isOpen, shouldRender]);

    if (!shouldRender) return null;
    return (
        <div data-no-swipe ref={boxRef} role={isOpen ? 'dialog' : undefined} aria-modal={isOpen || undefined} aria-label="Repost or quote" className={`absolute inset-0 z-[100] bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center cursor-default transition-opacity duration-200 ease-out touch-pan-x ${isVisible ? 'opacity-100' : 'opacity-0'}`} onClick={(e) => { e.stopPropagation(); onClose(); }}>
            <div className={`bg-zinc-900/85 backdrop-blur-3xl border border-white/10 rounded-3xl p-5 w-[280px] shadow-2xl flex flex-col transition-all duration-200 ease-[cubic-bezier(0.18,0.89,0.32,1.28)] ${isVisible ? 'scale-100 opacity-100 translate-y-0' : 'scale-90 opacity-0 translate-y-2'}`} onClick={(e) => e.stopPropagation()}>
                <div className="flex items-center gap-4 mb-4">
                    <div className="w-12 h-12 rounded-full bg-green-500/20 flex items-center justify-center text-green-400 border border-green-500/30 shadow-[0_0_15px_rgba(74,222,128,0.2)] flex-shrink-0"><Icons.Repeat size={24} /></div>
                    <div className="flex flex-col items-start min-w-0"><h3 className="text-base font-bold text-white text-left">Repost or Quote</h3><p className="text-gray-400 text-left text-xs leading-relaxed">Share this with your followers</p></div>
                </div>
                <div className="flex flex-col gap-2 w-full">
                    <button ref={repostRef} onClick={(e) => { e.stopPropagation(); onRepost(); }} className="w-full py-3 rounded-xl bg-green-500 text-black font-bold text-xs hover:bg-green-400 transition-colors shadow-[0_0_20px_rgba(34,197,94,0.4)] flex items-center justify-center gap-2"><Icons.Repeat size={16} /> Repost</button>
                    <button onClick={(e) => { e.stopPropagation(); onQuote(); }} className="w-full py-3 rounded-xl bg-blue-600 text-white font-bold text-xs hover:bg-blue-500 transition-colors shadow-[0_0_20px_rgba(37,99,235,0.4)] flex items-center justify-center gap-2"><Icons.Quote size={16} fill="currentColor" /> Quote Post</button>
                    <button onClick={(e) => { e.stopPropagation(); onClose(); }} className="w-full py-3 rounded-xl bg-white/5 text-white font-bold text-xs hover:bg-white/10 transition-colors mt-1">Cancel</button>
                </div>
            </div>
        </div>
    );
};
