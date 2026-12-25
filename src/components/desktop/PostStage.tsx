import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icons } from '../../constants';

/** Room around the post, in px: the feed pill (or a viewer's back button) above; the buttons at both sides, so the
 *  post stays centred under the pill; a wide post's author and words below it. */
const TOP = 60, BOTTOM = 12, SIDE = 72, WORDS = 132, GAP = 12;
/** The two arrows and the post's buttons, one above the other: a short (wide) post's column is taller than it. */
const COLUMN = 400;
const ROUND = 'w-[42px] h-[42px] flex items-center justify-center rounded-full bg-black/50 backdrop-blur-xl border border-white/15 text-white hover:bg-white/20 active:scale-90 transition disabled:opacity-30 disabled:pointer-events-none';

/** The post `dir` away from this one in its feed, moved to. */
const goTo = (stage: HTMLElement | null, dir: 1 | -1) => {
    const scroller = stage?.closest<HTMLElement>('.snap-y');
    const target = dir === 1 ? stage?.nextElementSibling : stage?.previousElementSibling;
    const first = scroller?.firstElementChild;
    if (!scroller || !(target instanceof HTMLElement) || !(first instanceof HTMLElement)) return;
    scroller.scrollTo({ top: target.offsetTop - first.offsetTop, behavior: 'smooth' });
};

/** The wheel, one post per turn: a mouse's notch is too short for the browser to change post, and a trackpad's push
 *  goes on by itself for a second. After a step it waits for a pause, a stronger push, or WHEEL_AGAIN_MS. */
const WHEEL_REST_MS = 400, WHEEL_AGAIN_MS = 900, WHEEL_PAUSE_MS = 120;
const wheel = { steppedAt: 0, at: 0, size: 0 };
const onWheel = (e: WheelEvent) => {
    const words = (e.target as Element).closest('[data-post-below]');
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || (words && words.scrollHeight > words.clientHeight + 1)) return;
    const stage = e.currentTarget as HTMLElement;
    if (!stage.closest('.snap-y')) return;
    e.preventDefault();
    const now = performance.now(), size = Math.abs(e.deltaY);
    const fresh = now - wheel.at > WHEEL_PAUSE_MS || size > wheel.size * 1.5 || now - wheel.steppedAt > WHEEL_AGAIN_MS;
    wheel.at = now;
    wheel.size = size;
    if (size < 4 || !fresh || now - wheel.steppedAt < WHEEL_REST_MS) return;
    wheel.steppedAt = now;
    goTo(stage, e.deltaY > 0 ? 1 : -1);
};

/**
 * A post on a big screen (docs/specs/desktop.md): the phone's post (`children`) as a rounded card in the middle —
 * 9:16, or its own shape when it is wide —, its buttons beside it and next / previous above them. A wide post's
 * author and words go under it, where there is room; on the others they stay over the picture, like on a phone.
 */
export const PostStage: React.FC<{
    /** Its picture's width / height when it is wide, else 0. */
    wideShape: number;
    isActive: boolean;
    actions: React.ReactNode;
    info: React.ReactNode;
    /** The buttons' step, for the keyboard. */
    stepRef: React.RefObject<((dir: 1 | -1) => void) | null>;
    children: React.ReactNode;
}> = ({ wideShape, isActive, actions, info, stepRef, children }) => {
    const ref = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState({ w: 0, h: 0 });
    const [around, setAround] = useState({ before: false, after: false });
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        // Not React's: that one can't stop the browser's own scroll.
        el.addEventListener('wheel', onWheel, { passive: false });
        return () => { observer.disconnect(); el.removeEventListener('wheel', onWheel); };
    }, []);
    useEffect(() => {
        stepRef.current = (dir) => goTo(ref.current, dir);
        if (!isActive) return;
        const el = ref.current;
        const inFeed = !!el?.closest('.snap-y');
        const before = inFeed && !!el?.previousElementSibling, after = inFeed && !!el?.nextElementSibling;
        setAround((a) => (a.before === before && a.after === after ? a : { before, after }));
    });

    const roomW = Math.max(0, size.w - 2 * SIDE), roomH = Math.max(0, size.h - TOP - BOTTOM);
    const shape = wideShape || 9 / 16;
    const maxH = wideShape ? Math.max(0, roomH - WORDS) : roomH;
    const w = Math.round(Math.min(roomW, maxH * shape)), h = Math.round(w / shape);
    const left = Math.round((size.w - w) / 2);
    const top = wideShape ? TOP + Math.round((maxH - h) / 2) : TOP + Math.round((roomH - h) / 2);
    const columnH = Math.min(Math.max(h, COLUMN), size.h - TOP - BOTTOM);
    const columnTop = Math.max(TOP, Math.round(top + (h - columnH) / 2));
    return (
        <div ref={ref} data-post-stage className="relative w-full h-full snap-start snap-stop-always overflow-hidden flex-shrink-0">
            {w > 0 && (
                <>
                    <div data-post-card className="absolute rounded-[28px] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.55)]" style={{ left, top, width: w, height: h }}>
                        {children}
                        <div aria-hidden="true" className="absolute inset-0 rounded-[28px] border border-white/10 pointer-events-none z-[90]" />
                    </div>
                    {!!wideShape && <div data-post-below className="absolute overflow-y-auto no-scrollbar" style={{ left, top: top + h + GAP, width: w, bottom: BOTTOM }}>{info}</div>}
                    <div className="absolute z-[50] pointer-events-none" style={{ left: left + w + 6, top: columnTop, width: 60, height: columnH }}>
                        {(around.before || around.after) && isActive && (
                            <div className="absolute top-0 left-[8px] flex flex-col gap-2 pointer-events-auto">
                                <button aria-label="Previous post" disabled={!around.before} onClick={() => goTo(ref.current, -1)} className={ROUND}><Icons.ChevronUp size={20} /></button>
                                <button aria-label="Next post" disabled={!around.after} onClick={() => goTo(ref.current, 1)} className={ROUND}><Icons.ChevronDown size={20} /></button>
                            </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 h-0">{actions}</div>
                    </div>
                </>
            )}
        </div>
    );
};

/** Over the card, for a mouse: previous / next photo (or post of a thread) and a video's sound. */
export const CardButtons: React.FC<{
    hidden: boolean;
    canGo: (dir: 1 | -1) => boolean;
    onGo: (dir: 1 | -1) => void;
    /** Only a video has sound. */
    sound?: { isMuted: boolean; onToggle: () => void };
}> = ({ hidden, canGo, onGo, sound }) => {
    if (hidden) return null;
    const stop = (e: React.SyntheticEvent) => e.stopPropagation();
    const small = 'absolute z-[70] w-9 h-9 flex items-center justify-center rounded-full bg-black/45 backdrop-blur-xl border border-white/15 text-white hover:bg-black/70 active:scale-90 transition pointer-events-auto';
    return (
        <>
            {canGo(-1) && <button aria-label="Previous photo" onPointerDown={stop} onClick={() => onGo(-1)} className={`${small} left-3 top-1/2 -mt-[18px]`}><Icons.ChevronLeft size={18} /></button>}
            {canGo(1) && <button aria-label="Next photo" onPointerDown={stop} onClick={() => onGo(1)} className={`${small} right-3 top-1/2 -mt-[18px]`}><Icons.ChevronRight size={18} /></button>}
            {sound && <button data-card-sound aria-label={sound.isMuted ? 'Sound on' : 'Sound off'} onPointerDown={stop} onClick={sound.onToggle} className={`${small} right-3 top-3`}>{sound.isMuted ? <Icons.VolumeX size={17} /> : <Icons.Volume2 size={17} />}</button>}
        </>
    );
};
