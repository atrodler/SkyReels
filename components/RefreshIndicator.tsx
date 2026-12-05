import React from 'react';
import { Icons } from '../constants';
import { PULL_REFRESH_THRESHOLD_PX } from '../config';

/**
 * Pull-to-refresh indicator, the same on every screen (see `useGestures`).
 * Place it next to the pulled content, in a positioned parent, drawn above it:
 * the dotted strip fills exactly the gap the content leaves (`pullY` tall, from
 * `top`), and the pill sits in that gap, but never higher than `pillMinY`
 * (e.g. below a header drawn over the content).
 */
const DOTS: React.CSSProperties = {
    backgroundColor: '#18181b',
    backgroundImage: 'radial-gradient(circle at center, rgba(0,0,0,0.8) 1.5px, transparent 2px)',
    backgroundSize: '12px 12px',
};
/** Corner radius of the gap (design "P1", owner 2026-12-05), reached after a short pull. */
const CORNER_RADIUS = 24;

/**
 * A dotted corner piece that makes the edge next to the gap look rounded: it
 * covers the corner of whatever is there (the content below the gap, or the
 * header above it) outside a circle of radius `r`.
 */
const Corner: React.FC<{ r: number; y: number; side: 'left' | 'right'; edge: 'top' | 'bottom' }> = ({ r, y, side, edge }) => {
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
            }}
        />
    );
};

export const RefreshIndicator: React.FC<{ pullY: number; isRefreshing: boolean; top?: number; pillMinY?: number; className?: string }> = ({ pullY, isRefreshing, top = 0, pillMinY = 6, className = 'z-30' }) => {
    if (pullY <= 0 && !isRefreshing) return null;
    const progress = Math.min(pullY / PULL_REFRESH_THRESHOLD_PX, 1);
    // Design "P1": the edges on both sides of the gap get round corners, growing with the pull.
    const r = Math.round(Math.min(CORNER_RADIUS, pullY / 2));
    return (
        <div className={`absolute inset-x-0 pointer-events-none ${className}`} style={{ top }} aria-hidden={!isRefreshing} role="status">
            <div data-refresh-gap className="absolute inset-x-0 top-0" style={{ ...DOTS, height: pullY }} />
            {r > 1 && (
                <>
                    {/* The content below the gap */}
                    <Corner r={r} y={pullY} side="left" edge="bottom" />
                    <Corner r={r} y={pullY} side="right" edge="bottom" />
                    {/* The header (or screen edge) above it */}
                    <Corner r={r} y={-r} side="left" edge="top" />
                    <Corner r={r} y={-r} side="right" edge="top" />
                </>
            )}
            <div className="absolute inset-x-0 top-0 flex justify-center">
                <div
                    className="bg-black/60 backdrop-blur-md px-4 py-2 rounded-full border border-white/10 shadow-xl flex items-center gap-2"
                    style={{
                        // Centred in the gap, never above it.
                        transform: `translateY(${Math.max(pullY / 2 - 18, pillMinY)}px) scale(${0.6 + 0.4 * progress})`,
                        opacity: progress,
                    }}
                >
                    <Icons.RefreshCw size={14} className={`text-white/80 ${isRefreshing ? 'animate-spin text-blue-400' : ''}`} style={{ transform: isRefreshing ? undefined : `rotate(${pullY * 3}deg)` }} />
                    <span className="text-[11px] font-bold tracking-wide text-white/90">
                        {isRefreshing ? 'Refreshing...' : pullY > PULL_REFRESH_THRESHOLD_PX ? 'Release to refresh' : 'Pull to refresh'}
                    </span>
                </div>
            </div>
        </div>
    );
};
