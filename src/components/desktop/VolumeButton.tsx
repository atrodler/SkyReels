import React, { useRef, useState } from 'react';
import { Icons } from '../../constants';
import { setVolume, useVolume } from '../../utils/volume';

/** The bar's length, px. */
const BAR = 92;
const stop = (e: React.SyntheticEvent) => e.stopPropagation();

/** Big screens: a paused video's Mute button (owner 2026-12-27). Under the pointer it grows downwards into a standing bar
 *  with the volume; dragged to the bottom it mutes, moved up it has sound again. */
export const VolumeButton: React.FC<{ isMuted: boolean; onToggleMute: () => void }> = ({ isMuted, onToggleMute }) => {
    const volume = useVolume();
    const bar = useRef<HTMLDivElement>(null);
    const [dragging, setDragging] = useState(false);
    const level = isMuted ? 0 : volume;
    const set = (v: number) => {
        const silent = v < 0.03;
        if (!silent) setVolume(v);
        if (silent !== isMuted) onToggleMute();
    };
    const setFrom = (e: React.PointerEvent) => {
        const r = bar.current!.getBoundingClientRect();
        set(Math.min(1, Math.max(0, (r.bottom - e.clientY) / r.height)));
    };
    return (
        <div data-volume className={`w-10 rounded-[20px] bg-black/60 backdrop-blur-3xl text-white border border-white/20 shadow-2xl overflow-hidden transition-[height] duration-200 ${dragging ? 'h-[156px]' : 'h-10 hover:h-[156px] has-[:focus-visible]:h-[156px]'}`} onClick={stop} onPointerDown={stop}>
            <button aria-label={isMuted ? 'Unmute' : 'Mute'} onClick={onToggleMute} className="w-full h-[38px] flex items-center justify-center">
                {isMuted ? <Icons.VolumeX size={18} /> : <Icons.Volume2 size={18} />}
            </button>
            <div
                role="slider" tabIndex={0} aria-label="Volume" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level * 100)}
                className="w-full pt-1.5 pb-3.5 flex justify-center cursor-pointer touch-none outline-none group/bar"
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); setFrom(e); }}
                onPointerMove={(e) => { if (dragging) setFrom(e); }}
                onPointerUp={() => setDragging(false)}
                onPointerCancel={() => setDragging(false)}
                onKeyDown={(e) => {
                    const by = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 0.05 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -0.05 : 0;
                    if (!by) return;
                    e.preventDefault(); e.stopPropagation();
                    set(Math.min(1, level + by));
                }}
            >
                <div ref={bar} className="relative w-1 rounded-full bg-white/25" style={{ height: BAR }}>
                    <div className="absolute inset-x-0 bottom-0 rounded-full bg-white" style={{ height: `${level * 100}%` }} />
                    <div className="absolute left-1/2 w-3.5 h-3.5 -ml-[7px] -mb-[7px] rounded-full bg-white shadow group-focus-visible/bar:ring-2 ring-blue-400" style={{ bottom: `${level * 100}%` }} />
                </div>
            </div>
        </div>
    );
};
