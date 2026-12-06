import React, { useState, useRef, useCallback } from 'react';
import { PULL_RESISTANCE_EXPONENT, PULL_REFRESH_THRESHOLD_PX, PULL_MAX_PX, SWIPE_SLOP_PX } from '../config';

/**
 * Pull to refresh, the same on every screen: the content follows the finger
 * down (with resistance) and `RefreshIndicator` shows in the gap above it.
 *
 * The pull starts when the list is at its top and the finger goes down, also
 * in the middle of a gesture (scroll back up, keep going → it pulls). A swipe
 * that starts sideways is left alone (tab swipes).
 *
 * Spread `pullHandlers` on the scrolling element and give the moving content
 * `pullContentStyle`; put a `RefreshIndicator` next to it.
 */
export const useGestures = (onRefresh: () => Promise<unknown> | void, scrollContainerRef?: React.RefObject<HTMLElement | null>) => {
   const [pullY, setPullYState] = useState(0);
   const [isRefreshing, setIsRefreshing] = useState(false);
   /** The finger is pulling right now (no easing: the content follows it). */
   const [isPulling, setIsPulling] = useState(false);
   const pullYRef = useRef(0);
   const refreshingRef = useRef(false);
   const touchRef = useRef<{ x: number; y: number; lastY: number; decided: boolean; origin: number | null } | null>(null);
   const onRefreshRef = useRef(onRefresh);
   onRefreshRef.current = onRefresh;

   const setPullY = (value: number) => {
      if (pullYRef.current === value) return;
      pullYRef.current = value;
      setPullYState(value);
   };

   const isAtTop = useCallback(() => {
      if (scrollContainerRef?.current) {
         return scrollContainerRef.current.scrollTop <= 0;
      }
      return window.scrollY <= 0;
   }, [scrollContainerRef]);

   /** Refreshes with the same look as a pull that was let go (also used by the
    *  dock: tapping the icon of the page on screen). */
   const refresh = useCallback(async () => {
      if (refreshingRef.current) return;
      refreshingRef.current = true;
      setIsRefreshing(true);
      setPullY(PULL_MAX_PX);
      try {
         await onRefreshRef.current();
      } finally {
         refreshingRef.current = false;
         setIsRefreshing(false);
         setPullY(0);
      }
   }, []);

   const handlePullStart = useCallback((e: React.TouchEvent) => {
      touchRef.current = null;
      if (e.touches.length > 1 || refreshingRef.current) { setPullY(0); return; }
      const { clientX, clientY } = e.touches[0];
      touchRef.current = { x: clientX, y: clientY, lastY: clientY, decided: false, origin: null };
   }, []);

   const handlePullMove = useCallback((e: React.TouchEvent) => {
      const s = touchRef.current;
      if (!s || refreshingRef.current) return;
      const { clientX, clientY: y } = e.touches[0];
      if (!s.decided) {
         const dx = Math.abs(clientX - s.x);
         const dy = Math.abs(y - s.y);
         if (Math.max(dx, dy) < SWIPE_SLOP_PX) return;
         if (dx > dy) { touchRef.current = null; return; } // sideways: a tab swipe
         s.decided = true;
      }
      if (s.origin === null) {
         const goingDown = y > s.lastY;
         s.lastY = y;
         if (!goingDown || !isAtTop()) return;
         s.origin = y; // no jump: the pull starts where the finger is now
         setIsPulling(true);
      }
      const diff = y - s.origin;
      if (diff <= 0) {
         setPullY(0);
         // Back up past the start: the list scrolls again, and can pull again later.
         if (!isAtTop()) { s.origin = null; s.lastY = y; }
         return;
      }
      setPullY(Math.pow(diff, PULL_RESISTANCE_EXPONENT));
   }, [isAtTop]);

   const handlePullEnd = useCallback(async () => {
      const s = touchRef.current;
      touchRef.current = null;
      setIsPulling(false);
      if (!s || s.origin === null) return;
      if (pullYRef.current > PULL_REFRESH_THRESHOLD_PX) await refresh();
      else setPullY(0);
   }, []);

   const handlePullCancel = useCallback(() => {
      touchRef.current = null;
      setIsPulling(false);
      if (!refreshingRef.current) setPullY(0);
   }, []);

   /** Transition for the pulled content's `transform` (compose with others). */
   const pullTransition = isPulling ? undefined : 'transform 0.4s cubic-bezier(0.32, 0.72, 0, 1)';

   return {
      pullY,
      isPulling,
      pullTransition,
      /** Style for the pulled content (when it has no other transform/transition).
       *  Always a transform, as before: it is also a stacking context. */
      pullContentStyle: {
         transform: `translateY(${pullY}px)`,
         transition: pullTransition ?? 'none',
      } as React.CSSProperties,
      isRefreshing,
      refresh,
      handlePullStart,
      handlePullMove,
      handlePullEnd,
      pullHandlers: {
         onTouchStart: handlePullStart,
         onTouchMove: handlePullMove,
         onTouchEnd: handlePullEnd,
         onTouchCancel: handlePullCancel,
      },
   };
};

