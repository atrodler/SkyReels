/** The optional setting, read from `.env.local`. The app runs without it. */
export const env = {
    /** Replaces the app's own KLIPY key for GIFs (services/gifs.ts). */
    klipyApiKey: import.meta.env.VITE_KLIPY_API_KEY as string | undefined,
} as const;

/** Where this app is published (`app.example.com`), only for the Android app: Bluesky reads there who is asking to sign in
 *  (`services/oauth.ts`). Given when the APK is built (`.github/workflows/android-apk.yml`), never written in the code. */
export const APP_HOST = ((import.meta.env.VITE_APP_HOST as string | undefined) ?? '').trim().toLowerCase();
