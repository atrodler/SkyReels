import { useLayoutEffect, useRef, type RefObject } from 'react';

/*
 * How a grid's thumbnails load (owner 2026-12-31, docs/design/explore-feeds/thumbnails-loading.html, "B" then "E"): grey boxes with a
 * slow wave across them; once every one on screen has its picture they come in one after another, first to last, from blurred to
 * sharp. The look is in src/index.css ([data-tile-state], .tile-box). All of it is written straight on the tiles: a grid isn't
 * drawn again for each picture that arrives.
 *
 * Rows and cards (feeds, people, lists, starter packs, results, notifications…; owner 2026-12-31) load the same way: `revealRow`,
 * with `RowBoxes` (shared/TileBoxes.tsx) while there is nothing to show. Their words don't wait for a slow picture as long.
 */

/** One breath of the wave, and how much later it reaches each pixel further right or down. Same length as `tile-wave` (index.css). */
const WAVE_MS = 2400, WAVE_MS_PER_PX = 1.3;
/** A picture that doesn't arrive holds the others back this long at most; it comes in by itself later. */
const MAX_WAIT_MS = 3000, ROW_WAIT_MS = 700;
/** Between one tile and the next; many of them (a big screen) go faster, all within `ALL_MS`. */
const STEP_MS = 90, ALL_MS = 1500, ROW_STEP_MS = 60;
/** As long as `tile-photo` and `tile-rest` (index.css). */
const REVEAL_MS = 800;
/** A picture that takes longer than this to be decoded comes in anyway. */
const DECODE_MS = 250;

interface Tile { el: HTMLElement; grid: Element; id: string; visible: boolean; readyAt: number | null; timer?: ReturnType<typeof setTimeout> }
interface Grid { tiles: Set<Tile>; rows: boolean; busyUntil: number; timer?: ReturnType<typeof setTimeout> }

const grids = new WeakMap<Element, Grid>();
const byElement = new WeakMap<Element, Tile>();
/** Posts already shown: coming back to a grid they are just there. */
const shown = new Set<string>();

const gridOf = (el: Element) => {
    let g = grids.get(el);
    if (!g) grids.set(el, g = { tiles: new Set(), rows: false, busyUntil: 0 });
    return g;
};

/** The wave is the same for every box, whenever it was added: a box and the tile that takes its place go on in step. */
const wave = (el: HTMLElement, at: DOMRect, grid: DOMRect) => {
    const later = ((at.left - grid.left + at.top - grid.top) * WAVE_MS_PER_PX) % WAVE_MS;
    el.style.setProperty('--tile-wave', `${Math.round(later - (performance.now() % WAVE_MS) - WAVE_MS)}ms`);
};

const watcher = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((entries) => {
    const touched = new Set<Element>();
    for (const e of entries) {
        const t = byElement.get(e.target);
        if (!t || t.visible === e.isIntersecting) continue;
        setVisible(t, e.isIntersecting);
        touched.add(t.grid);
    }
    touched.forEach(look);
});

const setVisible = (t: Tile, visible: boolean) => {
    t.visible = visible;
    t.el.toggleAttribute('data-tile-on-screen', visible);
};

const drop = (t: Tile) => {
    clearTimeout(t.timer);
    watcher?.unobserve(t.el);
    gridOf(t.grid).tiles.delete(t);
    byElement.delete(t.el);
};

const show = (t: Tile, animated: boolean) => {
    drop(t);
    shown.add(t.id);
    t.el.removeAttribute('data-tile-on-screen');
    if (!animated) { t.el.removeAttribute('data-tile-state'); return; }
    t.el.dataset.tileState = 'in';
    t.timer = setTimeout(() => t.el.removeAttribute('data-tile-state'), REVEAL_MS);
};

const look = (gridEl: Element) => {
    const grid = gridOf(gridEl);
    clearTimeout(grid.timer);
    const now = performance.now();
    const all = [...grid.tiles].filter((t) => t.timer === undefined);
    const onScreen = all.filter((t) => t.visible);
    // Out of sight and with their picture already: they are just there when the scroll arrives. Not before the first ones have
    // come in, so that nothing below is there while the top is still empty.
    if (now >= grid.busyUntil && (grid.busyUntil || !onScreen.length)) for (const t of all) if (!t.visible && t.readyAt !== null) show(t, false);
    if (!onScreen.length) {
        if (now < grid.busyUntil) grid.timer = setTimeout(() => look(gridEl), grid.busyUntil - now);
        return;
    }
    const ready = onScreen.filter((t) => t.readyAt !== null);
    if (!ready.length) return;
    const waited = now - Math.min(...ready.map((t) => t.readyAt!));
    const longest = grid.rows ? ROW_WAIT_MS : MAX_WAIT_MS;
    if (ready.length < onScreen.length && waited < longest) {
        grid.timer = setTimeout(() => look(gridEl), longest - waited);
        return;
    }
    // As they are seen, row by row: in Explore's mosaic a big tile may go below others that come after it.
    const order = ready.map((t) => ({ t, at: t.el.getBoundingClientRect() })).sort((a, b) => Math.round(a.at.top - b.at.top) || a.at.left - b.at.left).map((o) => o.t);
    const step = Math.min(grid.rows ? ROW_STEP_MS : STEP_MS, ALL_MS / ready.length);
    const from = Math.max(now, grid.busyUntil);
    order.forEach((t, i) => { t.timer = setTimeout(() => show(t, true), from - now + i * step); });
    grid.busyUntil = from + ready.length * step;
    grid.timer = setTimeout(() => look(gridEl), grid.busyUntil - now);
};

/** Tiles and boxes added in one go are measured together, before they are drawn. */
let added: HTMLElement[] = [];
const measure = () => {
    const now = added.filter((el) => el.isConnected);
    added = [];
    const at = now.map((el) => [el, el.getBoundingClientRect(), el.parentElement!.getBoundingClientRect()] as const);
    const touched = new Set<Element>();
    for (const [el, box, grid] of at) {
        wave(el, box, grid);
        const t = byElement.get(el);
        if (!t) continue;
        setVisible(t, box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth);
        watcher?.observe(el);
        touched.add(t.grid);
    }
    touched.forEach(look);
};
const add = (el: HTMLElement) => {
    if (!added.length) queueMicrotask(measure);
    added.push(el);
};

/** A tile seen before whose picture has to come again: it is just there, but not under the pointer's shade until it has it. */
const late = (el: HTMLElement) => {
    const photo = el.querySelector<HTMLImageElement>('img[data-tile-photo]');
    if (!photo || photo.complete) return undefined;
    const done = () => el.removeAttribute('data-tile-late');
    el.dataset.tileLate = '';
    photo.addEventListener('load', done);
    photo.addEventListener('error', done);
    return () => { done(); photo.removeEventListener('load', done); photo.removeEventListener('error', done); };
};

/** Makes a tile (or a row) wait for its picture and come in with the others; the answer takes it back. */
const reveal = (el: HTMLElement, id: string, row = false) => {
    if (!el.parentElement) return undefined;
    if (shown.has(id)) return row ? undefined : late(el);
    const t: Tile = { el, grid: el.parentElement!, id, visible: false, readyAt: null };
    const photo = el.querySelector<HTMLImageElement>(row ? 'img' : 'img[data-tile-photo]');
    const ready = () => { if (t.readyAt === null && byElement.get(el) === t) { t.readyAt = performance.now(); look(t.grid); } };
    // One that failed may try another address (Explore): what counts is what is left once the tile has been drawn again.
    const failed = () => setTimeout(() => { if (!photo?.isConnected || (photo.complete && !photo.naturalWidth)) ready(); }, 50);
    // Ready to be drawn, not only downloaded: or its first frames would come in without it.
    const loaded = () => { void Promise.race([photo!.decode(), new Promise((go) => setTimeout(go, DECODE_MS))]).then(ready, ready); };
    if (!photo) t.readyAt = performance.now();
    else if (photo.complete && photo.naturalWidth) loaded();
    photo?.addEventListener('load', loaded);
    photo?.addEventListener('error', failed);
    byElement.set(el, t);
    gridOf(t.grid).tiles.add(t);
    if (row) { gridOf(t.grid).rows = true; el.dataset.revealRow = ''; }
    el.dataset.tileState = 'wait';
    add(el);
    return () => {
        photo?.removeEventListener('load', loaded);
        photo?.removeEventListener('error', failed);
        const waiting = byElement.get(el) === t;
        clearTimeout(t.timer);
        if (waiting) { drop(t); look(t.grid); }
        el.removeAttribute('data-tile-state');
    };
};

/** A grid's tile, on its outermost element. Its picture, if it has one, is the `<img data-tile-photo>` in it. */
export function useTileReveal<T extends HTMLElement>(id: string): RefObject<T | null> {
    const ref = useRef<T>(null);
    useLayoutEffect(() => (ref.current ? reveal(ref.current, id) : undefined), [id]);
    return ref;
}

/** A row's or a card's `ref`, on its outermost element; it waits for its first picture. `id`: the list it is in and what it is
 *  ("search:did:…"), so that a list already seen is just there. `atOnce`: it doesn't wait nor come in (one just written). The same function each time, or every draw would begin it again. */
const rowRefs = new Map<string, (el: HTMLElement | null) => (() => void) | undefined>();
export const revealRow = (id: string, atOnce = false) => {
    if (atOnce) shown.add(id);
    let ref = rowRefs.get(id);
    if (!ref) rowRefs.set(id, ref = (el) => (el ? reveal(el, id, true) : undefined));
    return ref;
};

/** An empty box (no post yet): only the wave. */
export const waveBox = (el: HTMLElement | null) => { if (el) add(el); };
