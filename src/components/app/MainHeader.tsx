import React from 'react';
import { Icons } from '../../constants';
import { OUT_OF_FOCUS_CLASS } from '../../config';
import { usePostOnTop } from '../../utils/postOnTop';
import NotificationButton from './NotificationButton';
import { useStoreSetters } from '../../store/useAppStore';

interface MainHeaderProps {
   isMenuOpen: boolean;
   /** The Home feed is on screen, with its posts or still loading. */
   isOnHome?: boolean;
   isNotificationsOpen: boolean;
   onOpenMenu: () => void;
   onOpenNotifications: () => void;
   shouldHideTopHeader: boolean;
   headerDockTransition: string;
   /** Any menu or drawer is open (including the side menu and notifications). */
   isAnyDrawerOpen?: boolean;
   /** A drawer other than the side menu / notifications panel is open. */
   isOtherDrawerOpen?: boolean;
   isAuthenticated?: boolean;
   /** Adding an account: no menu or bell, only an X where the bell is, to cancel. */
   onCancelAddAccount?: () => void;
   title?: string;
   onBack?: () => void;
   showBack?: boolean;
}

const MENU_BUTTON_CLASS = 'h-[40px] w-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all duration-300 shadow-2xl';

/**
 * Menu + notifications buttons (and the glass behind the phone's clock over a post), drawn in two layers:
 * - The bar (z-[68]): above tab content, the quoted post viewer (z-[60]) and
 *   the dock (z-[66]), but BELOW the side menu, notifications panel (z-[70])
 *   and every drawer, so those always cover it. It shares the feed pill's
 *   out-of-focus look (OUT_OF_FOCUS_CLASS) while anything is open.
 * - The close button (z-[9999]): only while the side menu or notifications
 *   panel is open and nothing else is on top of it, the button that opened it
 *   turns into an X above its panel. The bar hides its own copy meanwhile.
 */
const MainHeader: React.FC<MainHeaderProps> = ({
   isMenuOpen,
   isNotificationsOpen,
   isOnHome = false,
   onOpenMenu,
   onOpenNotifications,
   shouldHideTopHeader,
   headerDockTransition,
   isAnyDrawerOpen = false,
   isOtherDrawerOpen = false,
   isAuthenticated = true,
   title,
   onCancelAddAccount,
}) => {
   const { setIsMenuOpen, setIsNotificationsOpen } = useStoreSetters();
   // Over a post the buttons are as high as the post itself (docs/specs/navigation.md, *The phone's bars*).
   const isPostView = usePostOnTop() || isOnHome;
   if (!isAuthenticated) return null;
   if (onCancelAddAccount) {
      return (
         <div className="absolute top-0 left-0 right-0 h-[calc(52px+var(--sat))] px-3 flex justify-end items-start pt-[calc(7px+var(--sat))] pointer-events-none z-[68]">
            <button data-cancel-add-account aria-label="Cancel adding account" onClick={onCancelAddAccount} className={`${MENU_BUTTON_CLASS} pointer-events-auto animate-fade-in`}>
               <Icons.X size={20} />
            </button>
         </div>
      );
   }

   const menuCloseOnTop = isMenuOpen && !isOtherDrawerOpen;
   const notificationsCloseOnTop = isNotificationsOpen && !isOtherDrawerOpen;
   const layerStyle: React.CSSProperties = {
      transition: headerDockTransition,
      opacity: shouldHideTopHeader ? 0 : 1,
      transform: shouldHideTopHeader ? 'translateY(-20px)' : 'translateY(0)',
   };
   const layerClass = 'absolute top-0 left-0 right-0 h-[calc(52px+var(--sat))] px-3 flex justify-between items-start pt-[calc(7px+var(--sat))] pointer-events-none';
   const barState = isAnyDrawerOpen ? OUT_OF_FOCUS_CLASS : 'pointer-events-auto';
   // The bar's copy of a button that is shown as an X in the top layer.
   const hidden = 'opacity-0 pointer-events-none';

   return (
      <>
         <div className={`${layerClass} z-[68] ${isPostView ? 'in-post-view' : ''}`} style={layerStyle}>
            <button
               aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
               aria-hidden={menuCloseOnTop || undefined}
               tabIndex={menuCloseOnTop ? -1 : undefined}
               onClick={() => isMenuOpen ? setIsMenuOpen(false) : onOpenMenu()}
               className={`${MENU_BUTTON_CLASS} ${menuCloseOnTop ? hidden : barState}`}
            >
               {isMenuOpen ? <Icons.X size={20} /> : <Icons.Menu size={20} />}
            </button>

            {title && !isMenuOpen && !isNotificationsOpen && (
               <div className="absolute left-1/2 -translate-x-1/2 h-[40px] flex items-center pointer-events-none animate-fade-in">
                  <h1 className="text-[14px] font-black uppercase tracking-[0.2em] text-white/90 drop-shadow-sm whitespace-nowrap">{title}</h1>
               </div>
            )}

            <NotificationButton
               onClick={() => isNotificationsOpen ? setIsNotificationsOpen(false) : onOpenNotifications()}
               isOpen={isNotificationsOpen}
               ariaHidden={notificationsCloseOnTop}
               className={`transition-all duration-300 ${notificationsCloseOnTop ? hidden : barState}`}
            />
         </div>

         {(menuCloseOnTop || notificationsCloseOnTop) && (
            <div className={`${layerClass} z-[9999]`} style={layerStyle}>
               {menuCloseOnTop ? (
                  <button
                     aria-label="Close menu"
                     onClick={() => setIsMenuOpen(false)}
                     className={`${MENU_BUTTON_CLASS} pointer-events-auto`}
                  >
                     <Icons.X size={20} />
                  </button>
               ) : <span />}
               {notificationsCloseOnTop && (
                  <NotificationButton
                     onClick={() => setIsNotificationsOpen(false)}
                     isOpen
                     className="transition-all duration-300 pointer-events-auto"
                  />
               )}
            </div>
         )}
      </>
   );
};

export default MainHeader;
