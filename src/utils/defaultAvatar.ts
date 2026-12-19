/**
 * The one picture for every profile without a photo (owner 2026-12-18, option "B · glass with an outline",
 * docs/history/design/round-12-18/avatars.png): dark glass, a thin light ring and the person icon in outline. Drawn by
 * the app (a data address), so no handle is sent anywhere and it shows offline. Opaque on purpose: the same on
 * any background.
 */
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#1a1a1a"/><circle cx="50" cy="50" r="49.2" fill="none" stroke="#3a3a3a" stroke-width="1.6"/><g transform="translate(24 24) scale(2.1667)" fill="none" stroke="#9a9a9a" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></g></svg>`;

export const DEFAULT_AVATAR = `data:image/svg+xml,${encodeURIComponent(SVG)}`;

/** A person's photo, or the generic one (also for a photo once drawn by ui-avatars.com, kept in old History). */
export const avatarOr = (url?: string | null) => url && !url.includes('ui-avatars.com') ? url : DEFAULT_AVATAR;

/** Whether this is the person's own photo (not the generic one). */
export const isOwnPhoto = (url?: string | null) => !!url && url !== DEFAULT_AVATAR;
