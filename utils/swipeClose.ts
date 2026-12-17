/** A finger position on the swipe axis, with the event's time (ms). */
export interface SwipeSample { x: number; t: number }

/** How far a swipe must go to close a side panel; a quick flick closes it sooner. */
export const SWIPE_CLOSE_PX = 60;
const FLICK_MIN_PX = 20;
const FLICK_PX_PER_MS = 0.35;

/**
 * Whether a side swipe that moved the panel `distance` px (towards closing) should close it: past
 * `SWIPE_CLOSE_PX`, or a quick flick (over 0.35 px/ms across the last moves, `samples` oldest first) past 20 px.
 * Owner 2026-12-17: the notifications panel needed too long a swipe to close.
 */
export const swipeShouldClose = (distance: number, samples: SwipeSample[]): boolean => {
    if (distance >= SWIPE_CLOSE_PX) return true;
    if (distance < FLICK_MIN_PX || samples.length < 2) return false;
    const first = samples[0], last = samples[samples.length - 1];
    if (last.t <= first.t) return false;
    return (last.x - first.x) / (last.t - first.t) > FLICK_PX_PER_MS;
};
