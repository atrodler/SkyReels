/** What went wrong, in the browser's console. Nothing is sent anywhere. */
export const logger = {
    error(message: string, context?: unknown): void {
        console.error(`[SkyReels] ${message}`, context ?? '');
    },

    warn(message: string, context?: unknown): void {
        console.warn(`[SkyReels] ${message}`, context ?? '');
    },

    /** Only while developing. */
    info(message: string, context?: unknown): void {
        if (!import.meta.env.PROD) console.info(`[SkyReels] ${message}`, context ?? '');
    },
};
