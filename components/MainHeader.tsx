import React from 'react';
import { Icons } from '../constants';
import NotificationButton from './NotificationButton';

interface MainHeaderProps {
   isMenuOpen: boolean;
   isNotificationsOpen: boolean;
   handleOpenMenu: () => void;
   handleOpenNotifications: () => void;
   setIsMenuOpen: (open: boolean) => void;
   setIsNotificationsOpen: (open: boolean) => void;
   shouldHideTopHeader: boolean;
   headerDockTransition: string;
   isAnyDrawerOpen?: boolean;
   isAuthenticated?: boolean;
   title?: string;
   onBack?: () => void;
   showBack?: boolean;
}

const MainHeader: React.FC<MainHeaderProps> = ({
   isMenuOpen,
   isNotificationsOpen,
   handleOpenMenu,
   handleOpenNotifications,
   setIsMenuOpen,
   setIsNotificationsOpen,
   shouldHideTopHeader,
   headerDockTransition,
   isAnyDrawerOpen = false,
   isAuthenticated = true,
   title,
   onBack,
   showBack,
}) => {
   // The chat header is now rendered locally within ActivityTab so it scrolls physically with the pan gesture.
   // MainHeader just gracefully hides itself when activeConvo is present.
   return isAuthenticated ? (
      <div
         className={`absolute top-0 left-0 right-0 z-[150] h-[52px] px-3 flex justify-between items-start pt-[7px] pointer-events-none transition-all`}
         style={{
            transition: headerDockTransition,
            opacity: shouldHideTopHeader ? 0 : 1,
            transform: shouldHideTopHeader ? 'translateY(-20px)' : 'translateY(0)'
         }}
      >
         <div className="flex items-center gap-2 pointer-events-auto">
             <button
                aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
                onClick={() => isMenuOpen ? setIsMenuOpen(false) : handleOpenMenu()}
                className={`${isNotificationsOpen || (isAnyDrawerOpen && !isMenuOpen) ? 'blur-[2px] opacity-60 pointer-events-none' : 'pointer-events-auto'} h-[40px] w-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all duration-300 shadow-2xl`}
             >
                {isMenuOpen ? <Icons.X size={20} /> : <Icons.Menu size={20} />}
             </button>
         </div>

         {title && !isMenuOpen && !isNotificationsOpen && (
             <div className="absolute left-1/2 -translate-x-1/2 h-[40px] flex items-center pointer-events-none animate-fade-in">
                 <h1 className="text-[14px] font-black uppercase tracking-[0.2em] text-white/90 drop-shadow-sm whitespace-nowrap">{title}</h1>
             </div>
         )}

         <NotificationButton
            onClick={() => isNotificationsOpen ? setIsNotificationsOpen(false) : handleOpenNotifications()}
            isOpen={isNotificationsOpen}
            className={`transition-all duration-300 ${isMenuOpen || (isAnyDrawerOpen && !isNotificationsOpen) ? 'blur-[2px] opacity-60 pointer-events-none' : 'pointer-events-auto'}`}
         />
      </div>
   ) : null;
};

export default MainHeader;
