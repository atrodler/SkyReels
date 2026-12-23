/** The optional setting, read from `.env.local`. The app runs without it. */
export const env = {
    /** Replaces the app's own KLIPY key for GIFs (services/gifs.ts). */
    klipyApiKey: import.meta.env.VITE_KLIPY_API_KEY as string | undefined,
} as const;
