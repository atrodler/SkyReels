/** Big screens: the sizes of the frame, in px (docs/specs/desktop.md). */
export const SIDEBAR_FULL = 232;
export const SIDEBAR_COMPACT = 64;
/** The gap around and between columns. */
export const EDGE = 12;
/** The column on the right (comments, notifications, a drawer in side mode): as it comes, and how far it can be dragged. */
export const SIDE_PANEL = 400;
export const SIDE_PANEL_MIN = 350;
/** What the page always keeps beside it, also beside two: it shrinks before anything lies over it (owner 2026-12-28). */
export const PAGE_MIN = 440;
const COMPACT_KEY = 'skyreels_sidebar_compact';

/** Chosen before on this device. */
export const readCompact = () => localStorage.getItem(COMPACT_KEY) === '1';
export const saveCompact = (compact: boolean) => localStorage.setItem(COMPACT_KEY, compact ? '1' : '0');

/** A column's width, dragged by its edge; kept on this device (a screen's sizes, not a person's). */
export const readWidth = (id: string, initial: number) => Number(localStorage.getItem(`skyreels_width_${id}`)) || initial;
export const saveWidth = (id: string, px: number) => localStorage.setItem(`skyreels_width_${id}`, String(px));
