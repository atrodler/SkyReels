/**
 * Makes "back" (browser, phone gesture, Android button) return to the previous
 * state of the app instead of leaving it.
 *
 * Each piece of navigable UI registers its current state and how to restore it
 * (see `hooks/useBackState.ts`). This module compares that state after every
 * change and keeps one REAL browser history entry per step:
 *
 *   [guard] [root] [step 1] [step 2] ...      depth: -1, 0, 1, 2 ...
 *
 * - Opening something or changing view/tab  → adds a step.
 * - Closing something from the UI           → removes its step(s), so back
 *                                             doesn't reopen it.
 * - Back / forward                          → restores that step's state.
 * - Back on the root                        → lands on the guard: we warn, and
 *                                             only a second back really leaves.
 *
 * Pages (owner, 2026-12-06): changing page with the dock or the side menu
 * (`markPageSwitch`) doesn't add a step. The history becomes the first page's
 * steps (Home) + the steps of the page now on screen, as it was left, so back
 * goes up inside that page, then to Home, then out — never through the pages
 * visited in between. Back never changes another page's own state, except
 * someone else's profile (or a post) opened from another page, which closes.
 *
 * Do not "simplify" this into re-adding one entry on every back: Chrome skips
 * entries added without user interaction, so repeated backs would leave the app.
 * That is also why returning from the guard uses forward, not pushState.
 *
 * Chrome on Android (owner, 2026-12-06): going back through history entries can
 * play Chrome's own "previous page" animation (the whole page slides away), even
 * though the app only closes a drawer. There the steps are NOT history entries:
 * the app keeps one `CloseWatcher` (it receives the phone's back without moving
 * the history, so Chrome animates nothing) and does the step itself. The history
 * holds only the app's own entry, so the back after "press back again to exit"
 * really leaves. Escape keeps working through each drawer's own handler.
 * Elsewhere (desktop, the Android app, browsers without CloseWatcher) the history
 * entries above are used.
 */
import { Capacitor } from '@capacitor/core';

/** - overlay: opens and closes on top of a view. Its key is '' when closed.
 *  - view: always has a value, e.g. the current tab. '' means "not loaded yet".
 *  - data: restored along with a step but never creates one. */
type BackStateKind = 'overlay' | 'view' | 'data';

export interface BackStateOptions<T> {
    kind: BackStateKind;
    /** Identifies the state: a different key is a different step. Nested levels
     *  are joined with '|' so going up a level counts as closing. */
    key: string;
    value: T;
    /** Called with a stored value, or `undefined` to close an overlay that did
     *  not exist in that step. */
    restore: (value: T | undefined) => void;
    /** Only visible on this tab; ignored when comparing steps on other tabs. */
    tab?: number;
    /** Short-lived (e.g. a dropdown): choosing an option replaces its step. */
    transient?: boolean;
}

interface Saved { kind: BackStateKind; key: string; value: unknown; tab?: number; transient?: boolean }
type Step = Map<string, Saved>;

export const TAB_STATE_ID = 'tab';
/** Closing this one also returns to the tab it was opened from. */
export const PROFILE_STATE_ID = 'profileUser';
/** Opened on the Profile page from other pages: going back past them closes them. */
/** (`sidePost`: a post opened on Discover's page while its content is a column, big screens.) */
const CLOSE_ON_LEAVE = new Set([PROFILE_STATE_ID, 'profilePost', 'sidePost']);
/** A page switch asked for this recently (ms). */
const PAGE_SWITCH_WINDOW_MS = 1000;

const GUARD_DEPTH = -1;
const EXIT_HINT_MS = 2500;
/** Changes this soon after a step, with no user input in between, belong to it. */
const MERGE_WINDOW_MS = 3000;
const TRAVERSAL_TIMEOUT_MS = 1000;

// `any` on purpose: each state keeps its own kind of value (a number, a user, a post...) and gets it back in `restore`.
const registry = new Map<string, BackStateOptions<any>>();
const steps: Step[] = [];
const exitHintListeners = new Set<(visible: boolean) => void>();

let index = 0;
let started = false;
let atGuard = false;
let commitQueued = false;
/** Depth we asked the browser to move to, while that move is in progress. */
let expectedDepth: number | null = null;
let traversalTimer: ReturnType<typeof setTimeout> | undefined;
let exitTimer: ReturnType<typeof setTimeout> | undefined;
let lastInputAt = 0;
let pageSwitchAt = -Infinity;
/** Each page's own steps, as they were when it was left (by page number). */
const pageSteps = new Map<number | undefined, Step[]>();
let lastOp: { type: 'none' | 'push' | 'pop' | 'restore'; at: number } = { type: 'none', at: 0 };

/** Chrome on Android with CloseWatcher: steps live in the app, not in the history. */
const useWatcher = typeof window !== 'undefined'
    && typeof (window as WindowWithWatcher).CloseWatcher === 'function'
    && /Android/i.test(navigator.userAgent)
    && !Capacitor.isNativePlatform();
type CloseWatcherLike = { destroy: () => void; requestClose: () => void; onclose: (() => void) | null };
/** CloseWatcher is new (Chrome 120+): not in TypeScript's own list of what a window has yet. */
type WindowWithWatcher = Window & { CloseWatcher?: new () => CloseWatcherLike; __skyBack?: () => void };
let watcher: CloseWatcherLike | null = null;
/** An Escape key also closes a CloseWatcher; the drawers handle Escape themselves. */
let escapeAt = -Infinity;
const ESCAPE_WINDOW_MS = 150;

// performance.now() is monotonic, unlike Date.now().
const now = () => performance.now();
const setLastOp = (type: typeof lastOp.type) => { lastOp = { type, at: now() }; };

const depthOf = (state: { skyDepth?: unknown } | null | undefined): number | undefined =>
    typeof state?.skyDepth === 'number' ? state.skyDepth : undefined;
// Keeps whatever else is in the entry: React Router stores its own index there.
const withDepth = (depth: number) => ({ ...window.history.state, skyDepth: depth });

const readStep = (): Step => {
    const step: Step = new Map();
    registry.forEach(({ kind, key, value, tab, transient }, id) => step.set(id, { kind, key, value, tab, transient }));
    return step;
};

/** The page a step is on (the tab state's value is the page number). */
const tabOf = (step: Step) => step.get(TAB_STATE_ID)?.value as number | undefined;

/** Ids whose visible state differs between two steps. */
const changedIds = (a: Step, b: Step): string[] => {
    const ids = new Set([...a.keys(), ...b.keys()]);
    return [...ids].filter((id) => {
        const before = a.get(id);
        const after = b.get(id);
        const { kind, tab } = (after ?? before)!;
        if (kind === 'data') return false;
        if (tab !== undefined && tab !== tabOf(a) && tab !== tabOf(b)) return false;
        const beforeKey = before?.key ?? '';
        const afterKey = after?.key ?? '';
        // A view that had no value yet is loading, not navigating.
        if (kind === 'view' && (!beforeKey || !afterKey)) return false;
        return beforeKey !== afterKey;
    });
};

const isSame = (a: Step, b: Step) => changedIds(a, b).length === 0;

const setAtGuard = (value: boolean) => {
    if (atGuard === value) return;
    atGuard = value;
    clearTimeout(exitTimer);
    exitHintListeners.forEach((listener) => listener(value));
    syncWatcher();
};

/** Keeps one CloseWatcher waiting for the phone's back, except while the exit
 *  warning shows (then back really leaves). */
const syncWatcher = () => {
    if (!useWatcher || !started) return;
    if (atGuard) {
        watcher?.destroy();
        watcher = null;
        return;
    }
    if (watcher) return;
    const created = new (window as WindowWithWatcher).CloseWatcher!();
    watcher = created;
    created.onclose = () => {
        if (watcher === created) watcher = null;
        if (now() - escapeAt < ESCAPE_WINDOW_MS) { syncWatcher(); return; }
        stepBack();
        syncWatcher();
    };
};

/** The phone's back in CloseWatcher mode: what a popstate to the previous depth does. */
const stepBack = () => {
    if (index > 0) {
        restoreStep(index - 1);
        return;
    }
    setAtGuard(true);
    exitTimer = setTimeout(() => setAtGuard(false), EXIT_HINT_MS);
};

/** Moves through the browser history. Commits wait until it finishes. */
const traverse = (delta: number, targetDepth: number) => {
    if (delta === 0 || useWatcher) return;
    expectedDepth = targetDepth;
    clearTimeout(traversalTimer);
    traversalTimer = setTimeout(() => {
        expectedDepth = null;
        commit();
    }, TRAVERSAL_TIMEOUT_MS);
    window.history.go(delta);
};

const popTo = (target: number, step: Step) => {
    const delta = target - index;
    index = target;
    steps[index] = step;
    setLastOp('pop');
    traverse(delta, target);
};

const replaceStep = (step: Step) => {
    // Don't leave two equal steps in a row: one back would seem to do nothing.
    if (index > 0 && isSame(steps[index - 1], step)) popTo(index - 1, step);
    else steps[index] = step;
};

/** Overlays that are not part of any page (drawers, menus, cards...). */
const globalOverlaysMatch = (step: Step, current: Step) => [...step].every(([id, saved]) =>
    saved.kind !== 'overlay' || saved.tab !== undefined || saved.key === (current.get(id)?.key ?? ''));

/** The user changed page (dock / side menu): rebuild the history as
 *  [first page's steps] + [this page's steps], see the top of this file. */
const switchPage = (current: Step) => {
    const history = steps.slice(0, index + 1);
    const rootTab = tabOf(history[0]);
    const newTab = tabOf(current);
    for (const tab of new Set(history.map(tabOf))) {
        pageSteps.set(tab, history.filter((step) => tabOf(step) === tab));
    }
    // A step with a drawer or card open belongs to a moment that is gone
    // (e.g. the card that opened someone's profile).
    const fits = (step: Step) => globalOverlaysMatch(step, current);
    const rootSteps = (pageSteps.get(rootTab) ?? []).filter(fits);
    const ownSteps = newTab === rootTab ? [] : (pageSteps.get(newTab) ?? []).filter(fits);
    const next: Step[] = [];
    for (const step of [...rootSteps, ...ownSteps, current]) {
        if (next.length && isSame(next[next.length - 1], step)) next[next.length - 1] = step;
        else next.push(step);
    }
    if (rootSteps.length === 0 && newTab !== rootTab) next.unshift(history[0]);

    const target = next.length - 1;
    steps.length = 0;
    steps.push(...next);
    if (target > index) {
        // Right after the user's tap, so the browser keeps these entries.
        if (!useWatcher) for (let depth = index + 1; depth <= target; depth++) window.history.pushState(withDepth(depth), '');
        index = target;
        setLastOp('push');
    } else if (target < index) {
        popTo(target, current);
    } else {
        setLastOp('push');
    }
};

const commit = () => {
    if (!started || expectedDepth !== null) return;

    const previous = steps[index];
    const current = readStep();
    const changed = changedIds(previous, current);
    if (changed.length === 0) {
        steps[index] = current; // keep values such as `paused` up to date
        return;
    }

    if (atGuard) {
        // Return to the root first; this runs again when we get there.
        setAtGuard(false);
        if (!useWatcher) {
            traverse(1, 0);
            return;
        }
    }

    if (changed.includes(TAB_STATE_ID) && now() - pageSwitchAt < PAGE_SWITCH_WINDOW_MS) {
        pageSwitchAt = -Infinity;
        switchPage(current);
        return;
    }

    const opened: string[] = [];
    const closed: string[] = [];
    let viewChanged = false;
    for (const id of changed) {
        const beforeKey = previous.get(id)?.key ?? '';
        const afterKey = current.get(id)?.key ?? '';
        if ((current.get(id) ?? previous.get(id))!.kind === 'view') viewChanged = true;
        else if (afterKey === '' || beforeKey.startsWith(`${afterKey}|`)) closed.push(id);
        else opened.push(id);
    }

    // 1. Something was closed from the UI: go back to the step before it opened.
    const onlyClosed = closed.length > 0 && opened.length === 0;
    if (onlyClosed && (!viewChanged || closed.some((id) => CLOSE_ON_LEAVE.has(id)))) {
        for (let i = index - 1; i >= 0; i--) {
            if (isSame(steps[i], current)) {
                popTo(i, current);
                return;
            }
        }
        replaceStep(current);
        return;
    }

    // 2. A delayed effect of the last step (e.g. a chat that finishes loading).
    //    The root is never replaced by something open: back must be able to close it.
    const isFollowUp = (lastOp.type === 'push' || lastOp.type === 'restore')
        && lastInputAt < lastOp.at
        && now() - lastOp.at < MERGE_WINDOW_MS
        && !(index === 0 && opened.length > 0);
    // 3. An option was chosen in a dropdown: that replaces the dropdown's step.
    const leavesTransient = index > 0 && closed.some((id) => previous.get(id)?.transient);
    if (isFollowUp || leavesTransient) {
        const depth = index;
        replaceStep(current);
        // What the option opens may arrive a moment later (a search on another page): still this step.
        if (leavesTransient && index === depth) setLastOp('push');
        return;
    }

    // 4. New step.
    steps.length = index + 1;
    steps.push(current);
    index++;
    if (!useWatcher) window.history.pushState(withDepth(index), '');
    setLastOp('push');
    showAddress();
};

const queueCommit = () => {
    if (commitQueued) return;
    commitQueued = true;
    // After every effect of this render, so simultaneous changes are one step.
    queueMicrotask(() => {
        commitQueued = false;
        commit();
    });
};

const restoreStep = (target: number) => {
    index = target;
    setLastOp('restore');
    const step = steps[target];
    const current = readStep();
    const targetTab = tabOf(step);
    const restoreIds = (wanted: (saved: Saved) => boolean) => {
        registry.forEach((entry, id) => {
            const saved = step.get(id);
            if (!wanted(saved ?? current.get(id)!)) return;
            // Another page keeps its own state (it is only seen through the dock).
            // (Someone's profile / a post opened from elsewhere closes as back leaves it.)
            const leaving = CLOSE_ON_LEAVE.has(id) && entry.tab === tabOf(current);
            if (entry.tab !== undefined && entry.tab !== targetTab && !leaving) return;
            if (saved) {
                if (saved.key !== entry.key || saved.kind === 'data') entry.restore(saved.value);
            } else if (entry.kind === 'overlay' && entry.key !== '') {
                entry.restore(undefined);
            }
        });
    };
    restoreIds((saved) => saved.kind !== 'data');
    // Last, because opening or closing something can change it (e.g. `paused`).
    restoreIds((saved) => saved.kind === 'data');
};

/** The address of what is on screen (utils/address.ts); null until the app says it. The Android app has no bar for it, and
 *  its own server wouldn't find those with a dot. */
let address: string | null = null;
/** Kept in the history entry: after a reload Home goes back by itself to its feed and post. */
let onHome = false;
let addressTimer: ReturnType<typeof setTimeout> | undefined;
let onTyped: ((hash: string) => void) | null = null;
export const wasOnHome = () => !!(window.history.state as { skyHome?: boolean } | null)?.skyHome;
/** Written on the entry the browser is on, once it has got there. */
const showAddress = (wait = 0) => {
    clearTimeout(addressTimer);
    addressTimer = setTimeout(() => {
        if (address === null || !started || expectedDepth !== null || atGuard) return;
        const { pathname, search, hash } = window.location;
        if (pathname + search + hash === address && wasOnHome() === onHome) return;
        // (Safari refuses after 100 in half a minute: the next one will do.)
        try { window.history.replaceState({ ...window.history.state, skyHome: onHome }, '', address); } catch { /* next time */ }
    }, wait);
};
export const setAddress = (path: string, isHome: boolean, wait: number) => {
    if (Capacitor.isNativePlatform() || (path === address && isHome === onHome)) return;
    address = path;
    onHome = isHome;
    showAddress(wait);
};
/** Someone wrote (or pasted) another address in the bar. */
export const onAddressTyped = (listener: (hash: string) => void) => { onTyped = listener; };

const handlePopState = (event: PopStateEvent) => {
    const depth = depthOf(event.state);
    if (depth === undefined) {
        const { hash } = window.location;
        if (!hash) return;
        // The browser made an entry of its own for it: out of the way, the app makes its step.
        traverse(-1, index);
        onTyped?.(hash);
        return;
    }
    showAddress();

    if (expectedDepth !== null) {
        const arrived = depth === expectedDepth;
        expectedDepth = null;
        clearTimeout(traversalTimer);
        if (arrived) {
            commit();
            return;
        }
    }

    if (depth === GUARD_DEPTH) {
        if (index !== 0) restoreStep(0);
        setAtGuard(true);
        exitTimer = setTimeout(() => {
            setAtGuard(false);
            traverse(1, 0);
        }, EXIT_HINT_MS);
        return;
    }

    setAtGuard(false);
    if (depth < steps.length) restoreStep(depth);
    else traverse(index - depth, index); // left over from before a reload
};

/** Starts controlling the history. Call once the user is logged in; it lasts
 *  until the page is reloaded. */
export const startBackNavigation = () => {
    if (started) return;
    started = true;
    steps[0] = readStep();
    index = 0;

    if (useWatcher) {
        window.addEventListener('keydown', (e) => { if (e.key === 'Escape') escapeAt = now(); }, { capture: true });
        for (const type of ['pointerdown', 'touchstart', 'click', 'keydown', 'wheel']) {
            window.addEventListener(type, () => { lastInputAt = now(); }, { capture: true, passive: true });
        }
        // Only the app's own entry: the back after the exit warning leaves.
        window.history.replaceState(withDepth(0), '');
        window.addEventListener('hashchange', () => { if (window.location.hash) onTyped?.(window.location.hash); });
        syncWatcher();
        // Tests can't press the phone's back: they ask the watcher directly.
        if (navigator.webdriver) (window as WindowWithWatcher).__skyBack = () => watcher?.requestClose();
        return;
    }

    window.addEventListener('popstate', handlePopState);
    const onInput = () => { lastInputAt = now(); };
    for (const type of ['pointerdown', 'touchstart', 'click', 'keydown', 'wheel']) {
        window.addEventListener(type, onInput, { capture: true, passive: true });
    }

    const depth = depthOf(window.history.state);
    if (depth === undefined) {
        window.history.replaceState(withDepth(GUARD_DEPTH), '', Capacitor.isNativePlatform() ? undefined : '/');
        window.history.pushState(withDepth(0), '');
    } else if (depth === GUARD_DEPTH) {
        window.history.pushState(withDepth(0), '');
    } else if (depth > 0) {
        // Reloaded midway: the app starts at the root, so the history must too.
        traverse(-depth, 0);
    }
};

/** Call right before changing page from the dock or the side menu: the page
 *  switch then rebuilds the history instead of adding a step. */
export const markPageSwitch = () => { pageSwitchAt = now(); };
/** The next change is its own step even without a new tap (e.g. a notification
 *  that opens a post, then its comments, then each level of a thread). */
export const markNewStep = () => { lastInputAt = now(); };

/** Goes back one step. Returns false when the app should close instead (there
 *  is nothing left to undo and the user was already warned). */
export const goBack = (): boolean => {
    if (!started || atGuard) return false;
    if (useWatcher) {
        stepBack();
        syncWatcher();
        return true;
    }
    window.history.back();
    return true;
};

/** Closes a post or profile opened on the Profile page (Escape on big screens): the page goes back to where it was opened
 *  from, whatever was opened beside it since. False when that isn't known. */
export const closePageStep = (id: string): boolean => {
    const key = registry.get(id)?.key;
    if (!started || !key) return false;
    let at = index;
    while (at >= 0 && steps[at].get(id)?.key === key) at--;
    if (at < 0) return false;
    const step = steps[at];
    for (const own of [...CLOSE_ON_LEAVE, TAB_STATE_ID]) {
        const entry = registry.get(own), saved = step.get(own);
        if (entry && saved && saved.key !== entry.key) entry.restore(saved.value);
    }
    return true;
};

export const registerBackState = (id: string, options: BackStateOptions<any>) => {
    const previous = registry.get(id);
    registry.set(id, options);
    if (!previous || previous.key !== options.key || options.kind === 'data') {
        queueCommit();
        return;
    }
    // Same step, newer value (e.g. the text of a search).
    const saved = steps[index]?.get(id);
    if (saved && saved.key === options.key) saved.value = options.value;
};

export const unregisterBackState = (id: string) => {
    if (registry.delete(id)) queueCommit();
};

/** Notifies when the "press back again to exit" warning must show or hide. */
export const onExitHint = (listener: (visible: boolean) => void) => {
    exitHintListeners.add(listener);
    return () => { exitHintListeners.delete(listener); };
};
