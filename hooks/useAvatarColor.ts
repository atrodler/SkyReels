import { useEffect, useState } from 'react';

/** An [r, g, b] color. */
export type RGB = [number, number, number];

const cache = new Map<string, RGB>();

/** A stable, pleasant color from any text (used when the photo can't be read). */
export const colorFromText = (text: string): RGB => {
    let hash = 0;
    for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) | 0;
    const hue = Math.abs(hash) % 360;
    // HSL(hue, 70%, 60%) → RGB
    const s = 0.7, l = 0.6;
    const k = (n: number) => (n + hue / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
};

/** The most colorful average of a small copy of the image, brightened a little. */
const readColor = (img: HTMLImageElement): RGB | null => {
    const size = 12;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, size, size);
    const data = ctx.getImageData(0, 0, size, size).data; // throws if the image is not CORS-readable
    let r = 0, g = 0, b = 0, weight = 0;
    for (let i = 0; i < data.length; i += 4) {
        const pr = data[i], pg = data[i + 1], pb = data[i + 2], alpha = data[i + 3] / 255;
        const max = Math.max(pr, pg, pb), min = Math.min(pr, pg, pb);
        // Colorful, not too dark or too light pixels count more.
        const w = alpha * (0.05 + (max - min) / 255) * (max > 40 && min < 235 ? 1 : 0.1);
        r += pr * w; g += pg * w; b += pb * w; weight += w;
    }
    if (weight <= 0) return null;
    let color: RGB = [r / weight, g / weight, b / weight];
    const max = Math.max(...color);
    if (max < 150) color = color.map(c => c * (150 / Math.max(1, max))) as RGB;
    return color.map(c => Math.round(Math.min(255, c))) as RGB;
};

/**
 * The main color of someone's avatar, for tinting their chat (design "final",
 * docs/design/messages). Falls back to a color made from `fallbackKey` (their DID)
 * when the photo can't be read.
 */
export const useAvatarColor = (url: string | undefined, fallbackKey: string): RGB => {
    const key = url || fallbackKey;
    const [color, setColor] = useState<RGB>(() => cache.get(key) ?? colorFromText(fallbackKey));

    useEffect(() => {
        const cached = cache.get(key);
        if (cached) { setColor(cached); return; }
        setColor(colorFromText(fallbackKey));
        if (!url) return;
        let cancelled = false;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            if (cancelled) return;
            try {
                const read = readColor(img);
                if (read) { cache.set(key, read); setColor(read); }
            } catch { /* not readable: keep the fallback */ }
        };
        img.src = url;
        return () => { cancelled = true; };
    }, [key, url, fallbackKey]);

    return color;
};

export const rgba = ([r, g, b]: RGB, alpha: number) => `rgba(${r}, ${g}, ${b}, ${alpha})`;
