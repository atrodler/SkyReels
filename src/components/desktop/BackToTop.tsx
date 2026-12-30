import React, { useEffect, useState } from 'react';
import { Icons } from '../../constants';

/**
 * Big screens (a phone has its dock for this): the round button at a page's bottom right that goes back to its top, once
 * scrolled (a profile, owner 2026-12-26; Explore, Feeds, Trends, People and the search results, 2026-12-30).
 * `scroller`: the list on screen; it is drawn again only when the button comes or goes.
 */
export const BackToTop: React.FC<{
    scroller: React.RefObject<HTMLElement | null>;
    /** There is a pill at the bottom middle: in a narrow page the button goes above it. */
    overPill?: boolean;
}> = ({ scroller, overPill }) => {
    const [isFarDown, setIsFarDown] = useState(false);
    // After every draw of the page: another tab's list may be the one on screen by then.
    useEffect(() => {
        const el = scroller.current;
        const look = () => setIsFarDown(!!el && el.scrollTop > el.clientHeight * 0.4);
        look();
        el?.addEventListener('scroll', look, { passive: true });
        return () => el?.removeEventListener('scroll', look);
    });
    return (
        <div className="@container absolute inset-x-0 bottom-0 z-[155] pointer-events-none">
            <button data-back-to-top aria-label="Back to top" title="Back to top" tabIndex={isFarDown ? 0 : -1} aria-hidden={!isFarDown}
                onClick={() => scroller.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                className={`absolute bottom-3 right-3 ${overPill ? '@max-[900px]:bottom-[64px]' : ''} w-11 h-11 flex items-center justify-center rounded-full bg-white text-black shadow-[0_8px_24px_rgba(0,0,0,0.5)] hover:bg-zinc-200 active:scale-90 transition-all duration-300 ${isFarDown ? 'opacity-100 pointer-events-auto' : 'opacity-0 translate-y-3 pointer-events-none'}`}>
                <Icons.ArrowUp size={20} strokeWidth={2.5} />
            </button>
        </div>
    );
};
