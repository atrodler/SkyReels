/*
 * The emoji drawer's emojis, drawn ahead (owner 2026-12-31: "los emojis en sí mismos se tardan en cargar cuando scrolleo").
 * An emoji is a letter of the device's font, and the browser draws it only when it comes on screen: in a quick scroll they came
 * late and the drawer was empty. Here each row is drawn once, in the device's own font, while nothing else is going on, and kept
 * as a small picture (compressed: about 1,900 emojis are a few MB). Until its picture is ready a row is the letters, as always.
 */

const PER_ROW = 9;
/** Work of one go, so that a scroll or the drawer's opening is never held up. */
const SLICE_MS = 5;
/** Room around the letter, for fonts whose emojis are wider than their size. */
const ROOM = 1.44;

interface Row { url: string; cell: number }
const rows = new Map<string, Row>();
let look = '';

const idle = (go: () => void): (() => void) => {
    if (typeof requestIdleCallback === 'function') { const id = requestIdleCallback(go, { timeout: 200 }); return () => cancelIdleCallback(id); }
    const id = setTimeout(go, 30);
    return () => clearTimeout(id);
};

/** The letters of a row stay for who reads the page by voice; what is seen is their picture. */
const put = (els: HTMLElement[], row: Row) => els.forEach((el, i) => {
    el.style.cssText = `width:${row.cell}px;height:${row.cell}px;background:url(${row.url}) ${-i * row.cell}px 0 / ${els.length * row.cell}px ${row.cell}px no-repeat`;
    el.dataset.drawn = '';
});

/** Draws the rows of `box` that have no picture yet, the ones nearest to what is on screen first. The answer stops it. */
export const drawAhead = (box: HTMLElement): (() => void) => {
    const first = box.querySelector<HTMLElement>('[data-emoji]:not([data-drawn])');
    if (!first) return () => {};
    const { fontFamily, fontSize } = getComputedStyle(first);
    const size = parseFloat(fontSize), dpr = window.devicePixelRatio || 1;
    // A whole number of the screen's points: the picture is shown point by point, as sharp as the letter.
    const px = Math.ceil(size * ROOM * dpr), cell = px / dpr;
    const now = `${fontFamily}|${size}|${dpr}`;
    if (look !== now) { rows.forEach((r) => URL.revokeObjectURL(r.url)); rows.clear(); look = now; }

    const waiting: { els: HTMLElement[]; key: string; grid: HTMLElement; at: number }[] = [];
    for (const grid of box.querySelectorAll<HTMLElement>('[data-emoji-grid]')) {
        const all = Array.from(grid.querySelectorAll<HTMLElement>('[data-emoji]'));
        for (let i = 0; i < all.length; i += PER_ROW) {
            const els = all.slice(i, i + PER_ROW), key = els.map((el) => el.textContent).join(' '), kept = rows.get(key);
            if (kept) put(els, kept); else waiting.push({ els, key, grid, at: i / all.length });
        }
    }
    if (!waiting.length) return () => {};

    // Where the letters stand in their line, from the page itself.
    const probe = document.createElement('span'), foot = document.createElement('i');
    probe.style.cssText = 'position:absolute;visibility:hidden;line-height:1;white-space:nowrap';
    foot.style.cssText = 'display:inline-block;width:0;height:0';
    probe.append('😀', foot);
    first.parentElement!.append(probe);
    const line = probe.getBoundingClientRect(), base = (cell - line.height) / 2 + foot.getBoundingClientRect().bottom - line.top;
    probe.remove();

    let stopped = false, cancel = () => {};
    const draw = ({ els, key }: (typeof waiting)[number]) => {
        const canvas = document.createElement('canvas');
        canvas.width = px * els.length;
        canvas.height = px;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;
        ctx.scale(dpr, dpr);
        ctx.font = `${size}px ${fontFamily}`;
        ctx.fillStyle = '#fff';
        els.forEach((el, i) => { const char = el.textContent ?? ''; ctx.fillText(char, i * cell + (cell - ctx.measureText(char).width) / 2, base); });
        canvas.toBlob((blob) => {
            if (!blob || look !== now) return;
            const row = { url: URL.createObjectURL(blob), cell };
            rows.set(key, row);
            // Ready to be drawn before the letters give way to it.
            const picture = new Image();
            picture.src = row.url;
            void picture.decode().then(() => { if (!stopped) put(els, row); }, () => {});
        });
    };
    const go = () => {
        const until = performance.now() + SLICE_MS;
        const middle = box.scrollTop + box.clientHeight / 2;
        const far = (w: (typeof waiting)[number]) => Math.abs(w.grid.offsetTop + w.at * w.grid.offsetHeight - middle);
        const away = new Map(waiting.map((w) => [w, far(w)]));
        waiting.sort((a, b) => away.get(b)! - away.get(a)!);
        do draw(waiting.pop()!); while (waiting.length && performance.now() < until);
        if (waiting.length && !stopped) cancel = idle(go);
    };
    cancel = idle(go);
    return () => { stopped = true; cancel(); };
};
