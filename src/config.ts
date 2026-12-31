/**
 * Named constants for values that appear in multiple files or that need
 * explanation. Changing a value here updates every consumer automatically.
 */

// ── Pull-to-refresh ──────────────────────────────────────────────────────────

/** Resistance exponent for pull-to-refresh drag: <1 = logarithmic feel. */
export const PULL_RESISTANCE_EXPONENT = 0.85;

/** Pixel threshold at which a pull gesture triggers a refresh. */
export const PULL_REFRESH_THRESHOLD_PX = 70;

/** Maximum pixels the pull indicator extends before locking. */
export const PULL_MAX_PX = 70; // the same as the threshold

// ── Scroll / animation ───────────────────────────────────────────────────────

/** Duration of the programmatic horizontal tab-scroll animation (ms). */
export const TAB_SCROLL_DURATION_MS = 250;

/** Time without tab changes (ms) before a swipe counts as "arrived" for the
 *  back history. Must be longer than a tab takes to pass by in the animation. */
export const TAB_SETTLE_MS = 200;

/** Time (ms) a horizontal swipe takes to finish once the finger lifts: tabs,
 *  Explore sections and the side menu (hooks/useTabSwipe.ts). */
export const TAB_SWIPE_SETTLE_MS = 280;

// ── Feed swipe (hooks/useSwipePager.ts) ──────────────────────────────────────

/** Time (ms) to settle when a whole screen is left to move; less distance takes
 *  less time, down to the minimum. Lower = snappier. */
export const FEED_SWIPE_DURATION_MS = 220;
export const FEED_SWIPE_MIN_DURATION_MS = 90;

/** Speed (px/ms) from which a short swipe changes post. Lower = more sensitive. */
export const FEED_SWIPE_FLICK_VELOCITY = 0.3;

/** Part of the screen a slow drag must cover to change post. */
export const FEED_SWIPE_DISTANCE_RATIO = 0.25;

/** Movement (px) after which a touch is a swipe, and its direction is decided. */
export const SWIPE_SLOP_PX = 8;

// ── Feed / virtual rendering ─────────────────────────────────────────────────

/** IntersectionObserver rootMargin for the infinite-scroll sentinel.
 *  "1500px" = prefetch when within 1.5 screens of the bottom edge. */
export const INFINITE_SCROLL_ROOT_MARGIN = '1500px';

/** Virtual rendering window: render posts within ±N of the active index. */
export const FEED_VIRTUAL_WINDOW = 2;

// ── Query cache ──────────────────────────────────────────────────────────────

/** Default stale time for profile queries (5 minutes). */
export const PROFILE_STALE_MS = 1000 * 60 * 5;

/** Stale time for saved-feeds list (1 minute — changes more often). */
export const SAVED_FEEDS_STALE_MS = 1000 * 60;

/** Global TanStack Query stale time (matches profile). */
export const QUERY_STALE_MS = 1000 * 60 * 5;

/** Global TanStack Query gc time — keep data for 24 h so IndexedDB restore works. */
export const QUERY_GC_MS = 1000 * 60 * 60 * 24;

// ── Focus / hold gestures ────────────────────────────────────────────────────

/** How far (px) the finger may tremble during a long press. Moving more means
 *  another gesture (scroll, pull to refresh, sideways), so the long press is cancelled. */
export const LONG_PRESS_MOVE_TOLERANCE_PX = 10;

/** Hold duration (ms) before entering focus mode (headers/dock hide). */
/** 400 ms, close to Android's long press: a short pause before a swipe must not
 *  count (it used to be 250). */
export const FOCUS_HOLD_MS = 400;

/** Hold duration (ms) before entering focus lock (requires explicit exit). */
export const FOCUS_LOCK_HOLD_MS = 3000;

// ── Chat polling ─────────────────────────────────────────────────────────────

// ─── Top bar layers ──────────────────────────────────────────────────────────

/** The round buttons over a page or a post: menu, notifications, back, play, mute… One look for all of them, the
 *  notifications button's (owner 2026-12-31). `top-button` is what src/index.css knows them by. */
export const TOP_BUTTON_CLASS = 'top-button w-[40px] h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all duration-300 shadow-2xl';

/** How the floating top controls (menu, notifications, feed pill, back
 *  buttons) look while a menu or drawer is open on top of them. Use this one
 *  value everywhere so controls on the same layer blur the same way. */
export const OUT_OF_FOCUS_CLASS = 'blur-[2px] opacity-60 pointer-events-none';

/** Two taps closer than this are a double tap (like). A single tap on a video
 *  pauses/plays only after it, so a double tap never cuts the video. */
export const DOUBLE_TAP_MS = 280;
