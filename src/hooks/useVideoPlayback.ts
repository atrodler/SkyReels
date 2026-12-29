import { useEffect, useRef } from 'react';
import type Hls from 'hls.js';
import { loadHls } from '../utils/loadHls';
import { useVolume } from '../utils/volume';
import { watchEndStall } from '../utils/endStall';

interface UseVideoPlaybackOptions {
    videoUrl?: string;
    /** Which post's <video> this is (it is keyed by the post): a new element needs the source again even when
     *  the URL is the same — two posts of a thread can share one video (owner 2026-12-16). */
    sourceKey?: string;
    isActive: boolean;
    isPaused: boolean;
    isScrubbing: boolean;
    shouldRenderVideo: boolean;
    /** Settings → playback speed (1 = normal). */
    playbackRate?: number;
    /** HLS quality: automatic, highest level or lowest level (data saver). */
    quality?: 'auto' | 'hd' | 'saver';
}

/** How often the play guard looks at a playing video, and how long it may sit still before it is nudged. */
const PLAY_GUARD_MS = 500;
const STILL_LIMIT_MS = 2000;

/** Picks the HLS level for a quality setting (-1 = automatic). */
const applyQuality = (hls: Hls | null, quality: 'auto' | 'hd' | 'saver') => {
    const levels = hls?.levels?.length ?? 0;
    if (!levels) return;
    hls!.currentLevel = quality === 'hd' ? levels - 1 : quality === 'saver' ? 0 : -1;
}

/** How far ahead a player buffers: 15 s (up to 30) for the post on screen, 6 s (up to 8) for its neighbours. */
const bufferFor = (active: boolean) => active
    ? { maxBufferLength: 15, maxMaxBufferLength: 30 }
    : { maxBufferLength: 6, maxMaxBufferLength: 8 };

export const useVideoPlayback = ({ 
    videoUrl, 
    sourceKey,
    isActive, 
    isPaused, 
    isScrubbing, 
    shouldRenderVideo,
    playbackRate = 1,
    quality = 'auto',
}: UseVideoPlaybackOptions) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const hlsRef = useRef<Hls | null>(null);
    const qualityRef = useRef(quality);
    qualityRef.current = quality;
    const playRef = useRef(false);
    playRef.current = !!(isActive && !isPaused && !isScrubbing);
    const activeRef = useRef(false);
    activeRef.current = !!isActive;

    // ── HLS initialization — re-runs when URL or mount status changes ──
    useEffect(() => {
        const video = videoRef.current;
        if (!video || !videoUrl || !shouldRenderVideo) return;

        let cancelled = false;
        // A video (often a GIF) that stops just before its end starts over (utils/endStall.ts).
        const unwatch = watchEndStall(video);
        if (videoUrl.includes('.m3u8')) {
            loadHls().then((Hls) => {
                if (cancelled) return;
                if (Hls.isSupported()) {
                    if (hlsRef.current) { try { hlsRef.current.destroy(); } catch {} }
                    const hls = new Hls({
                        enableWorker: true,
                        lowLatencyMode: false,
                        startLevel: 1,
                        capLevelToPlayerSize: true,
                        ...bufferFor(activeRef.current),
                        backBufferLength: 30,
                        abrEwmaDefaultEstimate: 2000000,
                        progressive: true,
                    });
                    hlsRef.current = hls;
                    hls.loadSource(videoUrl);
                    hls.attachMedia(video);

                    // Auto-play once data is ready (reads the latest play state, the load was async)
                    hls.on(Hls.Events.MANIFEST_PARSED, () => {
                        applyQuality(hls, qualityRef.current);
                        if (playRef.current) {
                            video.play().catch(e => console.debug('HLS auto-play blocked', e));
                        }
                    });
                } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
                    video.src = videoUrl;
                }
            }).catch(() => { if (!cancelled) video.src = videoUrl; });
        } else {
            video.src = videoUrl;
        }

        return () => {
            cancelled = true;
            unwatch();
            if (hlsRef.current) {
                try { hlsRef.current.destroy(); } catch {}
                hlsRef.current = null;
            }
        };
    }, [videoUrl, sourceKey, shouldRenderVideo]); // ← Trigger on mount (shouldRenderVideo) and on a new element

    // ── Play/Pause control — runs independently of source initialization ──
    useEffect(() => {
        const video = videoRef.current;
        if (!video || !videoUrl) return;
        
        if (isActive && !isPaused && !isScrubbing) {
            video.play().catch(e => console.debug('Auto-play blocked', e));
        } else {
            video.pause();
        }
    }, [isActive, isPaused, isScrubbing, videoUrl, sourceKey]);

    // ── Play guard — a video that should play never stays still ──
    // play() can be refused or cut short (a pause() racing it, the source still attaching), and a player can
    // stop advancing while it says it plays: the screen showed "playing" over a still frame until the owner
    // paused and played again (owner 2026-12-17). While the post should play: start it again as soon as it has
    // data, and every moment check it moves; if it sits still, jump a gap at its start or ask hls.js to load.
    useEffect(() => {
        const video = videoRef.current;
        if (!video || !videoUrl || !isActive || isPaused || isScrubbing) return;
        const kick = () => {
            if (!playRef.current || video.ended || !video.paused) return;
            video.play().catch(e => console.debug('Auto-play retry blocked', e));
        };
        const ready = ['loadeddata', 'canplay'] as const;
        ready.forEach((ev) => video.addEventListener(ev, kick));
        let lastTime = video.currentTime;
        let stillFor = 0;
        const timer = setInterval(() => {
            if (!playRef.current || video.ended || document.hidden) { stillFor = 0; return; }
            if (video.paused) { kick(); return; }
            if (video.currentTime !== lastTime) { lastTime = video.currentTime; stillFor = 0; return; }
            stillFor += PLAY_GUARD_MS;
            if (stillFor < STILL_LIMIT_MS) return;
            stillFor = 0;
            const b = video.buffered;
            if (b.length > 0 && video.currentTime < b.start(0)) {
                video.currentTime = b.start(0) + 0.05;     // a gap before the first data: step over it
            } else if (hlsRef.current) {
                try { hlsRef.current.startLoad(video.currentTime); } catch {}
            }
            video.play().catch(() => {});
        }, PLAY_GUARD_MS);
        return () => {
            clearInterval(timer);
            ready.forEach((ev) => video.removeEventListener(ev, kick));
        };
    }, [isActive, isPaused, isScrubbing, videoUrl, sourceKey, shouldRenderVideo]);

    // ── Speed and quality — apply without touching the source ──
    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        video.defaultPlaybackRate = playbackRate;
        video.playbackRate = playbackRate;
    }, [playbackRate, videoUrl, sourceKey, shouldRenderVideo]);

    const volume = useVolume();
    useEffect(() => { if (videoRef.current) videoRef.current.volume = volume; }, [volume, videoUrl, sourceKey, shouldRenderVideo]);

    useEffect(() => { applyQuality(hlsRef.current, quality); }, [quality]);

    // The posts next to the one on screen keep a player ready (instant start when swiped to) but buffer
    // only their first seconds; the one on screen buffers ahead as before. hls.js reads these on every check.
    useEffect(() => {
        if (hlsRef.current) Object.assign(hlsRef.current.config, bufferFor(!!isActive));
    }, [isActive]);

    return { videoRef };
};
