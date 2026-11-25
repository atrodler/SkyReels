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
          <Icons.Plus size={24} strokeWidth={4} />
        </div>
      </button>
    );
  }

  const IconComponent: any =
    index === 0
      ? Icons.Home
      : index === 1
        ? Icons.Compass
        : index === 2
          ? Icons.MessageCircle
          : Icons.User;

  return (
    <button
      onClick={handleClick}
      className="relative flex flex-col items-center justify-center w-12 h-12 transition-all active:scale-90"
    >
      {isActive && (
        <div className="absolute inset-0 bg-white/10 rounded-2xl animate-fade-in scale-110" />
      )}

      <div
        className={`relative transition-transform duration-300 ${isActive ? 'scale-110 -translate-y-0.5' : 'scale-100'
          }`}
      >
        <IconComponent
          size={24}
          strokeWidth={isActive ? 3 : 2.5}
          className={
            isActive
              ? 'text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.5)]'
              : 'text-zinc-500 hover:text-zinc-400'
          }
          filled={isActive}
        />
      </div>

      {index === 2 && !isActive && (
        <div className="absolute top-2.5 right-2.5 w-2 h-2 bg-red-500 rounded-full border-2 border-black shadow-lg"></div>
      )}
    </button>
  );
};

export default NavButton;
