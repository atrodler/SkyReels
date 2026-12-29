import React, { useLayoutEffect, useRef, useState } from 'react';
import { dotsThatFit, dotWindow } from '../../utils/dotWindow';

/** One dot per post or photo; the one on screen is a small pill with its number: **blue** for a thread's posts, white for a
 *  carousel's photos (design "A", owner 2026-12-15, docs/history/design/round-12-15/thread-pill.png). Too many for the room
 *  there is: only those around it, a smaller one at each side with more (owner 2026-12-29). */
const Dots: React.FC<{ kind: 'thread' | 'photos'; count: number; index: number; size: number }> = ({ kind, count, index, size }) => {
    const { start, end, before, after } = dotWindow(count, index, size);
    return (
        <span className="flex items-center gap-1.5">
            {Array.from({ length: end - start }, (_, k) => start + k).map((i) => i === index
                ? <span key={i} data-thread-dot={kind === 'thread' ? 'on' : undefined} data-gallery-dot={kind === 'photos' ? 'on' : undefined}
                    className={`h-[14px] min-w-[18px] px-1 rounded-full text-[9px] font-black tabular-nums flex items-center justify-center ${kind === 'thread' ? 'bg-blue-500 text-white' : 'bg-white text-black'}`}>{i + 1}</span>
                : <span key={i} data-dot={(i === start && before) || (i === end - 1 && after) ? 'more' : ''}
                    className={`w-[5px] h-[5px] rounded-full bg-white/40 ${(i === start && before) || (i === end - 1 && after) ? 'scale-[0.6]' : ''}`} />)}
        </span>
    );
};

/** What the pill must not touch at each side, being centred: in the header, the menu and the back button; under it, a paused
 *  video's buttons. */
const SIDE_IN_HEADER = 106, SIDE_UNDER = 58;
/** Its own padding and border; and the thin line between the thread's dots and the photos'. */
const PILL_EDGES = 22, LINE = 17;

/**
 * The pill of a carousel ("D1"), of a thread, or of both: the thread's dots, a thin line, then the photos'. Centred at the
 * top, in the header or just under it. In a thread it is always the same element (only its dots change), so it never
 * redraws when the post changes.
 */
export const CounterPill: React.FC<{
    posts?: number; postIndex?: number; photos?: number; photoIndex?: number;
    inHeader: boolean; isHidden: boolean; className?: string;
}> = ({ posts = 0, postIndex = 0, photos = 0, photoIndex = 0, inHeader, isHidden, className = '' }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [room, setRoom] = useState(() => window.innerWidth);
    useLayoutEffect(() => {
        const box = ref.current?.parentElement;
        if (!box) return;
        setRoom(box.clientWidth);
        const seen = new ResizeObserver(() => setRoom(box.clientWidth));
        seen.observe(box);
        return () => seen.disconnect();
    }, []);
    const both = posts > 0 && photos > 0;
    const [postDots, photoDots] = dotsThatFit(room - 2 * (inHeader ? SIDE_IN_HEADER : SIDE_UNDER) - PILL_EDGES - (both ? LINE : 0), posts, photos);
    const photo = Math.min(photoIndex, photos - 1);
    const where = inHeader ? 'header' : 'under-header';
    return (
        <div
            ref={ref}
            data-thread-dots={photos ? undefined : where}
            data-gallery-counter={photos ? where : undefined}
            aria-label={photos ? `Photo ${photo + 1} of ${photos}` : `Post ${postIndex + 1} of ${posts} in this thread`}
            className={`absolute left-1/2 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-black/45 backdrop-blur-xl border border-white/15 text-white pointer-events-none transition-opacity duration-300 px-2.5 ${inHeader ? 'top-[calc(13px+var(--sat))] h-7' : 'top-[calc(51px+var(--sat))] h-6'} ${isHidden ? 'opacity-0' : 'opacity-100'} ${className}`}
        >
            {posts > 0 && <span data-thread-dots-in-gallery={both ? true : undefined} className="flex"><Dots kind="thread" count={posts} index={postIndex} size={postDots} /></span>}
            {both && <span className="w-px h-3 bg-white/25 mx-0.5" />}
            {photos > 0 && <Dots kind="photos" count={photos} index={photo} size={photoDots} />}
        </div>
    );
};
