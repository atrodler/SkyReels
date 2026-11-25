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
export const PULL_MAX_PX = PULL_REFRESH_THRESHOLD_PX;

// ── Scroll / animation ───────────────────────────────────────────────────────

/** Duration of the programmatic horizontal tab-scroll animation (ms). */
export const TAB_SCROLL_DURATION_MS = 250;

// ── Feed / virtual rendering ─────────────────────────────────────────────────

/** IntersectionObserver rootMargin for the infinite-scroll sentinel.
 *  "1500px" = prefetch when within 1.5 screens of the bottom edge. */
export const INFINITE_SCROLL_ROOT_MARGIN = '1500px';

/** Virtual rendering window: render posts within ±N of the active index. */
export const FEED_VIRTUAL_WINDOW = 2;

/** Number of posts per page fetched from the AT Proto API. */
export const FEED_PAGE_SIZE = 20;

// ── Query cache ──────────────────────────────────────────────────────────────

/** Default stale time for profile queries (5 minutes). */
export const PROFILE_STALE_MS = 1000 * 60 * 5;

/** Stale time for saved-feeds list (1 minute — changes more often). */
export const SAVED_FEEDS_STALE_MS = 1000 * 60;

/** Global TanStack Query stale time (matches profile). */
export const QUERY_STALE_MS = PROFILE_STALE_MS;

/** Global TanStack Query gc time — keep data for 24 h so IndexedDB restore works. */
export const QUERY_GC_MS = 1000 * 60 * 60 * 24;

// ── Focus / hold gestures ────────────────────────────────────────────────────

/** Hold duration (ms) before entering focus mode (headers/dock hide). */
export const FOCUS_HOLD_MS = 250;

/** Hold duration (ms) before entering focus lock (requires explicit exit). */
export const FOCUS_LOCK_HOLD_MS = 3000;

// ── Chat polling ─────────────────────────────────────────────────────────────

/** Interval (ms) between chat message refetches while a conversation is open. */
export const CHAT_POLL_INTERVAL_MS = 5000;
