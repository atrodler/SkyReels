import React from 'react';
import NavButton from './NavButton';

interface AppDockProps {
   activeIndex: number | string;
   shouldHideBottomNav: boolean;
   /** Keep the dock's 56 px in the layout while hidden (full screen). Only the
    *  login screen collapses it. */
   keepSpace?: boolean;
   headerDockTransition: string;
   scrollToPage: (index: number, immediate?: boolean) => void;
   setCreateModalOpen: (open: boolean) => void;
   setIsPaused: (paused: boolean) => void;
   profileSelectedPost: any;
   setProfileSelectedPost: (post: any) => void;
   profileUser: any;
   setProfileUser: (user: any) => void;
   viewingUser: any;
   setViewingUser: (user: any) => void;
   isChatOpen: boolean;
   /** Red dot on Messages. */
   hasUnreadChats?: boolean;
   onChatClose: () => void;
   onReloadHome: () => void;
   previousTabIndex: number | null;
   onRestorePreviousTab: () => void;
   searchTabRef: React.RefObject<any>;
   onDockSameTap: (index: number) => void;
}

const AppDock: React.FC<AppDockProps> = ({
   activeIndex,
   shouldHideBottomNav,
   keepSpace = true,
   headerDockTransition,
   scrollToPage,
   setCreateModalOpen,
   setIsPaused,
   profileSelectedPost,
   setProfileSelectedPost,
   profileUser,
   setProfileUser,
   viewingUser,
   setViewingUser,
   isChatOpen,
   hasUnreadChats = false,
   onChatClose,
   onReloadHome,
   previousTabIndex,
   onRestorePreviousTab,
   searchTabRef,
   onDockSameTap,
}) => {
   const sharedNavProps = {
      activeIndex: activeIndex as number,
      profileSelectedPost,
      profileUser,
      viewingUser,
      isChatOpen,
      onSetProfileSelectedPost: setProfileSelectedPost,
      onSetProfileUser: setProfileUser,
      onSetViewingUser: setViewingUser,
      onChatClose,
      onScrollToPage: scrollToPage,
      onReloadHome,
      previousTabIndex,
      onRestorePreviousTab,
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
            height: shouldHideBottomNav && !keepSpace ? '0' : '56px',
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
                  setIsPaused(true);
                  setCreateModalOpen(true);
               }}
            />
            <NavButton
               {...sharedNavProps}
               index={1}
               onScrollToPage={(i, imm) => {
                  if (activeIndex === 1) {
                     searchTabRef?.current?.scrollToTop();
                  } else {
                     scrollToPage(i, imm ?? true);
                  }
               }}
               onOpenCreate={() => { }}
            />
            <NavButton
               {...sharedNavProps}
               index={'CREATE'}
               onScrollToPage={(i) => scrollToPage(i, true)}
               onOpenCreate={() => {
                  setIsPaused(true);
                  setCreateModalOpen(true);
               }}
            />
            <NavButton
               {...sharedNavProps}
               index={2}
               hasDot={hasUnreadChats}
               onOpenCreate={() => { }}
            />
            <NavButton
               {...sharedNavProps}
               index={3}
               onOpenCreate={() => { }}
            />
         </div>
      </div>
   );
};

export default AppDock;
