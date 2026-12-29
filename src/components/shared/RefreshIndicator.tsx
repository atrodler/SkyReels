import React from 'react';
import { Icons } from '../../constants';
import { PULL_REFRESH_THRESHOLD_PX } from '../../config';
import { PULL_EASE, usePullState, type PullStore } from '../../hooks/useGestures';

/**
 * Pull-to-refresh indicator, the same on every screen (see `useGestures`).
 * Place it next to the pulled content, in a positioned parent, drawn above it.
 *
 * - The dotted strip fills the gap the content leaves. It starts at `top`.
 * - The content's edge gets round corners (design "P1") and a soft shadow with a
 *   thin light line (round 2 "shadow 2"), so it reads as a layer over the dots.
 * - The pill is a ring that fills as you pull, the same colours all along; full,
 *   it shows the refresh sign; refreshing, it spins. It comes out from under the
 *   header (`pillFrom`) and quickly settles in the middle of the gap.
 */
const DOTS: React.CSSProperties = {
    backgroundColor: '#18181b',
    backgroundImage: 'radial-gradient(circle at center, rgba(0,0,0,0.8) 1.5px, transparent 2px)',
    backgroundSize: '12px 12px',
};
/** Corner radius of the gap (design "P1", owner 2026-12-05), reached after a short pull. */
const CORNER_RADIUS = 24;
const PILL = 36;
/** How far up the edge's shadow reaches. */
const EDGE_SHADOW = 60;
const RING_R = 11;
const RING_LEN = 2 * Math.PI * RING_R;

/** Taller than any pull: the moving pieces keep this size and only slide, so nothing is arranged or painted again while the
 *  finger moves (owner 2026-12-29: the pull started slow; before, the gap grew: ~60 arrangements of the page per pull). */
const TALL = 480;

/**
 * A dotted corner piece that makes the content's edge look rounded: it covers the content's corner outside a circle of
 * radius `--r` (set by the indicator). It moves with the edge, and the dots in it the other way, so they stay in line
 * with the gap's.
 */
const Corner: React.FC<{ side: 'left' | 'right'; back: string; transition: string }> = ({ side, back, transition }) => {
    const mask = `radial-gradient(circle at ${side === 'left' ? '100%' : '0%'} 100%, transparent calc(var(--r) - 0.5px), #000 var(--r)) ${side} top / var(--r) var(--r) no-repeat`;
    return (
        <div aria-hidden="true" className="absolute top-0 overflow-hidden" style={{ [side]: 0, width: CORNER_RADIUS, height: CORNER_RADIUS, WebkitMask: mask, mask }}>
            <div data-pull-slide className="absolute inset-x-0 top-0" style={{ ...DOTS, height: TALL + CORNER_RADIUS, backgroundPosition: `${side} 0px top 0px`, transform: back, transition }} />
        </div>
    );
};

type Phase = 'idle' | 'pulling' | 'ready';

/**
 * Always mounted: every moving part follows the pull's CSS variables (`yVar`, `nVar`),
 * which change in the same frame as the content, so the dots are there from the first
 * pixel of the pull (owner 2026-12-16: the gap showed black for a moment while this
 * mounted). React re-renders it only when the pull starts, ends or passes the threshold.
 */
export const RefreshIndicator: React.FC<{
    pull: PullStore;
    isRefreshing: boolean;
    top?: number | string;
    pillFrom?: number;
    className?: string;
}> = ({ pull, isRefreshing, top = 0, pillFrom = 0, className = 'z-30' }) => {
    const phase = usePullState<Phase>(pull, (y) => (y <= 0 ? 'idle' : y > PULL_REFRESH_THRESHOLD_PX ? 'ready' : 'pulling'));
    const live = phase !== 'idle' || isRefreshing;
    const ready = isRefreshing || phase === 'ready';

    // The gap and the edge follow the pull's CSS variables, written on this element (`data-pull-indicator`) in the
    // same frame as the content's (no lag behind it).
    const Y = `var(${pull.yVar}, 0px)`;
    const N = `var(${pull.nVar}, 0)`;
    const slide = `transform var(${pull.durVar}, 0ms) ${PULL_EASE}`;
    /** Against the edge's own way down. */
    const back = `translateY(calc(-1 * ${Y}))`;
    const vars = {
        // Design "P1": the content's edge gets round corners, growing with the pull.
        '--r': `calc(clamp(0, ${N} / 2, ${CORNER_RADIUS}) * 1px)`,
        // The edge's shadow and light line come in over the first 30 px.
        '--k': `min(1, ${N} / 30)`,
    } as React.CSSProperties;
    // The pill: from just under the header to the middle of the gap, quickly (ease-out over 36 px).
    // A header at the screen's top is lower by the phone's status bar.
    const bar = pillFrom ? 'var(--sat)' : '0px';
    const start = `calc(${pillFrom - PILL / 2 - 4}px + ${bar})`;
    const target = `max(${pillFrom + PILL / 2 + 6}px + ${bar}, (${pillFrom}px + ${bar} + ${Y}) / 2)`;
    const pillVars = {
        '--pt': `min(1, ${N} / 36)`,
        '--pe': 'calc(1 - (1 - var(--pt)) * (1 - var(--pt)) * (1 - var(--pt)))',
    } as React.CSSProperties;
    const label = isRefreshing ? 'Refreshing...' : ready ? 'Release to refresh' : 'Pull to refresh';

    return (
        <div data-pull-indicator={pull.id} className={`absolute inset-x-0 pointer-events-none ${className}`} style={{ top, ...vars }} role="status">
            {live && <span className="sr-only">{label}</span>}
            <div className="absolute inset-x-0 top-0 overflow-hidden" style={{ height: TALL }}>
                {/* The gap: a dotted strip that comes down with the content; its dots stay still on the screen. */}
                <div data-refresh-gap data-pull-slide className="absolute inset-x-0 top-0 overflow-hidden" style={{ height: TALL, transform: `translateY(calc(${Y} - ${TALL}px))`, transition: slide }}>
                    <div data-pull-slide className="absolute inset-0" style={{ ...DOTS, transform: `translateY(calc(${TALL}px - ${Y}))`, transition: slide }} />
                </div>
                {/* The content's edge: round corners, then a shadow up onto the dots and a thin light line. */}
                <div data-pull-slide className="absolute inset-x-0 top-0" style={{ height: CORNER_RADIUS, transform: `translateY(${Y})`, transition: slide }}>
                    <Corner side="left" back={back} transition={slide} />
                    <Corner side="right" back={back} transition={slide} />
                    <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ top: -EDGE_SHADOW }}>
                        <div
                            data-refresh-edge
                            className="absolute inset-x-0"
                            style={{
                                top: EDGE_SHADOW, height: CORNER_RADIUS + 48, borderRadius: 'var(--r) var(--r) 0 0', opacity: 'var(--k)',
                                boxShadow: '0 -10px 24px -4px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,255,255,0.12)',
                            }}
                        />
                    </div>
                </div>
            </div>
            {/* The pill comes out from under the header line. */}
            <div className="absolute inset-x-0 overflow-hidden" style={{ top: `calc(${pillFrom}px + ${bar})`, height: TALL }}>
                <div
                    data-refresh-pill={isRefreshing ? 'refreshing' : ready ? 'ready' : live ? 'pulling' : 'idle'}
                    data-pull-slide
                    className="absolute left-1/2 rounded-full bg-[rgb(9_11_13/0.86)] border border-white/10 shadow-xl flex items-center justify-center"
                    style={{
                        ...pillVars,
                        width: PILL, height: PILL, marginLeft: -PILL / 2,
                        transform: `translateY(calc(${start} + (${target} - ${start}) * var(--pe) - ${pillFrom + PILL / 2}px - ${bar}))`,
                        transition: slide,
                    }}
                >
                    <svg width={28} height={28} viewBox="0 0 28 28" className={isRefreshing ? 'animate-spin' : ''}>
                        <circle cx={14} cy={14} r={RING_R} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth={2.5} />
                        <circle
                            cx={14} cy={14} r={RING_R} fill="none" stroke="#60a5fa" strokeWidth={2.5} strokeLinecap="round"
                            style={{ strokeDasharray: isRefreshing ? `${RING_LEN * 0.28}px ${RING_LEN}px` : `calc(${RING_LEN}px * min(1, ${N} / ${PULL_REFRESH_THRESHOLD_PX})) ${RING_LEN}px` }}
                            transform="rotate(-90 14 14)"
                        />
                    </svg>
                    <Icons.RefreshCw
                        size={12} strokeWidth={2.75}
                        className="absolute text-blue-400 transition-all duration-200"
                        style={{ opacity: ready && !isRefreshing ? 1 : 0, transform: `scale(${ready && !isRefreshing ? 1 : 0.5})` }}
                    />
                </div>
            </div>
        </div>
    );
};
