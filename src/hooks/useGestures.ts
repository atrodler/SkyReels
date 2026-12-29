import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import { safeTopPx } from '../utils/safeArea';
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
   id: number;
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
/** The content's transform and transition variables don't pass down to what is inside it: a change then
 *  restyles only the moved element, not the whole feed under it. */
const registerOwnOnly = (name: string) => {
   try { CSS.registerProperty?.({ name, syntax: '*', inherits: false }); } catch { /* already registered */ }
};
const createPullStore = (fromTop: boolean) => {
   const id = ++nextPullId;
   const tf = `--pull-${id}`;
   const tr = `--pull-${id}-tr`;
   const yVar = `--pull-${id}-y`;
   const nVar = `--pull-${id}-n`;
   const durVar = `--pull-${id}-d`;
   registerOwnOnly(tf);
   registerOwnOnly(tr);
   const listeners = new Set<() => void>();
   let settleTimer: ReturnType<typeof setTimeout> | undefined;
   let bar = 0;
   // Where the values are written (owner 2026-12-17, the pull was slow even on a fresh app): on the moved content
   // (`[data-pull]`) and on the indicator (`[data-pull-indicator]`) only. Written on the page's root, as before,
   // every element of the app was restyled on each finger move (~50-95 ms a move on a phone).
   const contentSel = `[data-pull="${id}"]`;
   const indicatorSel = `[data-pull-indicator="${id}"]`;
   const find = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
   /** What moves, looked for once per pull. */
   let content: HTMLElement[] = [], indicators: HTMLElement[] = [], armed: HTMLElement[] = [];
   const look = () => { content = find(contentSel); indicators = find(indicatorSel); };
   const write = (els: HTMLElement[], name: string, value: string | null) => {
      for (const el of els) if (value === null) el.style.removeProperty(name); else el.style.setProperty(name, value);
   };
   const disarm = () => { for (const el of armed) delete el.dataset.pullArmed; armed = []; };
   const store: PullStore & { set: (y: number, pulling: boolean) => void; arm: (touched: Element | null) => void; disarm: () => void; tf: string; tr: string } = {
      id,
      y: 0,
      pulling: false,
      tf,
      tr,
      yVar,
      nVar,
      durVar,
      subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; },
      // A finger on a list at its top: what a pull would move becomes a layer of its own (`will-change`, src/index.css)
      // before it moves, so the first move doesn't paint the whole list again. Of several panes, only the touched one.
      arm: (touched) => {
         clearTimeout(settleTimer);
         look();
         bar = fromTop ? safeTopPx() : 0;
         disarm();
         armed = [...content.filter((el) => el === touched || el.contains(touched) || !el.dataset.pullPane), ...indicators];
         for (const el of armed) el.dataset.pullArmed = '';
      },
      disarm: () => { if (!store.y && !store.pulling) { clearTimeout(settleTimer); settleTimer = setTimeout(disarm, PULL_SETTLE_MS + 20); } },
      set: (y, pulling) => {
         if (store.y === y && store.pulling === pulling) return;
         // The gap opens from the screen's top, also behind the phone's status bar: that much more, so what is seen
         // under it is the same as without one. Measured once per pull (`arm`).
         const isNew = !store.pulling && store.y === 0, wasPulling = store.pulling;
         if (isNew && !armed.length) store.arm(null);
         // Let go, or refreshing from the dock: a list may have been put in its place meanwhile.
         if (!pulling) look();
         const shown = y + bar * Math.min(1, y / PULL_MAX_PX);
         store.y = y;
         store.pulling = pulling;
         clearTimeout(settleTimer);
         // Following the finger: no easing. Let go: the content settles.
         if (isNew || !pulling || !wasPulling) {
            write(content, tr, pulling ? 'transform 0s' : `transform ${PULL_SETTLE_MS}ms ${PULL_EASE}`);
            // The same for the indicator's gap and edge, so they move exactly with the content.
            write(indicators, durVar, pulling ? '0ms' : `${PULL_SETTLE_MS}ms`);
         }
         write(indicators, yVar, `${shown}px`);
         write(indicators, nVar, `${y}`);
         if (y > 0 || pulling) write(content, tf, `translateY(${shown}px)`);
         else {
            // Back to 0 with the settle, then no transform at all (a transform also
            // makes a stacking context, and some panes have their own at rest).
            write(content, tf, 'translateY(0px)');
            settleTimer = setTimeout(() => { if (store.y || store.pulling) return; write(content, tf, null); disarm(); }, PULL_SETTLE_MS + 20);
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
export const useGestures = (onRefresh: () => Promise<unknown> | void, scrollContainerRef?: React.RefObject<HTMLElement | null>, /** The gap opens from the screen's top (not under a panel's header). */ fromTop = true) => {
   const store = useMemo(() => createPullStore(fromTop), []);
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
      if (isAtTop()) store.arm(e.currentTarget);
   }, [isAtTop, store]);

   const handlePullMove = useCallback((e: React.TouchEvent) => {
      const s = touchRef.current;
      if (!s || refreshingRef.current) return;
      const { clientX, clientY: y } = e.touches[0];
      if (!s.decided) {
         const dx = Math.abs(clientX - s.x);
         const dy = Math.abs(y - s.y);
         if (Math.max(dx, dy) < SWIPE_SLOP_PX) return;
         if (dx > dy) { touchRef.current = null; store.disarm(); return; } // sideways: a tab swipe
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
      if (!s || s.origin === null) { if (store.pulling) store.set(store.y, false); else store.disarm(); return; }
      if (store.y > PULL_REFRESH_THRESHOLD_PX) await refresh();
      else store.set(0, false);
   }, [refresh, store]);

   const handlePullCancel = useCallback(() => {
      touchRef.current = null;
      if (refreshingRef.current) return;
      store.set(0, false);
      store.disarm();
   }, [store]);

   /** The pulled content's transform: `restTransform` when nothing is pulled. */
   const pullTransform = (restTransform = 'none') => `var(${store.tf}, ${restTransform})`;
   /** Transition for the pulled content's `transform` (compose with others). */
   const pullTransitionCss = `var(${store.tr}, transform ${PULL_SETTLE_MS}ms ${PULL_EASE})`;

   return {
      pull: store as PullStore,
      /** Spread on every element the pull moves (the ones styled with `pullTransform` / `pullContentStyle`). */
      pullTarget: { 'data-pull': store.id } as Record<string, number>,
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
