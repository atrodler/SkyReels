import React from 'react';
import { Icons } from '../constants';

interface NavButtonProps {
  index: number | 'CREATE';
  activeIndex: number;
  profileSelectedPost: any;
  profileUser: any;
  viewingUser: any;
  isChatOpen: boolean;
  onSetProfileSelectedPost: (post: any | null) => void;
  onSetProfileUser: (user: any | null) => void;
  onSetViewingUser: (user: any | null) => void;
  onChatClose: () => void;
  onScrollToPage: (index: number, immediate?: boolean) => void;
  onOpenCreate: () => void;
  onReloadHome: () => void;
  previousTabIndex: number | null;
  onRestorePreviousTab: () => void;
  onDockSameTap: (index: number) => void;
  /** Red dot (Messages: unread messages), shown on the active icon too. */
  hasDot?: boolean;
}

const NavButton: React.FC<NavButtonProps> = ({
  index,
  activeIndex,
  profileSelectedPost,
  profileUser,
  viewingUser,
  isChatOpen,
  onSetProfileSelectedPost,
  onSetProfileUser,
  onSetViewingUser,
  onChatClose,
  onScrollToPage,
  onOpenCreate,
  onReloadHome,
  previousTabIndex,
  onRestorePreviousTab,
  onDockSameTap,
  hasDot = false,
}) => {
  const isActive = index === activeIndex;

  // Determine if there's any "content" open on this tab that warrants a "go back" vs "reload"
  const hasContentOpen = (() => {
    if (index === 'CREATE') return false;
    if (!isActive) return false;
    if (viewingUser) return true;
    if (profileSelectedPost) return true;
    if (profileUser) return true;
    if (isChatOpen && index === 2) return true;
    return false;
  })();

  const handleClick = () => {
    if (index === 'CREATE') {
      onOpenCreate();
      return;
    }

    if (isActive) {
      onDockSameTap(index as number);
      return;
    }

    // Switching to a different tab — clear overlaid content
    onSetProfileSelectedPost(null);
    onSetViewingUser(null);
    // Don't clear profileUser here — switching tabs doesn't close profile overlay
    onScrollToPage(index as number, true);
  };

  if (index === 'CREATE') {
    return (
      <button
        onClick={handleClick}
        className="group relative w-12 h-10 flex items-center justify-center transition-all active:scale-90"
      >
        <div className="absolute inset-0 bg-blue-600 rounded-[14px] rotate-3 group-hover:rotate-6 transition-transform blur-[2px] opacity-40"></div>
        <div className="absolute inset-0 bg-white rounded-[14px] shadow-[0_4px_12px_rgba(255,255,255,0.2)] flex items-center justify-center text-black">
          <Icons.Plus size={22} strokeWidth={2.75} />
        </div>
      </button>
    );
  }

  // Design "S1" (owner 2026-12-08, docs/design/dock/options-4.png): thin outlines while inactive,
  // solid white on the page on screen, no glow; the red dot only when there's something unread.
  const OutlineIcon: any = index === 0 ? Icons.Home : index === 1 ? Icons.Compass : index === 2 ? Icons.MessageCircle : Icons.User;
  const SolidIcon = SOLID[index as number];

  return (
    <button
      onClick={handleClick}
      data-dock-page={index}
      data-dock-current={isActive || undefined}
      className="relative flex flex-col items-center justify-center w-12 h-12 transition-all active:scale-90"
    >
      {isActive && (
        <div className="absolute inset-0 bg-white/10 rounded-2xl animate-fade-in scale-110" />
      )}

      <div className="relative">
        {isActive
          ? <SolidIcon />
          : <OutlineIcon size={24} strokeWidth={1.75} className="text-zinc-500 hover:text-zinc-400" />}
      </div>

      {hasDot && (
        <div data-dock-dot className={`absolute top-2.5 right-2.5 w-2 h-2 bg-red-500 rounded-full border-2 ${isActive ? 'border-[#1a1a1a]' : 'border-black'}`}></div>
      )}
    </button>
  );
};

/** Solid versions of the dock's icons (lucide's are outlines only): same shapes, filled white. */
const svg = (children: React.ReactNode) => () => (
  <svg width={24} height={24} viewBox="0 0 24 24" className="text-white" aria-hidden="true">{children}</svg>
);
const SOLID: Record<number, () => React.ReactElement> = {
  0: svg(<>
    <path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="currentColor" />
    <rect x="9.5" y="14" width="5" height="7" rx="1" fill="#000" />
  </>),
  1: svg(<>
    <circle cx="12" cy="12" r="10.5" fill="currentColor" />
    <polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88" fill="#000" />
  </>),
  2: svg(<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" fill="currentColor" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />),
  3: svg(<>
    <circle cx="12" cy="7.5" r="4.5" fill="currentColor" />
    <path d="M3.5 21a8.5 7 0 0 1 17 0z" fill="currentColor" />
  </>),
};

export default NavButton;
