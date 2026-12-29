import React from 'react';
import { Icons } from '../../constants';
import { PULL_REFRESH_THRESHOLD_PX } from '../../config';
import { PULL_EASE, usePullState, type PullStore } from '../../hooks/useGestures';

/**
 * Pull-to-refresh indicator, the same on every screen (see `useGestures`).
 * Place it next to the pulled content, in a positioned parent, drawn above it.
 *
 * - The dotted strip fills the gap the content leaves. It starts at `top`; `rest`
 *   is where the content's edge sits before the pull (a header band above it, e.g.
 *   Profile's toolbar, shows the dots too, fading in — owner 2026-12-10).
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
const RING_R = 11;
const RING_LEN = 2 * Math.PI * RING_R;

/**
 * A dotted corner piece that makes the edge next to the gap look rounded: it
 * covers the corner of whatever is there (the content below the gap, or the
 * header above it) outside a circle of radius `--r` (set by the indicator).
 * `top` and `bgY` are CSS values, so the piece moves with the pull's variables.
 */
const Corner: React.FC<{ top: string; bgY: string; side: 'left' | 'right'; edge: 'top' | 'bottom'; transition?: string }> = ({ top, bgY, side, edge, transition }) => {
    // The circle's centre is the piece's corner that points into the content/header.
    const at = `${side === 'left' ? '100%' : '0%'} ${edge === 'bottom' ? '100%' : '0%'}`;
    const mask = `radial-gradient(circle at ${at}, transparent calc(var(--r) - 0.5px), #000 var(--r))`;
    return (
        <div
            aria-hidden="true"
            className="absolute"
            style={{
                ...DOTS,
                top, [side]: 0, width: 'var(--r)', height: 'var(--r)',
                // Keeps the dots in line with the strip's.
                backgroundPosition: `${side === 'left' ? '0px' : 'right 0px'} ${bgY}`,
                WebkitMaskImage: mask, maskImage: mask,
                transition,
            }}
        />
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
    rest?: number;
    pillFrom?: number;
    className?: string;
}> = ({ pull, isRefreshing, top = 0, rest = 0, pillFrom = rest, className = 'z-30' }) => {
    const phase = usePullState<Phase>(pull, (y) => (y <= 0 ? 'idle' : y > PULL_REFRESH_THRESHOLD_PX ? 'ready' : 'pulling'));
    const live = phase !== 'idle' || isRefreshing;
    const ready = isRefreshing || phase === 'ready';

    // The gap and the edge follow the pull's CSS variables, written on this element (`data-pull-indicator`) in the
    // same frame as the content's (no lag behind it).
    const Y = `var(${pull.yVar}, 0px)`;
    const N = `var(${pull.nVar}, 0)`;
    const atEdge = `calc(${rest}px + ${Y})`;
    const move = (props: string[]) => props.map((p) => `${p} var(${pull.durVar}, 0ms) ${PULL_EASE}`).join(', ');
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
    const target = `max(${pillFrom + PILL / 2 + 6}px + ${bar}, (${pillFrom + rest}px + ${bar} + ${Y}) / 2)`;
    const pillVars = {
        '--pt': `min(1, ${N} / 36)`,
        '--pe': 'calc(1 - (1 - var(--pt)) * (1 - var(--pt)) * (1 - var(--pt)))',
    } as React.CSSProperties;
    const label = isRefreshing ? 'Refreshing...' : ready ? 'Release to refresh' : 'Pull to refresh';

    return (
        <div data-pull-indicator={pull.id} className={`absolute inset-x-0 pointer-events-none ${className}`} style={{ top, ...vars }} role="status">
            {live && <span className="sr-only">{label}</span>}
            {/* The header band above the content's resting edge: the dots show behind it too. */}
            {rest > 0 && <div className="absolute inset-x-0 top-0" style={{ ...DOTS, height: rest, opacity: `min(1, ${N} / 24)`, transition: move(['opacity']) }} />}
            <div data-refresh-gap className="absolute inset-x-0" style={{ ...DOTS, backgroundPosition: `0 ${-rest}px`, top: rest, height: Y, transition: move(['height']) }} />
            {/* The content's edge: round corners, then a shadow up onto the dots and a thin light line. */}
            <Corner side="left" edge="bottom" top={atEdge} bgY={`calc(-1 * ${atEdge})`} transition={move(['top', 'background-position'])} />
            <Corner side="right" edge="bottom" top={atEdge} bgY={`top calc(-1 * ${atEdge})`} transition={move(['top', 'background-position'])} />
            {typeof top === 'number' && top > 0 && (
                <>
                    {/* A header (or screen edge) above it */}
                    <Corner side="left" edge="top" top="calc(-1 * var(--r))" bgY="var(--r)" />
                    <Corner side="right" edge="top" top="calc(-1 * var(--r))" bgY="top var(--r)" />
                </>
            )}
            <div className="absolute inset-x-0 top-0 overflow-hidden" style={{ height: `calc(${atEdge} + var(--r))`, transition: move(['height']) }}>
                <div
                    data-refresh-edge
                    className="absolute inset-x-0"
                    style={{
                        top: atEdge, height: 'calc(var(--r) + 48px)', borderRadius: 'var(--r) var(--r) 0 0',
                        boxShadow: '0 -10px 24px -4px rgba(0,0,0,calc(0.85 * var(--k))), inset 0 1px 0 rgba(255,255,255,calc(0.12 * var(--k)))',
                        transition: move(['top']),
                    }}
                />
            </div>
            {/* The pill comes out from under the header line. Its clip box only reaches a little past the gap
                (it grows with the pull): a box down to the screen's bottom on every screen cost ~40 MB. */}
            <div className="absolute inset-x-0 overflow-hidden" style={{ top: `calc(${pillFrom}px + ${bar})`, height: `calc(${rest - pillFrom + PILL + 24}px + ${Y})`, transition: move(['height']) }}>
                <div
                    data-refresh-pill={isRefreshing ? 'refreshing' : ready ? 'ready' : live ? 'pulling' : 'idle'}
                    className="absolute left-1/2 rounded-full bg-black/70 backdrop-blur-md border border-white/10 shadow-xl flex items-center justify-center"
                    style={{
                        ...pillVars,
                        width: PILL, height: PILL, marginLeft: -PILL / 2,
                        transform: `translateY(calc(${start} + (${target} - ${start}) * var(--pe) - ${pillFrom + PILL / 2}px - ${bar}))`,
                        transition: move(['transform']),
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
