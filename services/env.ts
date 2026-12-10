/**
 * Environment configuration with startup validation.
 *
 * Add required vars here as the app grows:
 *   const REQUIRED: Array<keyof ImportMetaEnv> = ['VITE_SOME_KEY'];
 *
 * Any missing required var throws immediately so the failure is loud at boot,
 * not silent at the first API call that needs it.
 */

// Required VITE_ vars — empty until a real key is needed
const REQUIRED: string[] = [];

export function validateEnv(): void {
    const missing = REQUIRED.filter((key) => !import.meta.env[key]);
    if (missing.length > 0) {
        throw new Error(
            `[SkyReels] Missing required environment variables: ${missing.join(', ')}. ` +
            `Add them to .env.local and restart the dev server.`
        );
    }
}

/** Typed, validated access to optional env vars with fallbacks. */
export const env = {
    /** Bluesky PDS endpoint. Hardcoded — override via VITE_BSKY_SERVICE if needed. */
    bskyService: import.meta.env.VITE_BSKY_SERVICE ?? 'https://bsky.social',

    /** True when running the production build. */
    isProd: import.meta.env.PROD as boolean,

    /** Gemini API key — optional, feature is a stub. */
    geminiApiKey: import.meta.env.VITE_GEMINI_API_KEY as string | undefined,

    /** GIPHY API key for the composer's GIFs (free at developers.giphy.com). Without it the GIF picker says so. */
    giphyApiKey: import.meta.env.VITE_GIPHY_API_KEY as string | undefined,
} as const;
