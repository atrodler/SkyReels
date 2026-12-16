import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { PULL_RESISTANCE_EXPONENT, PULL_REFRESH_THRESHOLD_PX, PULL_MAX_PX, SWIPE_SLOP_PX } from '../config';

/** The settle after letting go (also the indicator's). */
export const PULL_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const PULL_SETTLE_MS = 400;

/**
 * Where a pull stands. It changes on every finger move, so it is NOT React state
 * (that redrew the whole screen on each move — owner 2026-12-10: "se traba"):
 * the moved content reads it from CSS variables (`pullTransform`, `pullTransitionCss`)
 * and `RefreshIndicator` subscribes to it on its own.
 */
export type PullStore = {
   y: number;
   pulling: boolean;
   /** CSS variables: the pull in px, the same as a plain number (for opacities, radii…),
    *  and the settle's duration (0ms while the finger moves). */
   yVar: string;
   nVar: string;
   durVar: string;
   subscribe: (fn: () => void) => () => void;
};

let nextPullId = 0;
const createPullStore = () => {
   const id = ++nextPullId;
   const tf = `--pull-${id}`;
   const tr = `--pull-${id}-tr`;
   const yVar = `--pull-${id}-y`;
   const nVar = `--pull-${id}-n`;
   const durVar = `--pull-${id}-d`;
   const listeners = new Set<() => void>();
   let settleTimer: ReturnType<typeof setTimeout> | undefined;
   const store: PullStore & { set: (y: number, pulling: boolean) => void; tf: string; tr: string } = {
      y: 0,
      pulling: false,
      tf,
      tr,
      yVar,
      nVar,
      durVar,
      subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
      set: (y, pulling) => {
         if (store.y === y && store.pulling === pulling) return;
         store.y = y;
         store.pulling = pulling;
         const root = document.documentElement.style;
         clearTimeout(settleTimer);
         // Following the finger: no easing. Let go: the content settles.
         root.setProperty(tr, pulling ? 'transform 0s' : `transform ${PULL_SETTLE_MS}ms ${PULL_EASE}`);
         // The same for the indicator's gap and edge, so they move exactly with the content.
         root.setProperty(durVar, pulling ? '0ms' : `${PULL_SETTLE_MS}ms`);
         root.setProperty(yVar, `${y}px`);
         root.setProperty(nVar, `${y}`);
         if (y > 0 || pulling) root.setProperty(tf, `translateY(${y}px)`);
         else if (root.getPropertyValue(tf)) {
            // Back to 0 with the settle, then no transform at all (a transform also
            // makes a stacking context, and some panes have their own at rest).
            root.setProperty(tf, 'translateY(0px)');
            settleTimer = setTimeout(() => { if (!store.y && !store.pulling) root.removeProperty(tf); }, PULL_SETTLE_MS + 20);
         }
         listeners.forEach((fn) => fn());
      },
   };
   return store;
};

/** Something small taken from the pull (a string or a number), for the components that
 *  draw it: they re-render only when it changes, not on every finger move. */
export const usePullState = <T extends string | number | boolean>(pull: PullStore, select: (y: number, pulling: boolean) => T): T => {
   const [value, setValue] = useState(() => select(pull.y, pull.pulling));
   const selectRef = useRef(select);
   selectRef.current = select;
   useEffect(() => {
      const update = () => setValue(selectRef.current(pull.y, pull.pulling));
      update();
      return pull.subscribe(update);
   }, [pull]);
   return value;
};

/**
 * Pull to refresh, the same on every screen: the content follows the finger
 * down (with resistance) and `RefreshIndicator` shows in the gap above it.
 *
 * The pull starts when the list is at its top and the finger goes down, also
 * in the middle of a gesture (scroll back up, keep going → it pulls). A swipe
 * that starts sideways is left alone (tab swipes).
 *
 * Spread `pullHandlers` on the scrolling element and give the moving content
 * `pullContentStyle` (or `pullTransform` + `pullTransitionCss`); put a
 * `RefreshIndicator pull={pull}` next to it.
 */
export const useGestures = (onRefresh: () => Promise<unknown> | void, scrollContainerRef?: React.RefObject<HTMLElement | null>) => {
   const store = useMemo(createPullStore, []);
   useEffect(() => () => { [store.tf, store.tr, store.yVar, store.nVar, store.durVar].forEach((v) => document.documentElement.style.removeProperty(v)); }, [store]);
   const [isRefreshing, setIsRefreshing] = useState(false);
   const refreshingRef = useRef(false);
   const touchRef = useRef<{ x: number; y: number; lastY: number; decided: boolean; origin: number | null } | null>(null);
   const onRefreshRef = useRef(onRefresh);
   onRefreshRef.current = onRefresh;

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
      store.set(PULL_MAX_PX, false);
      try {
         await onRefreshRef.current();
      } finally {
         refreshingRef.current = false;
         setIsRefreshing(false);
         store.set(0, false);
      }
   }, [store]);

   const handlePullStart = useCallback((e: React.TouchEvent) => {
      touchRef.current = null;
      if (e.touches.length > 1 || refreshingRef.current) { if (!refreshingRef.current) store.set(0, false); return; }
      const { clientX, clientY } = e.touches[0];
      touchRef.current = { x: clientX, y: clientY, lastY: clientY, decided: false, origin: null };
   }, [store]);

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
      }
      const diff = y - s.origin;
      if (diff <= 0) {
         store.set(0, true);
         // Back up past the start: the list scrolls again, and can pull again later.
         if (!isAtTop()) { s.origin = null; s.lastY = y; store.set(0, false); }
         return;
      }
      store.set(Math.pow(diff, PULL_RESISTANCE_EXPONENT), true);
   }, [isAtTop, store]);

   const handlePullEnd = useCallback(async () => {
      const s = touchRef.current;
      touchRef.current = null;
      if (!s || s.origin === null) { if (store.pulling) store.set(store.y, false); return; }
      if (store.y > PULL_REFRESH_THRESHOLD_PX) await refresh();
      else store.set(0, false);
   }, [refresh, store]);

   const handlePullCancel = useCallback(() => {
      touchRef.current = null;
      if (!refreshingRef.current) store.set(0, false);
   }, [store]);

   /** The pulled content's transform: `restTransform` when nothing is pulled. */
   const pullTransform = (restTransform = 'none') => `var(${store.tf}, ${restTransform})`;
   /** Transition for the pulled content's `transform` (compose with others). */
   const pullTransitionCss = `var(${store.tr}, transform ${PULL_SETTLE_MS}ms ${PULL_EASE})`;

   return {
      pull: store as PullStore,
      pullTransform,
      pullTransitionCss,
      /** Style for the pulled content (when it has no other transform/transition).
       *  Always a transform, as before: it is also a stacking context. */
      pullContentStyle: {
         transform: pullTransform('translateY(0px)'),
         transition: pullTransitionCss,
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
