/** Big screens: the sizes of the frame, in px (docs/specs/desktop.md). */
export const SIDEBAR_FULL = 232;
export const SIDEBAR_COMPACT = 64;
/** The panel on the right: comments, notifications. */
export const SIDE_PANEL = 400;
const COMPACT_KEY = 'skyreels_sidebar_compact';

/** Chosen before on this device. */
export const readCompact = () => localStorage.getItem(COMPACT_KEY) === '1';
export const saveCompact = (compact: boolean) => localStorage.setItem(COMPACT_KEY, compact ? '1' : '0');
