import React from 'react';
import NavButton from './NavButton';
import { useStoreSetters } from '../../store/useAppStore';
import { askToSignIn, requireAccount } from '../../services/signIn';
import type { SearchTabHandle } from '../search/SearchTab';

interface AppDockProps {
   /** No account: New post, Messages and Profile are off and ask to sign in. */
   isGuest?: boolean;
   activeIndex: number | string;
   shouldHideBottomNav: boolean;
   /** Keep the dock's 56 px in the layout while hidden (full screen). Only the
    *  login screen collapses it. */
   keepSpace?: boolean;
   headerDockTransition: string;
   /** Go to another page of the app. */
   onGoToPage: (index: number, immediate?: boolean) => void;
   /** Red dot on Messages. */
   hasUnreadChats?: boolean;
   searchTabRef: React.RefObject<SearchTabHandle | null>;
   onDockSameTap: (index: number) => void;
}

const AppDock: React.FC<AppDockProps> = ({
   isGuest,
   activeIndex,
   shouldHideBottomNav,
   keepSpace = true,
   headerDockTransition,
   onGoToPage,
   hasUnreadChats = false,
   searchTabRef,
   onDockSameTap,
}) => {
   const { setCreateModalOpen, setIsPaused } = useStoreSetters();
   const sharedNavProps = {
      activeIndex: activeIndex as number,
      onGoToPage,
      onDockSameTap,
   };

   // z-[66]: above the feed and the quoted post viewer (z-[60], which leaves room
   // for the dock), but below every menu and drawer (z-[70] and up).
   // Full screen hides it with transform + opacity only: animating its height
   // resized the feed on every frame (posts jumped, re-snapped and re-rendered).
   return (
      <div
         data-hidden={shouldHideBottomNav || undefined}
         className={`bg-black relative z-[66] ${shouldHideBottomNav ? 'pointer-events-none' : 'pointer-events-auto'}`}
         style={{
            transition: headerDockTransition,
            // Right above the phone's navigation bar, whose room is the dock's own black.
            height: shouldHideBottomNav && !keepSpace ? '0' : 'calc(56px + var(--sab))',
            paddingBottom: shouldHideBottomNav && !keepSpace ? 0 : 'var(--sab)',
            opacity: shouldHideBottomNav ? 0 : 1,
            transform: shouldHideBottomNav ? 'translateY(40px)' : 'translateY(0)'
         }}
      >
         {/* Inverted Corner CSS Tricks */}
         <div className="absolute top-0 left-0 w-8 h-8 pointer-events-none -translate-y-full">
            <div
               className="w-full h-full bg-black"
               style={{
                  maskImage: 'radial-gradient(circle at 100% 0%, transparent 32px, black 32.5px)',
                  WebkitMaskImage: 'radial-gradient(circle at 100% 0%, transparent 32px, black 32.5px)'
               }}
            />
         </div>
         <div className="absolute top-0 right-0 w-8 h-8 pointer-events-none -translate-y-full">
            <div
               className="w-full h-full bg-black"
               style={{
                  maskImage: 'radial-gradient(circle at 0% 0%, transparent 32px, black 32.5px)',
                  WebkitMaskImage: 'radial-gradient(circle at 0% 0%, transparent 32px, black 32.5px)'
               }}
            />
         </div>

         <div className="flex justify-between items-center px-6 h-full pt-1 pb-1 overflow-hidden">
            <NavButton
               {...sharedNavProps}
               index={0}
               onOpenCreate={() => {
                  if (!requireAccount('post')) return;
                  setIsPaused(true);
                  setCreateModalOpen(true);
               }}
            />
            <NavButton
               {...sharedNavProps}
               index={1}
               onGoToPage={(i, imm) => {
                  if (activeIndex === 1) {
                     searchTabRef?.current?.scrollToTop();
                  } else {
                     onGoToPage(i, imm ?? true);
                  }
               }}
               onOpenCreate={() => { }}
            />
            <NavButton
               {...sharedNavProps}
               index={'CREATE'}
               onOff={isGuest ? () => askToSignIn('post') : undefined}
               onGoToPage={(i) => onGoToPage(i, true)}
               onOpenCreate={() => {
                  if (!requireAccount('post')) return;
                  setIsPaused(true);
                  setCreateModalOpen(true);
               }}
            />
            <NavButton
               {...sharedNavProps}
               index={2}
               onOff={isGuest ? () => askToSignIn('message', { place: '/messages' }) : undefined}
               hasDot={hasUnreadChats}
               onOpenCreate={() => { }}
            />
            <NavButton
               {...sharedNavProps}
               index={3}
               onOff={isGuest ? () => askToSignIn('profile') : undefined}
               onOpenCreate={() => { }}
            />
         </div>
      </div>
   );
};

export default AppDock;
