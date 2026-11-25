import { useEffect, useRef } from 'react';
// @ts-ignore
import Hls from 'hls.js';

interface UseVideoPlaybackOptions {
    videoUrl?: string;
    isActive: boolean;
    isPaused: boolean;
    isScrubbing: boolean;
    isStoryMode: boolean;
    shouldRenderVideo: boolean;
}

export const useVideoPlayback = ({ 
    videoUrl, 
    isActive, 
    isPaused, 
    isScrubbing, 
    isStoryMode,
    shouldRenderVideo
}: UseVideoPlaybackOptions) => {
    const videoRef = useRef<HTMLVideoElement>(null);
    const hlsRef = useRef<any>(null);

    // ── HLS initialization — re-runs when URL or mount status changes ──
    useEffect(() => {
        const video = videoRef.current;
        if (!video || !videoUrl || !shouldRenderVideo) return;

        if (videoUrl.includes('.m3u8')) {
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
                
                // Auto-play once data is ready
                hls.on(Hls.Events.MANIFEST_PARSED, () => {
                    if (isActive && !isPaused && !isScrubbing) {
                        video.play().catch(e => console.debug('HLS auto-play blocked', e));
                    }
                });
            } else if (video.canPlayType('application/vnd.apple.mpegurl')) { 
                video.src = videoUrl; 
            }
        } else { 
            video.src = videoUrl; 
        }

        return () => {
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

    return { videoRef };
};
