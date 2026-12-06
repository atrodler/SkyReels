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
export const useAvatarColor = (url: string | undefined, fallbackKey: string): RGB => useAvatarColorState(url, fallbackKey).color;

/**
 * Same as `useAvatarColor`, plus `ready`: false while the photo is still being read,
 * so a screen can wait instead of showing the fallback color and then changing it.
 */
export const useAvatarColorState = (url: string | undefined, fallbackKey: string): { color: RGB; ready: boolean } => {
    const key = url || fallbackKey;
    const [state, setState] = useState<{ key: string; color: RGB; ready: boolean }>(() => {
        const cached = cache.get(key);
        return { key, color: cached ?? colorFromText(fallbackKey), ready: !!cached || !url };
    });

    useEffect(() => {
        const cached = cache.get(key);
        if (cached) { setState({ key, color: cached, ready: true }); return; }
        setState({ key, color: colorFromText(fallbackKey), ready: !url });
        if (!url) return;
        let cancelled = false;
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const done = (read: RGB | null) => {
            if (cancelled) return;
            if (read) cache.set(key, read);
            setState({ key, color: read ?? colorFromText(fallbackKey), ready: true });
        };
        img.onload = () => {
            let read: RGB | null = null;
            try { read = readColor(img); } catch { /* not readable: keep the fallback */ }
            done(read);
        };
        img.onerror = () => done(null);
        img.src = url;
        return () => { cancelled = true; };
    }, [key, url, fallbackKey]);

    // Until the effect catches up with a new key, answer for the new key.
    if (state.key !== key) {
        const cached = cache.get(key);
        return { color: cached ?? colorFromText(fallbackKey), ready: !!cached || !url };
    }
    return { color: state.color, ready: state.ready };
};

export const rgba = ([r, g, b]: RGB, alpha: number) => `rgba(${r}, ${g}, ${b}, ${alpha})`;

/**
 * The color opposite to this one on the color wheel, a bit deep (e.g. coral →
 * teal): the bottom of the chat's background (design "S6 · G3").
 */
export const oppositeColor = ([r, g, b]: RGB): RGB => {
    const R = r / 255, G = g / 255, B = b / 255;
    const max = Math.max(R, G, B), min = Math.min(R, G, B), d = max - min;
    let hue = 0;
    if (d > 0) {
        hue = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
        hue *= 60;
    }
    hue = (hue + 180 + 360) % 360;
    // HSL(hue, 80%, 40%) → RGB
    const s = 0.8, l = 0.4;
    const k = (n: number) => (n + hue / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
};
