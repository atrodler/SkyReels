/**
 * Makes a picture fit Bluesky's limit before it is uploaded (the `maxSize` of the blob in the lexicon:
 * `app.bsky.embed.images` 2 MB, a link card's thumbnail 1 MB). A picture already small enough is not compressed
 * again: only its hidden data (place, camera…) is taken out (`photoMetadata.ts`); a bigger one (most phone photos) is redrawn as a JPEG of at most 2000 px on its longest side — what Bluesky's
 * own app does — lowering the quality, then the size, until it fits. Without it Bluesky rejects the post.
 */

import { withoutMetadata } from './photoMetadata';

const MAX_SIDE = 2000;

export const fitImage = async (blob: Blob, maxBytes: number): Promise<Blob> => {
    const clean = await withoutMetadata(blob);
    if (clean && clean.size <= maxBytes) return clean;
    const bitmap = await createImageBitmap(blob); // turned upright from the photo's orientation tag
    try {
        let scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
        for (let attempt = 0; attempt < 8; attempt++) {
            const width = Math.max(1, Math.round(bitmap.width * scale));
            const height = Math.max(1, Math.round(bitmap.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('No canvas');
            ctx.fillStyle = '#fff'; // JPEG has no transparency: see-through parts become white, as in Bluesky's app
            ctx.fillRect(0, 0, width, height);
            ctx.drawImage(bitmap, 0, 0, width, height);
            for (const quality of [0.9, 0.8, 0.7]) {
                const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
                if (out && out.size <= maxBytes) return out;
            }
            scale *= 0.8;
        }
        throw new Error('The picture is too big');
    } finally {
        bitmap.close();
    }
};

/** Bluesky's limits, from the lexicon (`maxSize`). */
export const POST_IMAGE_MAX_BYTES = 2_000_000;
export const LINK_THUMB_MAX_BYTES = 1_000_000;
