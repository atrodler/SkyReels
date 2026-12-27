import React, { useEffect, useRef, useState } from 'react';
import type Hls from 'hls.js';
import { loadHls } from '../../utils/loadHls';

const clock = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

/**
 * Big screens: the picture of a moment of the video, over its time bar (owner 2026-12-27). A second, silent player of the
 * same video in its smallest quality, which only loads the pieces it is asked for. It is there from the first time the
 * pointer is on the bar until the post is left.
 */
export const TimePreview: React.FC<{ src: string; poster?: string; shape: number; time: number; x: number; isShown: boolean }> = ({ src, poster, shape, time, x, isShown }) => {
    const ref = useRef<HTMLVideoElement>(null);
    const wanted = useRef(time);
    wanted.current = time;
    const [ready, setReady] = useState(false);

    useEffect(() => {
        const video = ref.current;
        if (!video) return;
        let hls: Hls | null = null, gone = false;
        const useOwn = () => { video.preload = 'auto'; video.src = src; };
        if (!/\.m3u8(\?|$)/.test(src)) useOwn();
        else loadHls().then((H) => {
            if (gone) return;
            if (!H.isSupported()) { useOwn(); return; }
            hls = new H({ startLevel: 0, startPosition: wanted.current, maxBufferLength: 1, maxMaxBufferLength: 2, backBufferLength: 60 });
            hls.on(H.Events.MANIFEST_PARSED, () => { if (hls) hls.currentLevel = 0; });
            hls.loadSource(src);
            hls.attachMedia(video);
        }).catch(() => { /* the poster and the time, then */ });
        return () => { gone = true; try { hls?.destroy(); } catch { /* gone */ } video.removeAttribute('src'); };
    }, [src]);

    // One jump at a time: the pointer goes faster than a video can be moved.
    const go = () => {
        const video = ref.current;
        if (video && video.readyState > 0 && !video.seeking && Math.abs(video.currentTime - wanted.current) > 0.2) video.currentTime = wanted.current;
    };
    useEffect(go, [time]);

    const w = Math.round(shape >= 1 ? 200 : Math.max(88, 156 * shape)), h = Math.round(Math.min(156, w / shape));
    return (
        <div data-time-preview className={`absolute bottom-[26px] z-[100] pointer-events-none flex flex-col items-center gap-1.5 transition-opacity duration-150 ${isShown ? 'opacity-100' : 'opacity-0'}`}
            style={{ left: `clamp(${w / 2 + 13}px, ${x}px, calc(100% - ${w / 2 + 13}px))`, transform: 'translateX(-50%)' }}>
            <div className="relative rounded-[12px] overflow-hidden bg-black border-2 border-white shadow-[0_10px_30px_rgba(0,0,0,0.6)]" style={{ width: w, height: h }}>
                {!ready && poster && <img src={poster} alt="" className="absolute inset-0 w-full h-full object-cover" />}
                <video ref={ref} muted playsInline onLoadedMetadata={go} onSeeked={() => { setReady(true); go(); }} className={`absolute inset-0 w-full h-full object-cover ${ready ? '' : 'opacity-0'}`} />
            </div>
            <span className="px-2 h-[22px] flex items-center rounded-full bg-black/80 text-white text-[12px] font-bold tabular-nums">{clock(time)}</span>
        </div>
    );
};
