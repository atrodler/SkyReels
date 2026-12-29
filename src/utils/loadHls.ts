import type HlsType from 'hls.js';

/**
 * hls.js is only downloaded the first time an HLS video needs it, not at app start. Its light version (2026-12-29, a third
 * less to download and read): the same player without separate audio tracks, subtitles and copy protection, which Bluesky's
 * videos don't have (checked in 72 real ones: the sound is always inside the video) or the app doesn't show.
 */
let pending: Promise<typeof HlsType> | null = null;
export const loadHls = () => (pending ??= import('hls.js/light').then((m) => m.default as unknown as typeof HlsType));
