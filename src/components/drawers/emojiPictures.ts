/*
 * The emoji drawer's emojis as pictures (owner 2026-12-31: "los emojis en sí mismos se tardan en cargar cuando scrolleo", on
 * computers). An emoji is a letter of the device's font: on a computer each one is a drawing in curves, worked out again when it
 * comes on screen, 35 times the work of a picture. Here they are drawn once, in the device's own font, by a worker, and
 * kept on the device; on big screens before the drawer is first opened. Until its picture is ready, a category is letters.
 */
import { useSyncExternalStore } from 'react';
import { get, set } from 'idb-keyval';
import { EMOJI_CATEGORIES } from './emojiData';
import type { EmojiJob } from './emojiWorker';

export const EMOJI_FONT = "'SkyReels Flags', 'Apple Color Emoji', 'Noto Color Emoji', 'Segoe UI Emoji', sans-serif";
/** The drawer's letters: text-[25px]. */
const SIZE = 25;
const PER_ROW = 9;
/** Room around the letter, for fonts whose emojis are wider than their size. */
const ROOM = 1.44;
const KEPT = 'skyreels_emoji_pictures';

interface Kept { look: string; rows: { chars: string[]; blob: Blob }[] }
/** `img` keeps the picture decoded for as long as the app is open. */
interface Picture { url: string; at: number; of: number; img: HTMLImageElement }

const pictures = new Map<string, Picture>();
const listeners = new Set<() => void>();
const subscribe = (tell: () => void) => { listeners.add(tell); return () => { listeners.delete(tell); }; };
/** What the pictures depend on: the screen's points and the browser (whose update may bring new emojis). */
const lookNow = () => `1|${window.devicePixelRatio || 1}|${navigator.userAgent}`;
let look = '', cell = 0, nearest = 0;

const addRow = async (chars: string[], blob: Blob) => {
    const img = new Image(), from = look;
    img.src = URL.createObjectURL(blob);
    await img.decode();
    if (look === from) chars.forEach((char, at) => pictures.set(char, { url: img.src, at, of: chars.length, img }));
};

/** Where a letter stands in its line, from the page itself. */
const baseOf = () => {
    const probe = document.createElement('span'), foot = document.createElement('i');
    probe.style.cssText = `position:absolute;visibility:hidden;line-height:1;white-space:nowrap;font:400 ${SIZE}px/1 ${EMOJI_FONT}`;
    foot.style.cssText = 'display:inline-block;width:0;height:0';
    probe.append('😀', foot);
    document.body.append(probe);
    const line = probe.getBoundingClientRect(), base = (cell - line.height) / 2 + foot.getBoundingClientRect().bottom - line.top;
    probe.remove();
    return base;
};

const drawAll = (px: number) => new Promise<Kept['rows']>((done, fail) => {
    const worker = new Worker(new URL('./emojiWorker.ts', import.meta.url), { type: 'module' });
    const dpr = window.devicePixelRatio || 1, base = baseOf(), rows: Kept['rows'] = [];
    const waiting = EMOJI_CATEGORIES.map(({ emojis }) => {
        const chars = emojis.map((em) => em.char);
        return Array.from({ length: Math.ceil(chars.length / PER_ROW) }, (_, i) => chars.slice(i * PER_ROW, (i + 1) * PER_ROW));
    });
    // One at a time; the category on screen first, then the ones next to it.
    const next = () => {
        const at = waiting.map((_, i) => i).filter((i) => waiting[i].length).sort((a, b) => Math.abs(a - nearest) - Math.abs(b - nearest))[0];
        if (at === undefined) { worker.terminate(); done(rows); return; }
        const job: EmojiJob = { chars: waiting[at].shift()!, font: EMOJI_FONT, size: SIZE, dpr, px, base };
        worker.onmessage = async ({ data: { chars, blob } }: MessageEvent<{ chars: string[]; blob: Blob | null }>) => {
            if (blob) { rows.push({ chars, blob }); await addRow(chars, blob).catch(() => {}); }
            // A whole category at once: changing it row by row would have its letters drawn again each time.
            if (!waiting[at].length) listeners.forEach((tell) => tell());
            next();
        };
        worker.postMessage(job);
    };
    worker.onerror = () => { worker.terminate(); fail(new Error('No emoji pictures')); };
    next();
});

/** Has the pictures ready: the ones kept on the device or, the first time, drawn now. */
export const prepareEmojis = async () => {
    const now = lookNow();
    if (look === now || typeof OffscreenCanvas === 'undefined') return;
    look = now;
    pictures.forEach((p) => URL.revokeObjectURL(p.url));
    pictures.clear();
    // A whole number of the screen's points: the picture is shown point by point, as sharp as the letter.
    const dpr = window.devicePixelRatio || 1, px = Math.ceil(SIZE * ROOM * dpr);
    cell = px / dpr;
    listeners.forEach((tell) => tell());
    try {
        const kept = await get<Kept>(KEPT).catch(() => undefined);
        if (kept?.look === now) {
            await Promise.all(kept.rows.map((row) => addRow(row.chars, row.blob)));
            listeners.forEach((tell) => tell());
            return;
        }
        const rows = await drawAll(px);
        if (look === now) await set(KEPT, { look: now, rows } satisfies Kept);
    } catch { /* they stay as letters, or are drawn again next time */ }
};

/** The category on screen: its pictures come first. */
export const emojisNear = (category: string) => { nearest = Math.max(0, EMOJI_CATEGORIES.findIndex((c) => c.name === category)); };

/** Whether all of these have their picture. */
export const useEmojiPictures = (chars: string[]) => useSyncExternalStore(subscribe, () => chars.every((char) => pictures.has(char)));

export const pictureStyle = (char: string): React.CSSProperties => {
    const { url, at, of } = pictures.get(char)!;
    return { width: cell, height: cell, background: `url(${url}) ${-at * cell}px 0 / ${of * cell}px ${cell}px no-repeat` };
};
