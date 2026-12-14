import { useEffect, useRef } from 'react';
// @ts-ignore
import { loadHls } from '../utils/loadHls';

interface UseVideoPlaybackOptions {
    videoUrl?: string;
    isActive: boolean;
    isPaused: boolean;
    isScrubbing: boolean;
    isStoryMode: boolean;
    shouldRenderVideo: boolean;
    /** Settings → playback speed (1 = normal). */
    playbackRate?: number;
    /** HLS quality: automatic, highest level or lowest level (data saver). */
    quality?: 'auto' | 'hd' | 'saver';
}

/** Picks the HLS level for a quality setting (-1 = automatic). */
const applyQuality = (hls: any, quality: 'auto' | 'hd' | 'saver') => {
    const levels = hls?.levels?.length ?? 0;
    if (!levels) return;
    hls.currentLevel = quality === 'hd' ? levels - 1 : quality === 'saver' ? 0 : -1;
}

export const useVideoPlayback = ({ 
    videoUrl, 
    isActive, 
    isPaused, 
    isScrubbing, 
    isStoryMode,
    shouldRenderVideo,
    playbackRate = 1,
    quality = 'auto',
}: UseVideoPlaybackOptions) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const hlsRef = useRef<any>(null);
    const qualityRef = useRef(quality);
    qualityRef.current = quality;
    const playRef = useRef(false);
    playRef.current = !!(isActive && !isPaused && !isScrubbing);

    // ── HLS initialization — re-runs when URL or mount status changes ──
    useEffect(() => {
        const video = videoRef.current;
        if (!video || !videoUrl || !shouldRenderVideo) return;

        let cancelled = false;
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
                        maxBufferLength: 15,
                        maxMaxBufferLength: 30,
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
            if (hlsRef.current) {
                try { hlsRef.current.destroy(); } catch {}
                hlsRef.current = null;
            }
        };
    }, [videoUrl, shouldRenderVideo]); // ← Trigger on mount (shouldRenderVideo)

    // ── Play/Pause control — runs independently of source initialization ──
    useEffect(() => {
        const video = videoRef.current;
        if (!video || !videoUrl) return;
        
        if (isActive && !isPaused && !isScrubbing) {
            video.play().catch(e => console.debug('Auto-play blocked', e));
        } else {
            video.pause();
        }
    }, [isActive, isPaused, isScrubbing, videoUrl]);

    // ── Speed and quality — apply without touching the source ──
    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        video.defaultPlaybackRate = playbackRate;
        video.playbackRate = playbackRate;
    }, [playbackRate, videoUrl, shouldRenderVideo]);

    useEffect(() => { applyQuality(hlsRef.current, quality); }, [quality]);

    return { videoRef };
};
