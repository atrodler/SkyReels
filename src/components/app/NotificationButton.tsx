import React from 'react';
import { Icons } from '../../constants';
import { TOP_BUTTON_CLASS } from '../../config';
import { agent } from '../../services/atp';
import { useUnreadNotificationsQuery } from '../../hooks/useQueries';

interface NotificationButtonProps {
  onClick?: () => void;
  className?: string;
  isOpen?: boolean;
  /** Hidden copy while the real button is drawn in a higher layer. */
  ariaHidden?: boolean;
}

const NotificationButton: React.FC<NotificationButtonProps> = ({ onClick, className = "", isOpen = false, ariaHidden = false }) => {
  // The red dot only when Bluesky says there are notifications I haven't seen (owner 2026-12-11).
  const { data: unread = 0 } = useUnreadNotificationsQuery(!!agent.did);
  return (
    <button
        aria-label={isOpen ? 'Close notifications' : 'Open notifications'}
        onClick={onClick}
        aria-hidden={ariaHidden || undefined}
        tabIndex={ariaHidden ? -1 : undefined}
        className={`${TOP_BUTTON_CLASS} relative flex-shrink-0 ${className}`}
    >
        {isOpen ? <Icons.X size={20} /> : <Icons.Bell size={20} />}
        {/* New notifications: only when there are some, and not while the panel is open */}
        {!isOpen && unread > 0 && (
            <div data-unread-dot className="absolute top-2.5 right-2.5 w-2 h-2 bg-red-500 rounded-full border border-black animate-pulse pulse-thrice"></div>
        )}
    </button>
  );
};

export default NotificationButton;
