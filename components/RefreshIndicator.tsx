import React, { useEffect, useState } from 'react';
import { Icons } from '../constants';
import { PULL_REFRESH_THRESHOLD_PX } from '../config';
import { PULL_EASE, PULL_SETTLE_MS, usePullState, type PullStore } from '../hooks/useGestures';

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
 * header above it) outside a circle of radius `r`.
 */
const Corner: React.FC<{ r: number; y: number; side: 'left' | 'right'; edge: 'top' | 'bottom'; style?: React.CSSProperties }> = ({ r, y, side, edge, style }) => {
    // The circle's centre is the piece's corner that points into the content/header.
    const at = `${side === 'left' ? '100%' : '0%'} ${edge === 'bottom' ? '100%' : '0%'}`;
    const mask = `radial-gradient(circle at ${at}, transparent ${r - 0.5}px, #000 ${r}px)`;
    return (
        <div
            aria-hidden="true"
            className="absolute"
            style={{
                ...DOTS,
                top: y, [side]: 0, width: r, height: r,
                // Keeps the dots in line with the strip's.
                backgroundPosition: `${side === 'left' ? '0px' : 'right 0px'} ${-y}px`,
                WebkitMaskImage: mask, maskImage: mask,
                ...style,
            }}
        />
    );
};

const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

export const RefreshIndicator: React.FC<{
    pull: PullStore;
    isRefreshing: boolean;
    top?: number;
    rest?: number;
    pillFrom?: number;
    className?: string;
}> = ({ pull, isRefreshing, top = 0, rest = 0, pillFrom = rest, className = 'z-30' }) => {
    const { y, pulling } = usePullState(pull);
    const live = y > 0 || isRefreshing;
    // Stays drawn while the content settles back, so the gap closes with it.
    const [settling, setSettling] = useState(false);
    useEffect(() => {
        if (live) { setSettling(true); return; }
        const t = setTimeout(() => setSettling(false), PULL_SETTLE_MS + 20);
        return () => clearTimeout(t);
    }, [live]);
    if (!live && !settling) return null;

    // The gap and the edge follow the same CSS variables as the content (no lag behind it).
    const Y = `var(${pull.yVar}, 0px)`;
    const atEdge = `calc(${rest}px + ${Y})`;
    const move = (props: string[]) => props.map((p) => `${p} var(${pull.durVar}, 0ms) ${PULL_EASE}`).join(', ');
    const edge = rest + y;
    const progress = Math.min(y / PULL_REFRESH_THRESHOLD_PX, 1);
    const ready = isRefreshing || y > PULL_REFRESH_THRESHOLD_PX;
    // Design "P1": the content's edge gets round corners, growing with the pull.
    const r = Math.max(1, Math.round(Math.min(CORNER_RADIUS, y / 2)));
    // The pill: from just under the header to the middle of the gap, quickly.
    const target = Math.max(pillFrom + PILL / 2 + 6, (pillFrom + edge) / 2);
    const start = pillFrom - PILL / 2 - 4;
    const centre = start + (target - start) * easeOut(Math.min(y / 36, 1));
    const label = isRefreshing ? 'Refreshing...' : ready ? 'Release to refresh' : 'Pull to refresh';

    return (
        <div className={`absolute inset-x-0 pointer-events-none ${className}`} style={{ top }} role="status">
            <span className="sr-only">{label}</span>
            {/* The header band above the content's resting edge: the dots show behind it too. */}
            {rest > 0 && <div className="absolute inset-x-0 top-0" style={{ ...DOTS, height: rest, opacity: Math.min(y / 24, 1), transition: move(['opacity']) }} />}
            <div data-refresh-gap className="absolute inset-x-0" style={{ ...DOTS, backgroundPosition: `0 ${-rest}px`, top: rest, height: Y, transition: move(['height']) }} />
            {/* The content's edge: round corners, then a shadow up onto the dots and a thin light line. */}
            <Corner r={r} y={edge} side="left" edge="bottom" style={{ top: atEdge, backgroundPosition: `0px calc(-1 * ${atEdge})`, transition: move(['top', 'background-position']) }} />
            <Corner r={r} y={edge} side="right" edge="bottom" style={{ top: atEdge, backgroundPosition: `right 0px top calc(-1 * ${atEdge})`, transition: move(['top', 'background-position']) }} />
            {top > 0 && r > 1 && (
                <>
                    {/* A header (or screen edge) above it */}
                    <Corner r={r} y={-r} side="left" edge="top" />
                    <Corner r={r} y={-r} side="right" edge="top" />
                </>
            )}
            <div className="absolute inset-x-0 top-0 overflow-hidden" style={{ height: `calc(${atEdge} + ${r}px)`, transition: move(['height']) }}>
                <div
                    data-refresh-edge
                    className="absolute inset-x-0"
                    style={{
                        top: atEdge, height: r + 48, borderRadius: `${r}px ${r}px 0 0`,
                        boxShadow: `0 -10px 24px -4px rgba(0,0,0,${0.85 * Math.min(y / 30, 1)}), inset 0 1px 0 rgba(255,255,255,${0.12 * Math.min(y / 30, 1)})`,
                        transition: move(['top']),
                    }}
                />
            </div>
            {/* The pill comes out from under the header line. */}
            <div className="absolute inset-x-0 bottom-[-100vh] overflow-hidden" style={{ top: pillFrom }}>
                <div
                    data-refresh-pill={isRefreshing ? 'refreshing' : ready ? 'ready' : 'pulling'}
                    className="absolute left-1/2 rounded-full bg-black/70 backdrop-blur-md border border-white/10 shadow-xl flex items-center justify-center"
                    style={{
                        width: PILL, height: PILL, marginLeft: -PILL / 2,
                        transform: `translateY(${centre - pillFrom - PILL / 2}px)`,
                        transition: move(['transform']),
                    }}
                >
                    <svg width={28} height={28} viewBox="0 0 28 28" className={isRefreshing ? 'animate-spin' : ''}>
                        <circle cx={14} cy={14} r={RING_R} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth={2.5} />
                        <circle
                            cx={14} cy={14} r={RING_R} fill="none" stroke="#60a5fa" strokeWidth={2.5} strokeLinecap="round"
                            strokeDasharray={`${RING_LEN * (isRefreshing ? 0.28 : progress)} ${RING_LEN}`}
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
