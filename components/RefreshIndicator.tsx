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
export const RefreshIndicator: React.FC<{ pullY: number; isRefreshing: boolean; top?: number; pillMinY?: number; className?: string }> = ({ pullY, isRefreshing, top = 0, pillMinY = 6, className = 'z-30' }) => {
    if (pullY <= 0 && !isRefreshing) return null;
    const progress = Math.min(pullY / PULL_REFRESH_THRESHOLD_PX, 1);
    return (
        <div className={`absolute inset-x-0 pointer-events-none ${className}`} style={{ top }} aria-hidden={!isRefreshing} role="status">
            <div
                className="absolute inset-x-0 top-0 bg-[#18181b]"
                style={{
                    height: pullY,
                    backgroundImage: 'radial-gradient(circle at center, rgba(0,0,0,0.8) 1.5px, transparent 2px)',
                    backgroundSize: '12px 12px',
                }}
            />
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
