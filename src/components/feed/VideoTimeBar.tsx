import React, { type RefObject } from 'react';

const clock = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

/** The video's time bar along the post's bottom, and while dragging it the time above the finger. */
export const VideoTimeBar: React.FC<{
    barRef: RefObject<HTMLDivElement | null>;
    video: HTMLVideoElement | null;
    progress: number;
    isScrubbing: boolean;
    tooltipX: number;
    isFocused: boolean;
    bottomOffset: number;
    onScrubStart: (e: React.PointerEvent) => void;
}> = ({ barRef, video, progress, isScrubbing, tooltipX, isFocused, bottomOffset, onScrubStart }) => (
    <>
        <div ref={barRef} className={`progress-bar-container absolute left-[13px] right-[13px] h-3 flex items-end cursor-pointer z-[60] touch-none group/bar transition-all duration-200 ${isScrubbing ? 'h-6' : 'hover:h-4'} ${isFocused && !isScrubbing ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'}`} style={{ bottom: `${1 + bottomOffset}px` }} onPointerDown={onScrubStart}>
            <div className={`w-full bg-white/20 backdrop-blur-md overflow-hidden relative drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)] transition-all duration-200 ${isScrubbing ? 'h-2' : 'h-1 group-hover/bar:h-1.5'}`}>
                <div className="h-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)] relative" style={{ width: `${progress}%` }}>
                    <div className={`absolute right-0 top-1/2 -translate-x-1/2 w-4 h-4 bg-white rounded-full shadow-[0_0_15px_rgba(255,255,255,0.8)] scale-0 transition-transform duration-200 ${isScrubbing ? 'scale-100' : 'group-hover/bar:scale-75'}`} />
                </div>
            </div>
        </div>

        {isScrubbing && video && (
            <div
                className="absolute bottom-[50px] pointer-events-none z-[100]"
                style={{ left: `${tooltipX}px`, transform: 'translateX(-50%)' }}
            >
                <div className="bg-black/90 backdrop-blur-xl px-5 py-2.5 rounded-full border border-white/10 shadow-[0_12px_48px_rgba(0,0,0,0.9)] flex items-center justify-center gap-2 min-w-[120px] animate-slide-up origin-bottom">
                    <span className="text-[16px] font-bold text-white tabular-nums font-mono tracking-tighter">
                        {isNaN(video.currentTime) ? '0:00' : clock(video.currentTime)}
                    </span>
                    <span className="text-white/20 text-[16px] font-mono">/</span>
                    <span className="text-[16px] font-bold text-white/40 tabular-nums font-mono tracking-tighter">
                        {!isFinite(video.duration) || isNaN(video.duration) ? '--:--' : clock(video.duration)}
                    </span>
                </div>
            </div>
        )}
    </>
);
