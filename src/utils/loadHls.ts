import type HlsType from 'hls.js';

/** hls.js (~1.3 MB) is only downloaded the first time an HLS video needs it, not at app start. */
let pending: Promise<typeof HlsType> | null = null;
export const loadHls = () => (pending ??= import('hls.js').then((m) => m.default));
