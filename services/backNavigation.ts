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
 * Do not "simplify" this into re-adding one entry on every back: Chrome skips
 * entries added without user interaction, so repeated backs would leave the app.
 * That is also why returning from the guard uses forward, not pushState.
 */

/** - overlay: opens and closes on top of a view. Its key is '' when closed.
 *  - view: always has a value, e.g. the current tab. '' means "not loaded yet".
 *  - data: restored along with a step but never creates one. */
export type BackStateKind = 'overlay' | 'view' | 'data';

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

interface Saved { kind: BackStateKind; key: string; value: any; tab?: number; transient?: boolean }
type Step = Map<string, Saved>;

export const TAB_STATE_ID = 'tab';
/** Closing this one also returns to the tab it was opened from. */
export const PROFILE_STATE_ID = 'profileUser';

const GUARD_DEPTH = -1;
const EXIT_HINT_MS = 2500;
/** Changes this soon after a step, with no user input in between, belong to it. */
const MERGE_WINDOW_MS = 3000;
const TRAVERSAL_TIMEOUT_MS = 1000;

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
let lastOp: { type: 'none' | 'push' | 'pop' | 'restore'; at: number } = { type: 'none', at: 0 };

// performance.now() is monotonic, unlike Date.now().
const now = () => performance.now();
const setLastOp = (type: typeof lastOp.type) => { lastOp = { type, at: now() }; };

const depthOf = (state: any): number | undefined =>
    typeof state?.skyDepth === 'number' ? state.skyDepth : undefined;
// Keeps whatever else is in the entry: React Router stores its own index there.
const withDepth = (depth: number) => ({ ...window.history.state, skyDepth: depth });

const readStep = (): Step => {
    const step: Step = new Map();
    registry.forEach(({ kind, key, value, tab, transient }, id) => step.set(id, { kind, key, value, tab, transient }));
    return step;
};

const tabOf = (step: Step) => step.get(TAB_STATE_ID)?.value;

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
};

/** Moves through the browser history. Commits wait until it finishes. */
const traverse = (delta: number, targetDepth: number) => {
    if (delta === 0) return;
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
        traverse(1, 0);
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
    if (onlyClosed && (!viewChanged || closed.includes(PROFILE_STATE_ID))) {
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
        replaceStep(current);
        return;
    }

    // 4. New step.
    steps.length = index + 1;
    steps.push(current);
    index++;
    window.history.pushState(withDepth(index), '');
    setLastOp('push');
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
    const restoreIds = (wanted: (saved: Saved) => boolean) => {
        registry.forEach((entry, id) => {
            const saved = step.get(id);
            if (!wanted(saved ?? current.get(id)!)) return;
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

const handlePopState = (event: PopStateEvent) => {
    const depth = depthOf(event.state);
    if (depth === undefined) return;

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

    window.addEventListener('popstate', handlePopState);
    const onInput = () => { lastInputAt = now(); };
    for (const type of ['pointerdown', 'touchstart', 'click', 'keydown', 'wheel']) {
        window.addEventListener(type, onInput, { capture: true, passive: true });
    }

    const depth = depthOf(window.history.state);
    if (depth === undefined) {
        window.history.replaceState(withDepth(GUARD_DEPTH), '');
        window.history.pushState(withDepth(0), '');
    } else if (depth === GUARD_DEPTH) {
        window.history.pushState(withDepth(0), '');
    } else if (depth > 0) {
        // Reloaded midway: the app starts at the root, so the history must too.
        traverse(-depth, 0);
    }
};

/** Goes back one step. Returns false when the app should close instead (there
 *  is nothing left to undo and the user was already warned). */
export const goBack = (): boolean => {
    if (!started || atGuard) return false;
    window.history.back();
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
