/** Which of Bluesky's two copies of a photo a full-screen post should load.
 *
 *  Bluesky's CDN serves every photo twice: `feed_thumbnail` (fits inside 1000×1000) and
 *  `feed_fullsize` (the original, up to 4000 px; checked live 2026-12-14). A decoded photo
 *  costs width × height × 4 bytes of memory, so a 2400×2400 original takes 23 MB and its
 *  thumbnail 4 MB. The thumbnail is used only when it has at least as many pixels as the
 *  screen shows (so it looks the same); otherwise the original. On phones (2–3 device
 *  pixels per CSS pixel) that is almost always the original; on a desktop the 448 px
 *  column usually gets the thumbnail. */

import { isDesktop } from './desktop';

const THUMB_MAX = 1000;

/** The post's box in CSS pixels: the whole screen; on a big screen what the menu and the post's buttons leave, for a
 *  photo shown whole; else the 448 px column from 768 px wide (`md:max-w-md`). */
const postBox = (fit: 'cover' | 'contain') => {
   const w = window.innerWidth, h = window.innerHeight;
   if (fit === 'contain' && isDesktop()) return { w: w - 340, h: h - 72 };
   return { w: w >= 768 ? Math.min(448, w) : w, h };
};

/** `full` or `thumb` for a photo of shape `ratio` (width / height) shown filling (`cover`) or inside (`contain`) the post. */
export const feedImageSrc = (full: string, thumb: string | undefined, ratio: number | undefined, fit: 'cover' | 'contain'): string => {
   if (!thumb || thumb === full || !ratio || !(ratio > 0) || typeof window === 'undefined') return full;
   const { w, h } = postBox(fit);
   const shownWidth = fit === 'cover' ? Math.max(w, h * ratio) : Math.min(w, h * ratio);
   const needed = shownWidth * (window.devicePixelRatio || 1);
   const thumbWidth = ratio >= 1 ? THUMB_MAX : THUMB_MAX * ratio;
   return thumbWidth >= needed ? thumb : full;
};
