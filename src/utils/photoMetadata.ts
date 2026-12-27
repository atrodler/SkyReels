/**
 * Takes out what a photo file says besides the picture: the place where it was taken, the camera, dates, editing
 * programs, a hidden second picture or video after it. Bluesky keeps the file as it is sent and anyone can download
 * it, and its docs leave this to the app. The picture itself is not compressed again: only those parts are cut from
 * the file, keeping its colour profile and which way up it goes.
 */

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

/** Which way up the picture goes (1 = as stored), from an EXIF block starting at its TIFF header. */
const orientationOf = (tiff: Uint8Array): number => {
    if (tiff.length < 8) return 1;
    const v = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
    const little = ascii(tiff, 0, 2) === 'II';
    const dir = v.getUint32(4, little);
    if (dir + 2 > tiff.length) return 1;
    const entries = v.getUint16(dir, little);
    for (let i = 0; i < entries; i++) {
        const at = dir + 2 + i * 12;
        if (at + 12 > tiff.length) break;
        if (v.getUint16(at, little) === 0x0112) return v.getUint16(at + 8, little) || 1;
    }
    return 1;
};

/** A JPEG's EXIF part that says only which way up the picture goes. */
const orientationSegment = (orientation: number) => new Uint8Array([
    0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0, 0, // APP1, 34 bytes, "Exif"
    0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8, // TIFF header; its only list is right after it
    0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, orientation, 0, 0, // one entry: orientation
    0, 0, 0, 0,
]);

/** Null = not understood. */
const cleanJpeg = (b: Uint8Array): Uint8Array[] | null => {
    const kept: Uint8Array[] = [];
    let orientation = 1;
    let at = 2;
    while (at + 2 <= b.length) {
        if (b[at] !== 0xff) return null;
        const marker = b[at + 1];
        if (marker === 0xff) { at++; continue; } // filler
        if (marker === 0xd9) { // end of the picture; whatever follows is something else
            return [b.subarray(0, 2), ...(orientation > 1 && orientation <= 8 ? [orientationSegment(orientation)] : []), ...kept, b.subarray(at, at + 2)];
        }
        if (at + 4 > b.length) return null;
        const size = (b[at + 2] << 8) | b[at + 3];
        let end = at + 2 + size;
        if (size < 2 || end > b.length) return null;
        if (marker === 0xe1 && ascii(b, at + 4, 4) === 'Exif') {
            const found = orientationOf(b.subarray(at + 10, end));
            if (orientation === 1) orientation = found;
        }
        // 0xda: the picture's data follows, up to the next real marker.
        if (marker === 0xda) while (end < b.length && !(b[end] === 0xff && b[end + 1] !== 0 && !(b[end + 1] >= 0xd0 && b[end + 1] <= 0xd7))) end++;
        const isApp = marker >= 0xe0 && marker <= 0xef;
        const needed = marker === 0xe0 || marker === 0xee || (marker === 0xe2 && ascii(b, at + 4, 11) === 'ICC_PROFILE');
        if (marker !== 0xfe && (!isApp || needed)) kept.push(b.subarray(at, end));
        at = end;
    }
    return null;
};

const PNG_EXTRAS = new Set(['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']);
const cleanPng = (b: Uint8Array): Uint8Array[] | null => {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const kept = [b.subarray(0, 8)];
    for (let at = 8; at + 12 <= b.length;) {
        const type = ascii(b, at + 4, 4);
        const end = at + 12 + v.getUint32(at);
        if (end > b.length) return null;
        if (type === 'eXIf' && orientationOf(b.subarray(at + 8, end - 4)) !== 1) return null;
        if (!PNG_EXTRAS.has(type)) kept.push(b.subarray(at, end));
        if (type === 'IEND') return kept;
        at = end;
    }
    return null;
};

const cleanWebp = (b: Uint8Array): Uint8Array[] | null => {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const kept: Uint8Array[] = [];
    const fileEnd = Math.min(b.length, 8 + v.getUint32(4, true));
    for (let at = 12; at + 8 <= fileEnd;) {
        const type = ascii(b, at, 4);
        const size = v.getUint32(at + 4, true);
        const end = at + 8 + size + (size % 2);
        if (at + 8 + size > b.length) return null;
        if (type === 'EXIF') {
            const from = ascii(b, at + 8, 4) === 'Exif' ? at + 14 : at + 8;
            if (orientationOf(b.subarray(from, at + 8 + size)) !== 1) return null;
        } else if (type !== 'XMP ') {
            const chunk = b.slice(at, end);
            if (type === 'VP8X') chunk[8] &= ~0x0c; // "has EXIF", "has XMP"
            kept.push(chunk);
        }
        at = end;
    }
    if (!kept.length) return null;
    const head = b.slice(0, 12);
    new DataView(head.buffer).setUint32(4, 4 + kept.reduce((n, c) => n + c.length, 0), true);
    return [head, ...kept];
};

/** The same picture without its hidden data, or null when the file's format isn't understood (it must be redrawn). */
export const withoutMetadata = async (blob: Blob): Promise<Blob | null> => {
    const b = new Uint8Array(await blob.arrayBuffer());
    if (/^GIF8/.test(ascii(b, 0, 4))) return blob; // no camera data; redrawing would stop the animation
    const parts = b[0] === 0xff && b[1] === 0xd8 ? cleanJpeg(b)
        : ascii(b, 1, 3) === 'PNG' ? cleanPng(b)
        : ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP' ? cleanWebp(b)
        : null;
    return parts && new Blob(parts as BlobPart[], { type: blob.type });
};
