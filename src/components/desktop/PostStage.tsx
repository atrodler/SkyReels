import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icons } from '../../constants';
import { STAGE_MOVE_MS } from '../feed/postLayout';

const ROUND = 'w-[42px] h-[42px] flex items-center justify-center rounded-full bg-black/50 border border-white/15 text-white hover:bg-white/20 active:scale-90 transition disabled:opacity-30 disabled:pointer-events-none';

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
type Zoom = (at?: { x: number; y: number }) => void;
const wheel = { steppedAt: 0, at: 0, size: 0 };
const onWheel = (e: WheelEvent, zoom?: Zoom) => {
    // Two fingers on a trackpad, or Ctrl and the wheel: closer.
    if (e.ctrlKey && zoom) { e.preventDefault(); if (e.deltaY < 0) zoom({ x: e.clientX, y: e.clientY }); return; }
    const words = (e.target as Element).closest('[data-post-words]');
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

const stop = (e: React.SyntheticEvent) => e.stopPropagation();
const SMALL = 'absolute z-[70] w-9 h-9 flex items-center justify-center rounded-full bg-black/45 border border-white/15 text-white hover:bg-white/20 active:scale-90 transition pointer-events-auto';

/**
 * A post on a big screen (docs/specs/desktop.md): the phone's post (`children`) as a rounded card in the middle, its
 * buttons beside it, next / previous above them, and at both sides, outside the picture, the arrows of a carousel or a
 * thread. Where everything goes is plain CSS (`.post-parts`, src/index.css), so nothing is drawn again while the
 * columns change width. In full screen the same CSS gives it the whole window's height.
 */
export const PostStage: React.FC<{
    /** The card's width / height. */
    shape: number;
    isActive: boolean;
    actions: React.ReactNode;
    /** The buttons' step, for the keyboard. */
    stepRef: React.RefObject<((dir: 1 | -1) => void) | null>;
    /** A carousel or a thread: its arrows. */
    side?: { canGo: (dir: 1 | -1) => boolean; onGo: (dir: 1 | -1) => void };
    /** The card's widest (px): a text post doesn't need more. */
    maxWidth?: number;
    /** A photo: looking at it closely. */
    onZoom?: Zoom;
    children: React.ReactNode;
}> = ({ shape, isActive, actions, stepRef, side, maxWidth, onZoom, children }) => {
    const ref = useRef<HTMLDivElement>(null);
    const parts = useRef<HTMLDivElement>(null);
    const [around, setAround] = useState({ before: false, after: false });
    const zoomRef = useRef(onZoom);
    zoomRef.current = onZoom;
    useEffect(() => {
        const el = ref.current;
        // Not React's: that one can't stop the browser's own scroll.
        const turn = (e: WheelEvent) => onWheel(e, zoomRef.current);
        el?.addEventListener('wheel', turn, { passive: false });
        return () => el?.removeEventListener('wheel', turn);
    }, []);
    useEffect(() => {
        stepRef.current = (dir) => goTo(ref.current, dir);
        if (!isActive) return;
        const el = ref.current;
        const inFeed = !!el?.closest('.snap-y');
        const before = inFeed && !!el?.previousElementSibling, after = inFeed && !!el?.nextElementSibling;
        setAround((a) => (a.before === before && a.after === after ? a : { before, after }));
    });
    // Only a change of shape is animated: with the columns the post must follow at once.
    const lastShape = useRef(shape);
    useLayoutEffect(() => {
        const el = parts.current;
        if (!el || lastShape.current === shape) return;
        lastShape.current = shape;
        if (!isActive) return;
        el.classList.add('post-morph');
        const timer = setTimeout(() => el.classList.remove('post-morph'), STAGE_MOVE_MS + 20);
        return () => { clearTimeout(timer); el.classList.remove('post-morph'); };
    }, [shape, isActive]);

    return (
        <div ref={ref} data-post-stage className="post-stage relative w-full h-full snap-start snap-stop-always overflow-hidden flex-shrink-0">
            <div ref={parts} className="post-parts absolute inset-0" style={{ '--shape': shape, '--max-w': `${maxWidth ?? 9999}px` } as React.CSSProperties}>
                <div data-post-card className="post-card absolute rounded-[28px] overflow-hidden shadow-[0_16px_40px_rgba(0,0,0,0.5)]">
                    {children}
                    {onZoom && isActive && (
                        <button data-zoom-button aria-label="Look closely" title="Look closely (Z)" onPointerDown={stop} onClick={(e) => { stop(e); onZoom(); }}
                            className="absolute right-3 top-3 z-[60] w-9 h-9 flex items-center justify-center rounded-full bg-black/45 border border-white/15 text-white hover:bg-black/70 active:scale-90">
                            <Icons.ZoomIn size={17} />
                        </button>
                    )}
                    <div aria-hidden="true" data-post-edge className="absolute inset-0 rounded-[28px] border border-white/10 pointer-events-none z-[90]" />
                </div>
                {side && isActive && ([-1, 1] as const).map((dir) => side.canGo(dir) && (
                    <button key={dir} aria-label={dir === 1 ? 'Next photo' : 'Previous photo'} onPointerDown={stop} onClick={() => side.onGo(dir)} className={`${SMALL} post-arrow ${dir === 1 ? 'post-arrow-right' : 'post-arrow-left'}`}>
                        {dir === 1 ? <Icons.ChevronRight size={18} /> : <Icons.ChevronLeft size={18} />}
                    </button>
                ))}
                <div className="post-side absolute z-[50] w-[60px] pointer-events-none">
                    {(around.before || around.after) && isActive && (
                        <div className="absolute top-0 left-[8px] flex flex-col gap-2 pointer-events-auto">
                            <button aria-label="Previous post" disabled={!around.before} onClick={() => goTo(ref.current, -1)} className={ROUND}><Icons.ChevronUp size={20} /></button>
                            <button aria-label="Next post" disabled={!around.after} onClick={() => goTo(ref.current, 1)} className={ROUND}><Icons.ChevronDown size={20} /></button>
                        </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-0">{actions}</div>
                </div>
            </div>
        </div>
    );
};
