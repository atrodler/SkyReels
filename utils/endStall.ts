/**
 * Some Bluesky videos — GIFs uploaded to Bluesky above all (owner 2026-12-16) — say they last a little longer than
 * their last frame (e.g. 5.1 s with frames up to 4.7 s). The player then waits for frames that never come: it never
 * reaches the end, so `loop` never starts it again and it stays frozen on the last frame.
 *
 * This watches a <video>: stopped for a moment less than a second before its end, with everything up to the end
 * already downloaded, it counts as the end — a looping video starts over, any other gets its `ended` event (so
 * auto-scroll still moves on). A stop for lack of data (slow network) is left alone: there the download hasn't
 * reached the end.
 */
const NEAR_END_S = 1;
const STALL_MS = 600;

export const watchEndStall = (video: HTMLVideoElement) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => { clearTimeout(timer); timer = undefined; };
    const allLoaded = () => {
        const b = video.buffered;
        return b.length > 0 && b.end(b.length - 1) >= video.duration - 0.25;
    };
    const stuckAtEnd = () => {
        const d = video.duration;
        return !video.paused && !video.seeking && Number.isFinite(d) && d - video.currentTime <= NEAR_END_S && allLoaded();
    };
    const finish = () => {
        if (video.loop) {
            video.currentTime = 0;
            video.play().catch(() => { /* needs a tap */ });
        } else {
            video.dispatchEvent(new Event('ended'));
        }
    };
    const watch = (e: Event) => {
        stop();
        if (video.paused || video.seeking) return;
        // The player says it is waiting for data it already has: the end, at once.
        if (e.type === 'waiting' && stuckAtEnd()) { finish(); return; }
        const at = video.currentTime;
        // Otherwise: no progress for a moment (some players don't say they are waiting).
        timer = setTimeout(() => { if (video.currentTime - at <= 0.05 && stuckAtEnd()) finish(); }, STALL_MS);
    };
    const events = ['timeupdate', 'waiting', 'playing', 'stalled'] as const;
    events.forEach((e) => video.addEventListener(e, watch));
    video.addEventListener('pause', stop);
    video.addEventListener('seeking', stop);
    return () => {
        stop();
        events.forEach((e) => video.removeEventListener(e, watch));
        video.removeEventListener('pause', stop);
        video.removeEventListener('seeking', stop);
    };
};
