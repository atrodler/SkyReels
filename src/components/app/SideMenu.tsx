import React, { useState, useRef, forwardRef, useImperativeHandle, useEffect } from 'react';
import { Icons, type IconType } from '../../constants';
import { User, Feed } from '../../types';
import { useStoreSetters, useUIState, type AppSettings } from '../../store/useAppStore';
import { SignInBox } from './SignIn';
import { signedInUser } from '../../services/atp';

interface SideMenuProps {
  /** Unread messages (no requests, no muted chats) for the Messages row's badge. */
  unreadMessages?: number;
    isOpen?: boolean;
    onClose?: () => void;
    // Navigation Handlers
    onTabChange?: (index: number, immediate?: boolean) => void;
    onLibrarySelect?: (tabName: string) => void;
    onSearchNavigate?: (tab: 'EXPLORE' | 'FEEDS' | 'TRENDS' | 'PEOPLE') => void;
    onOpenSettings?: () => void;
    onOpenSearch?: () => void;
    // Legacy props kept for compatibility but unused in primary scroller
    onFeedSelect?: (feedName: string) => void;
    onFeedInfo?: (feed: Feed) => void;
    settings?: AppSettings;
    onSettingChange?: (id: string, value?: unknown) => void;
    onManageFeeds?: () => void;
    onOpenLibrary?: () => void;
    feeds?: Feed[];
    currentUser?: User | null;
    /** No account: only Discover, the sign-in box and Settings. */
    isGuest?: boolean;
}

const ScrollingMenuLabel: React.FC<{ text: string }> = ({ text }) => {
    const [shouldScroll, setShouldScroll] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const textRef = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        if (containerRef.current && textRef.current) {
            setShouldScroll(textRef.current.offsetWidth > containerRef.current.offsetWidth);
        }
    }, [text]);

    return (
        <div ref={containerRef} className={`flex-1 overflow-hidden relative h-5 flex items-center min-w-0 ${shouldScroll ? 'mask-image-gradient-menu' : ''}`}>
             <style>
                {`
                @keyframes marquee-menu {
                    0% { transform: translateX(0); }
                    100% { transform: translateX(-50%); }
                }
                .animate-marquee-menu {
                    animation: marquee-menu 10s linear infinite;
                }
                .mask-image-gradient-menu {
                    mask-image: linear-gradient(to right, black 85%, transparent 100%);
                    -webkit-mask-image: linear-gradient(to right, black 85%, transparent 100%);
                }
                `}
            </style>
            
            {shouldScroll ? (
                <div className="flex whitespace-nowrap animate-marquee-menu gap-6">
                    <span className="text-[13px] font-medium text-gray-300 group-hover:text-white tracking-wide transition-colors">{text}</span>
                    <span className="text-[13px] font-medium text-gray-300 group-hover:text-white tracking-wide transition-colors">{text}</span>
                </div>
            ) : (
                <span ref={textRef} className="text-[13px] font-medium text-gray-300 group-hover:text-white tracking-wide transition-colors w-full text-left truncate">
                    {text}
                </span>
            )}
        </div>
    );
};

const MenuRow: React.FC<{ 
    label: string; 
    icon: IconType; 
    onClick: () => void; 
    badge?: string | number;
    badgeColor?: string;
}> = ({ label, icon: Icon, onClick, badge, badgeColor = 'bg-blue-500' }) => (
    <button 
        onClick={onClick}
        className="w-full flex items-center gap-3 px-4 py-2 hover:bg-white/10 transition-all group relative overflow-hidden active:scale-[0.98] border-l-2 border-transparent hover:border-white/50"
    >
        <div className="w-5 flex justify-center text-gray-400 group-hover:text-white transition-colors relative z-10 flex-shrink-0">
            <Icon size={18} strokeWidth={2} />
        </div>
        
        <ScrollingMenuLabel text={label} />

        {badge && (
             <span className={`ml-auto text-[9px] font-bold text-white min-w-[18px] h-[18px] flex items-center justify-center rounded-full shadow-[0_0_10px_rgba(59,130,246,0.4)] ${badgeColor} relative z-10 leading-none flex-shrink-0`}>{badge}</span>
        )}
    </button>
);

const CategoryLabel: React.FC<{ children: string; first?: boolean }> = ({ children, first }) => (
    <div className={`flex items-center px-4 ${first ? 'pt-2' : 'pt-4'} pb-2 opacity-60`}>
        <div className="w-2 h-[1px] bg-white/60 mr-3"></div>
        <span className="text-[9px] font-black text-white/90 uppercase tracking-[0.15em] whitespace-nowrap mr-3">{children}</span>
        <div className="flex-1 h-[1px] bg-white/10"></div>
    </div>
);

const SideMenu = forwardRef<HTMLDivElement, SideMenuProps>(({ 
    isOpen = false, 
    onClose, 
    onTabChange, 
    onLibrarySelect, 
    onSearchNavigate, 
    onOpenSettings,
    onManageFeeds,
    onOpenSearch,
    currentUser,
    isGuest,
    unreadMessages = 0
}, ref) => {
  const { setIsAccountsOpen } = useStoreSetters();
  const { isAccountsOpen } = useUIState();
  const user = currentUser || signedInUser();
  
  const [internalDragX, setInternalDragX] = useState(0); 
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef<number | null>(null);
  
  const menuRef = useRef<HTMLDivElement>(null);
  useImperativeHandle(ref, () => menuRef.current!);

  const handleNavigation = (action: () => void) => {
      action();
      if (onClose) onClose();
  };

  const handleTouchStart = (e: React.TouchEvent) => {
      dragStartRef.current = e.touches[0].clientX;
      setIsDragging(true);
      if (menuRef.current) menuRef.current.style.transition = 'none'; 
  };

  const handleTouchMove = (e: React.TouchEvent) => {
      const start = dragStartRef.current;
      if (start === null) return;
      const currentX = e.touches[0].clientX;
      const diff = currentX - start;
      if (diff < 0) setInternalDragX(diff);
  };

  const handleTouchEnd = () => {
      setIsDragging(false);
      dragStartRef.current = null;
      if (menuRef.current) menuRef.current.style.transition = ''; 
      if (internalDragX < -100 && onClose) {
          onClose();
      } else {
          setInternalDragX(0); 
      }
  };

  // touchcancel (e.g. the phone's back gesture) never sends touchend: without
  // this the menu stayed "held" on screen after closing. See NotificationsTab.
  const resetDrag = () => {
      setIsDragging(false);
      dragStartRef.current = null;
      setInternalDragX(0);
      if (menuRef.current) menuRef.current.style.transition = '';
  };
  useEffect(() => { if (!isOpen) resetDrag(); }, [isOpen]);

  return (
    <div className={`absolute inset-0 z-[70] overflow-hidden ${!isOpen ? 'pointer-events-none' : 'pointer-events-auto'}`}>
        <div 
            className={`absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-[opacity,visibility] duration-500 will-change-[opacity] backdrop-layer ${isOpen ? 'opacity-100' : 'opacity-0 invisible'}`}
            onClick={onClose}
        />

        <div 
            ref={menuRef}
            data-keeps-tab
            className={`absolute inset-y-0 left-0 w-[280px] bg-[#050505]/85 backdrop-blur-3xl saturate-150 border-r border-white/10 text-white flex flex-col shadow-[10px_0_40px_rgba(0,0,0,0.5)] transform transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform ${isOpen && !isDragging ? 'translate-x-0 opacity-100' : '-translate-x-[110%] opacity-0 invisible'}`}
            style={isDragging && isOpen ? { transform: `translateX(${internalDragX}px)`, opacity: 1, visibility: 'visible' } : undefined}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={resetDrag}
        >
            {/* The account card, right of the global X (MainHeader: 40 px at y 7, centre 27): 50 px tall, centred on the
                same line, with a 40 px photo, so the photo and the X line up (owner 2026-12-17). It opens the Accounts
                drawer (design "C2", docs/history/design/accounts/). */}
            <div className="flex-shrink-0 h-[calc(54px+var(--sat))] pt-[var(--sat)] px-3 flex items-center gap-3">
                <div className="w-[40px] flex-shrink-0" />
                {!isGuest && <button
                    onClick={() => setIsAccountsOpen(true)}
                    data-account-card
                    className={`flex-1 min-w-0 h-[calc(50px-min(6px,var(--sat)))] flex items-center gap-2.5 p-[4px] pr-3.5 rounded-full border transition-all active:scale-[0.98] ${isAccountsOpen ? 'bg-white/10 border-white/20' : 'bg-white/5 border-white/10'}`}
                >
                    <img src={user.avatarUrl} className="h-full aspect-square flex-shrink-0 rounded-full bg-gray-800 object-cover border border-white/10" alt="" />
                    <div className="flex flex-col items-start justify-center min-w-0 flex-1 gap-[3px]">
                        <span className="text-[13.5px] font-bold text-white truncate w-full text-left leading-none">
                            {user.displayName}
                        </span>
                        <span className="text-[11.5px] text-zinc-400 truncate w-full text-left leading-none">
                            @{user.handle.replace(/^@/, '')}
                        </span>
                    </div>
                </button>}
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar pb-2">
                {!isGuest && <><CategoryLabel first>Personal</CategoryLabel>
                <div className="space-y-0.5">
                    <MenuRow 
                        label="Profile" 
                        icon={Icons.User} 
                        onClick={() => handleNavigation(() => onTabChange?.(3, true))} 
                    />
                    <MenuRow 
                        label="Messages" 
                        icon={Icons.MessageCircle} 
                        onClick={() => handleNavigation(() => onTabChange?.(2, true))} 
                        badge={unreadMessages > 0 ? (unreadMessages > 99 ? '99+' : unreadMessages) : undefined}
                        badgeColor="bg-red-500"
                    />
                    <MenuRow 
                        label="My Feeds" 
                        icon={Icons.Grid} 
                        onClick={() => handleNavigation(() => onManageFeeds?.())} 
                    />
                </div></>}

                <CategoryLabel first={isGuest}>Discover</CategoryLabel>
                <div className="space-y-0.5">
                    <MenuRow 
                        label="Explore" 
                        icon={Icons.Compass} 
                        onClick={() => handleNavigation(() => onSearchNavigate?.('EXPLORE'))} 
                    />
                    <MenuRow 
                        label="Feeds" 
                        icon={Icons.Hash} 
                        onClick={() => handleNavigation(() => onSearchNavigate?.('FEEDS'))} 
                    />
                    <MenuRow 
                        label="Trends" 
                        icon={Icons.TrendingUp} 
                        onClick={() => handleNavigation(() => onSearchNavigate?.('TRENDS'))} 
                    />
                    <MenuRow 
                        label="People" 
                        icon={Icons.Users} 
                        onClick={() => handleNavigation(() => onSearchNavigate?.('PEOPLE'))} 
                    />
                    <MenuRow 
                        label="Search" 
                        icon={Icons.Search} 
                        onClick={() => handleNavigation(() => onOpenSearch?.())} 
                    />
                </div>

                {!isGuest && <><CategoryLabel>Library</CategoryLabel>
                <div className="space-y-0.5">
                    <MenuRow 
                        label="Saved" 
                        icon={Icons.Bookmark} 
                        onClick={() => handleNavigation(() => onLibrarySelect?.('Saved'))} 
                    />
                    <MenuRow 
                        label="Likes" 
                        icon={Icons.Heart} 
                        onClick={() => handleNavigation(() => onLibrarySelect?.('Likes'))} 
                    />
                    <MenuRow 
                        label="Lists" 
                        icon={Icons.List} 
                        onClick={() => handleNavigation(() => onLibrarySelect?.('Lists'))} 
                    />
                    <MenuRow 
                        label="History" 
                        icon={Icons.History} 
                        onClick={() => handleNavigation(() => onLibrarySelect?.('History'))} 
                    />
                </div></>}
            </div>
            {isGuest && <div className="px-3 pb-2.5"><SignInBox /></div>}

            <div className="p-2 pb-[calc(8px+var(--sab))] border-t border-white/5 bg-black/20 backdrop-blur-md">
                <MenuRow 
                    label="Settings" 
                    icon={Icons.Settings} 
                    onClick={() => handleNavigation(() => onOpenSettings?.())} 
                />
            </div>
        </div>
    </div>
  );
});

export default SideMenu;
