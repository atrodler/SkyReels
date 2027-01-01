import { loadHls } from '../utils/loadHls';
import { originalVideo, type AiFile } from './aiMarks';

/*
 * Stills of a post's video, for the detector (aiGuess.ts): a player of its own, never on screen and without sound, goes to
 * each moment. Of the file as it was uploaded: Bluesky's copy is compressed again and can lose the traces the detector looks
 * for (docs/specs/feed.md). The copy stands in when the original is too big or this browser can't play it.
 */
const LOAD_MS = 30_000, SEEK_MS = 20_000;

const playlistOf = (file: AiFile) => `https://video.bsky.app/watch/${encodeURIComponent(file.did)}/${file.cid}/playlist.m3u8`;

/** Waits for one of the player's events; `start` is what brings it. */
const until = (video: HTMLVideoElement, event: string, ms: number, signal: AbortSignal, start?: () => void) => new Promise<void>((resolve, reject) => {
    const stop = (end: () => void) => { clearTimeout(late); video.removeEventListener(event, ok); video.removeEventListener('error', bad); signal.removeEventListener('abort', out); end(); };
    const ok = () => stop(resolve), bad = () => stop(() => reject(new Error(video.error?.message || 'No video'))), out = () => stop(() => reject(signal.reason));
    const late = setTimeout(() => stop(() => reject(new Error(`No ${event}`))), ms);
    video.addEventListener(event, ok);
    video.addEventListener('error', bad);
    signal.addEventListener('abort', out);
    start?.();
});

/** Gets the player ready with one of the two; what it returns lets go of it. */
type Source = (video: HTMLVideoElement, file: AiFile, signal: AbortSignal) => Promise<() => void>;
const original: Source = async (video, file, signal) => {
    const whole = await originalVideo(file);
    if (!whole) throw new Error('Too big');
    const url = URL.createObjectURL(whole), close = () => URL.revokeObjectURL(url);
    try { await until(video, 'loadeddata', LOAD_MS, signal, () => { video.src = url; }); } catch (e) { close(); throw e; }
    // A phone's video this browser can only hear.
    if (!video.videoWidth) { close(); throw new Error('No picture'); }
    return close;
};
const copy: Source = async (video, file, signal) => {
    const Hls = await loadHls();
    signal.throwIfAborted();
    if (!Hls.isSupported()) throw new Error('No HLS');
    const hls = new Hls({ startLevel: 0, maxBufferLength: 1, maxMaxBufferLength: 1, backBufferLength: 0 });
    try {
        await until(video, 'loadeddata', LOAD_MS, signal, () => {
            hls.on(Hls.Events.MANIFEST_PARSED, () => { hls.currentLevel = hls.levels.length - 1; }); // its best size
            hls.on(Hls.Events.ERROR, (_, { fatal }) => { if (fatal) video.dispatchEvent(new Event('error')); });
            hls.loadSource(playlistOf(file));
            hls.attachMedia(video);
        });
    } catch (e) { hls.destroy(); throw e; }
    return () => hls.destroy();
};

/** Calls `see` with the video standing at each of `count` moments, spread evenly, one after the other. */
export const eachMoment = async (file: AiFile, count: number, signal: AbortSignal, see: (video: HTMLVideoElement, moment: number) => Promise<void>): Promise<void> => {
    const player = () => {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.preload = 'auto';
        return video;
    };
    let video = player(), close = () => {};
    try {
        try { close = await original(video, file, signal); } catch {
            signal.throwIfAborted();
            video.removeAttribute('src');
            video = player();
            close = await copy(video, file, signal);
        }
        if (!Number.isFinite(video.duration) || !video.videoWidth) throw new Error('Nothing to look at');
        for (let i = 0; i < count; i++) {
            await until(video, 'seeked', SEEK_MS, signal, () => { video.currentTime = (video.duration * (i + 0.5)) / count; });
            await see(video, i + 1);
            signal.throwIfAborted();
        }
    } finally {
        close();
        video.removeAttribute('src');
        video.load();
    }
};
