import { useState, useRef, type RefObject } from 'react';

/**
 * A video's time bar: where the video is (`videoProgress`) and dragging along the bar to move it, with the time
 * shown above the finger (`scrubTooltipX`). The video pauses while dragging and goes on afterwards if it was playing.
 * `isScrubbing` lives in the post (the video player and the overlays read it too).
 */
export function useVideoScrub({ videoRef, containerRef, isStoryMode, isScrubbing, setIsScrubbing, onScrubStateChange }: {
    videoRef: RefObject<HTMLVideoElement | null>;
    containerRef: RefObject<HTMLDivElement | null>;
    isStoryMode: boolean;
    isScrubbing: boolean;
    setIsScrubbing: (v: boolean) => void;
    onScrubStateChange?: (v: boolean) => void;
}) {
    const [videoProgress, setVideoProgress] = useState(0);
    const [scrubTooltipX, setScrubTooltipX] = useState(0);
    const progressContainerRef = useRef<HTMLDivElement>(null);
    const wasPlayingBeforeScrubRef = useRef(false);

    const handleTimeUpdate = () => {
        if (videoRef.current && !isStoryMode && !isScrubbing) {
            const progress = (videoRef.current.currentTime / videoRef.current.duration) * 100;
            setVideoProgress(progress);
        }
    };

    const handleScrubbing = (e: React.PointerEvent | PointerEvent) => {
        if (!videoRef.current || isStoryMode || !progressContainerRef.current) return;
        const duration = videoRef.current.duration;
        if (!isFinite(duration) || isNaN(duration) || duration <= 0) return;

        const rect = progressContainerRef.current.getBoundingClientRect();
        const ev = e as { clientX?: number; touches?: TouchList };
        const clientX = ev.clientX !== undefined ? ev.clientX : (ev.touches && ev.touches[0]?.clientX);
        if (clientX === undefined) return;

        const x = clientX - rect.left;
        const pos = Math.max(0, Math.min(1, x / rect.width));
        const seekTime = pos * duration;

        if (isFinite(seekTime)) {
            videoRef.current.currentTime = seekTime;
            setVideoProgress(pos * 100);
        }

        if (containerRef.current) {
            const containerRect = containerRef.current.getBoundingClientRect();
            const progressBarLeftOffset = rect.left - containerRect.left;
            const rawTooltipX = progressBarLeftOffset + (pos * rect.width);
            const containerW = containerRect.width;
            const halfTooltipW = 75;
            const margin = 16;
            const minX = halfTooltipW + margin;
            const maxX = containerW - halfTooltipW - margin;
            const clampedTooltipX = Math.max(minX, Math.min(rawTooltipX, maxX));
            setScrubTooltipX(clampedTooltipX);
        }
    };

    const handleScrubStart = (e: React.PointerEvent) => {
        e.stopPropagation();
        if (!videoRef.current || isStoryMode) return;
        setIsScrubbing(true);
        onScrubStateChange?.(true);
        wasPlayingBeforeScrubRef.current = !videoRef.current.paused;
        videoRef.current.pause();
        handleScrubbing(e);
        const onGlobalMove = (event: PointerEvent) => handleScrubbing(event);
        const onGlobalUp = () => {
            setIsScrubbing(false);
            onScrubStateChange?.(false);
            if (wasPlayingBeforeScrubRef.current && videoRef.current) {
                videoRef.current.play().catch(err => console.debug("Scrub resume fail", err));
            }
            window.removeEventListener('pointermove', onGlobalMove);
            window.removeEventListener('pointerup', onGlobalUp);
        };
        window.addEventListener('pointermove', onGlobalMove);
        window.addEventListener('pointerup', onGlobalUp);
    };

    return { videoProgress, setVideoProgress, scrubTooltipX, progressContainerRef, handleTimeUpdate, handleScrubStart };
}
