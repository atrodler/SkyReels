import { useState, useEffect, useRef } from 'react';
import { DOUBLE_TAP_MS, FOCUS_HOLD_MS, FOCUS_LOCK_HOLD_MS, LONG_PRESS_MOVE_TOLERANCE_PX } from '../config';

/**
 * Fingers on a post (docs/specs/feed.md): a tap plays / pauses a video or text post once a second tap can no
 * longer come (owner 2026-12-06), a double tap likes, holding still enters full screen (`isHolding`) and holding
 * longer locks it. Moving, a second finger or leaving the post cancels the press.
 */
export function usePostPress(p: {
    isActive: boolean;
    isPaused: boolean;
    isFocusLocked: boolean;
    /** A tap does play / pause here (a video or a text post, not a story, not while dragging the time bar). */
    tapToggles: boolean;
    /** Holding enters full screen (not a photo on a big screen: it is always whole). */
    canFullScreen: boolean;
    /** Big screens: holding goes straight to full screen and stays there. */
    lockAtOnce?: boolean;
    /** In full screen, a tap leaves it (not on a big screen's video: it plays / pauses there too). */
    tapLeaves?: boolean;
    onTogglePause: () => void;
    onDoubleTap: () => void;
    onSetFullScreen: (v: boolean) => void;
    onToggleFocusLock: (v: boolean) => void;
}) {
    const { isActive, isPaused, isFocusLocked, tapToggles, canFullScreen, lockAtOnce = false, tapLeaves = true, onTogglePause, onDoubleTap, onSetFullScreen, onToggleFocusLock } = p;
    const [isHolding, setIsHolding] = useState(false);
    const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const lockTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const wasLockedOnDownRef = useRef(false);
    const lastTapTimeRef = useRef(0);
    // A tap pauses/plays only once a second tap can no longer come (owner
    // 2026-12-06): a double tap likes without cutting the video. The pause icon
    // shows at once (`pendingPause`).
    const tapToggleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const skipTapUpRef = useRef(false);
    const [pendingPause, setPendingPause] = useState(false);
    const cancelTapToggle = () => {
        if (tapToggleTimerRef.current) { clearTimeout(tapToggleTimerRef.current); tapToggleTimerRef.current = null; }
        setPendingPause(false);
    };
    useEffect(() => () => { if (tapToggleTimerRef.current) clearTimeout(tapToggleTimerRef.current); }, []);
    useEffect(() => { if (!isActive) cancelTapToggle(); }, [isActive]);
    /** Fingers on the post right now. A second finger is not a second tap: a
     *  two-finger tap used to count as a double tap (like) and leave the first
     *  finger's hold timer running (full screen). */
    const activePointersRef = useRef(new Set<number>());
    const multiTouchRef = useRef(false);
    const isPointerDownRef = useRef(false);
    const pressStartRef = useRef({ x: 0, y: 0 });

    const clearTimers = () => {
        if (holdTimerRef.current) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; }
        if (lockTimerRef.current) { clearTimeout(lockTimerRef.current); lockTimerRef.current = null; }
    };
    /** Cancels the press, the tap and the double tap; leaves full screen unless locked. */
    const cancelPress = () => {
        isPointerDownRef.current = false;
        lastTapTimeRef.current = 0;
        clearTimers();
        if (isHolding && !isFocusLocked) { setIsHolding(false); onSetFullScreen(false); }
    };
    /** True while the touch involves (or involved) more than one finger. */
    const releasePointer = (e: React.PointerEvent) => {
        activePointersRef.current.delete(e.pointerId);
        const wasMulti = multiTouchRef.current;
        if (activePointersRef.current.size === 0) multiTouchRef.current = false;
        return wasMulti;
    };

    const onPointerDown = (e: React.PointerEvent) => {
        activePointersRef.current.add(e.pointerId);
        if (activePointersRef.current.size > 1) { multiTouchRef.current = true; cancelPress(); return; }
        if ((e.target as HTMLElement).closest('.progress-bar-container')) return;
        isPointerDownRef.current = true;
        skipTapUpRef.current = false;
        pressStartRef.current = { x: e.clientX, y: e.clientY };
        const now = Date.now();
        if (now - lastTapTimeRef.current < DOUBLE_TAP_MS) {
            onDoubleTap();
            lastTapTimeRef.current = 0;
            cancelTapToggle();
            skipTapUpRef.current = true;
        } else {
            lastTapTimeRef.current = now;
        }
        wasLockedOnDownRef.current = isFocusLocked;
        if (!canFullScreen) return;
        if (lockAtOnce) {
            lockTimerRef.current = setTimeout(() => { lockTimerRef.current = null; onSetFullScreen(true); onToggleFocusLock(true); }, FOCUS_HOLD_MS);
            return;
        }
        holdTimerRef.current = setTimeout(() => { setIsHolding(true); onSetFullScreen(true); }, FOCUS_HOLD_MS);
        lockTimerRef.current = setTimeout(() => {
            onToggleFocusLock(true);
            setIsHolding(false);
            if (lockTimerRef.current) { lockTimerRef.current = null; }
        }, FOCUS_LOCK_HOLD_MS);
    };

    const onPointerUp = (e: React.PointerEvent) => {
        if (releasePointer(e)) { cancelPress(); return; }
        isPointerDownRef.current = false;
        if (holdTimerRef.current) { clearTimeout(holdTimerRef.current); holdTimerRef.current = null; }
        const reachedLockThreshold = canFullScreen && lockTimerRef.current === null;
        if (lockTimerRef.current) { clearTimeout(lockTimerRef.current); lockTimerRef.current = null; }
        if (tapLeaves && isFocusLocked && wasLockedOnDownRef.current && !isHolding && !reachedLockThreshold) {
            onToggleFocusLock(false);
            onSetFullScreen(false);
            return;
        }
        if (isHolding) {
            setIsHolding(false);
            if (!isFocusLocked) { onSetFullScreen(false); }
        } else if (skipTapUpRef.current) {
            skipTapUpRef.current = false;
        } else if (!reachedLockThreshold && tapToggles) {
            cancelTapToggle();
            if (!isPaused) setPendingPause(true);
            tapToggleTimerRef.current = setTimeout(() => {
                tapToggleTimerRef.current = null;
                setPendingPause(false);
                onTogglePause();
            }, DOUBLE_TAP_MS);
        }
    };

    // A long press must be still. Any movement beyond a tremble is another gesture
    // (scroll, pull to refresh, sideways): cancel the press and the tap/double tap,
    // and leave full screen if it had already turned on. A focus LOCK stays.
    const onPointerMove = (e: React.PointerEvent) => {
        if (!isPointerDownRef.current) return;
        const { x, y } = pressStartRef.current;
        if (Math.hypot(e.clientX - x, e.clientY - y) <= LONG_PRESS_MOVE_TOLERANCE_PX) return;
        cancelPress();
    };

    // Leaving before releasing means it was a swipe. (A normal tap also leaves, but after releasing.)
    const onPointerLeave = (e: React.PointerEvent) => {
        releasePointer(e); /* a swipe captures the finger elsewhere: its pointerup never comes here */
        if (isPointerDownRef.current) { isPointerDownRef.current = false; lastTapTimeRef.current = 0; }
        clearTimers();
        if (isHolding && !isFocusLocked) { setIsHolding(false); onSetFullScreen(false); }
    };

    return {
        isHolding, pendingPause,
        pressHandlers: { onPointerDown, onPointerUp, onPointerMove, onPointerLeave, onPointerCancel: onPointerLeave },
    };
}
