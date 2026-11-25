import React, { useState, useRef, useCallback } from 'react';
import { PULL_RESISTANCE_EXPONENT, PULL_REFRESH_THRESHOLD_PX, PULL_MAX_PX } from '../config';

export const useGestures = (onRefresh: () => Promise<void>, scrollContainerRef?: React.RefObject<HTMLElement | null>) => {
   const [pullY, setPullY] = useState(0);
   const [isRefreshing, setIsRefreshing] = useState(false);
   const pullStartRef = useRef<number>(0);
   const isPullingRef = useRef<boolean>(false);

   const isAtTop = useCallback(() => {
      if (scrollContainerRef?.current) {
         return scrollContainerRef.current.scrollTop <= 0;
      }
      return window.scrollY <= 0;
   }, [scrollContainerRef]);

   const handlePullStart = useCallback((e: React.TouchEvent) => {
      if (!isAtTop()) return;
      pullStartRef.current = e.touches[0].clientY;
      isPullingRef.current = true;
   }, [isAtTop]);

   const handlePullMove = useCallback((e: React.TouchEvent) => {
      if (!isPullingRef.current || isRefreshing) return;
      // If user has scrolled down mid-gesture, cancel the pull
      if (!isAtTop()) { isPullingRef.current = false; setPullY(0); return; }
      const currentY = e.touches[0].clientY;
      const diff = currentY - pullStartRef.current;
      if (diff > 0) {
         setPullY(Math.pow(diff, PULL_RESISTANCE_EXPONENT));
      }
   }, [isRefreshing, isAtTop]);

   const handlePullEnd = useCallback(async () => {
      if (!isPullingRef.current) return;
      isPullingRef.current = false;
      if (pullY > PULL_REFRESH_THRESHOLD_PX) {
         setIsRefreshing(true);
         setPullY(PULL_MAX_PX);
         await onRefresh();
         setIsRefreshing(false);
         setPullY(0);
      } else {
         setPullY(0);
      }
   }, [pullY, onRefresh]);

   return {
      pullY,
      isRefreshing,
      handlePullStart,
      handlePullMove,
      handlePullEnd
   };
};
