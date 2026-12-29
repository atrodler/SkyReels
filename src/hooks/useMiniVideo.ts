import { useCallback, useEffect, useRef, useState } from 'react';
import type { MiniVideo } from '../components/desktop/MiniPlayer';
import { getPostOnScreen } from '../utils/desktop';

/** What the new page brings (a post opened there) is on screen by then: with one, there is no small window. */
const SETTLE_MS = 350;

/** Big screens: the video being watched when another page is chosen (`MiniPlayer`). One paused by hand stays behind. */
export function useMiniVideo(enabled: boolean, page: number, isUserPaused: boolean) {
    const [video, setVideo] = useState<MiniVideo | null>(null);
    const last = useRef(page);
    useEffect(() => {
        const from = last.current;
        last.current = page;
        if (!enabled || from === page) return;
        const at = getPostOnScreen(), el = at?.video();
        if (!at || !el || isUserPaused || !(el.currentTime > 0.1)) return;
        const next: MiniVideo = { post: at.post, at: el.currentTime, shape: el.videoWidth ? el.videoWidth / el.videoHeight : at.post.aspectRatio || 9 / 16, from };
        const timer = setTimeout(() => { if (!getPostOnScreen()) setVideo(next); }, SETTLE_MS);
        return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page, enabled]);
    const close = useCallback(() => setVideo(null), []);
    return { video: enabled ? video : null, close };
}
