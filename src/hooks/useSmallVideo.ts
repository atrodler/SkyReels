import { useEffect, useRef, type RefObject } from 'react';
import type { HlsConfig } from 'hls.js';
import type Hls from 'hls.js';
import { loadHls } from '../utils/loadHls';

/** A video shown small (the time bar's picture, a tile under the mouse, the small window): its own light player in the
 *  smallest quality that does, starting at `at` seconds. */
export function useSmallVideo(ref: RefObject<HTMLVideoElement | null>, src: string, { at = 0, level, ...config }: Partial<HlsConfig> & { at?: number; level?: number }) {
    const start = useRef({ at, level, config });
    useEffect(() => {
        const video = ref.current;
        if (!video) return;
        const { at, level, config } = start.current;
        let hls: Hls | null = null, gone = false;
        const useOwn = () => {
            video.preload = 'auto';
            if (at) video.addEventListener('loadedmetadata', () => { video.currentTime = at; }, { once: true });
            video.src = src;
        };
        if (!/\.m3u8(\?|$)/.test(src)) useOwn();
        else loadHls().then((H) => {
            if (gone) return;
            if (!H.isSupported()) { useOwn(); return; }
            hls = new H({ startLevel: 0, startPosition: at || -1, capLevelToPlayerSize: true, ...config });
            if (level !== undefined) hls.on(H.Events.MANIFEST_PARSED, () => { if (hls) hls.currentLevel = level; });
            hls.loadSource(src);
            hls.attachMedia(video);
        }).catch(() => { /* its still picture, then */ });
        return () => { gone = true; try { hls?.destroy(); } catch { /* gone */ } video.removeAttribute('src'); video.load(); };
    }, [ref, src]);
}
