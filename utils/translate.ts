import { Capacitor } from '@capacitor/core';

/**
 * "Translate" in the post, reply and message menus (owner 2026-12-16): on Android, Google's Translate app took
 * over the translate.google.com link and dropped its text, so the app opened empty.
 * - The text is always copied too, so it can be pasted if anything else drops it.
 * - Android in a browser: the text is SENT to the Translate app (like Share → Translate), which shows it at once;
 *   without the app, Chrome opens the web page with the text (`browser_fallback_url`).
 * - Elsewhere: the web page with the text, into the device's language.
 */
export const translateWebUrl = (text: string, lang = deviceLanguage()) =>
    `https://translate.google.com/?sl=auto&tl=${encodeURIComponent(lang)}&text=${encodeURIComponent(text)}&op=translate`;

export const translateAppIntent = (text: string, lang = deviceLanguage()) =>
    'intent:#Intent;action=android.intent.action.SEND;type=text/plain;'
    + `S.android.intent.extra.TEXT=${encodeURIComponent(text)};`
    + 'package=com.google.android.apps.translate;'
    + `S.browser_fallback_url=${encodeURIComponent(translateWebUrl(text, lang))};end`;

const deviceLanguage = () => (typeof navigator !== 'undefined' && navigator.language ? navigator.language.split('-')[0] : 'en');

export const openTranslation = (text: string) => {
    if (!text) return;
    navigator.clipboard?.writeText(text).catch(() => {});
    const android = /Android/i.test(navigator.userAgent) && !Capacitor.isNativePlatform();
    if (android) window.location.href = translateAppIntent(text);
    else window.open(translateWebUrl(text), '_blank');
};
