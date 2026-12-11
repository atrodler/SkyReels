import React from 'react';
import { Icons } from '../../constants';
import type { Notification } from '../../types';

/** Icon and color of each kind of notification (the counters, the drawer's sections, the filters). */
export const KIND_LOOK: Record<Notification['type'], { icon: string; color: string }> = {
    LIKE: { icon: 'Heart', color: 'text-red-400' },
    COMMENT: { icon: 'MessageCircle', color: 'text-green-400' },
    REPOST: { icon: 'Repeat2', color: 'text-purple-400' },
    QUOTE: { icon: 'Quote', color: 'text-yellow-400' },
    MENTION: { icon: 'AtSign', color: 'text-sky-400' },
    FOLLOW: { icon: 'UserPlus', color: 'text-blue-400' },
    POST: { icon: 'BellRing', color: 'text-zinc-300' },
    STARTERPACK: { icon: 'Package', color: 'text-teal-400' },
    VERIFIED: { icon: 'BadgeCheck', color: 'text-blue-400' },
    OTHER: { icon: 'Bell', color: 'text-zinc-300' },
};

export const KindIcon: React.FC<{ type: Notification['type']; size?: number; className?: string }> = ({ type, size = 12, className = '' }) => {
    const look = KIND_LOOK[type];
    const Icon = Icons[look.icon] || Icons.Bell;
    return <Icon size={size} strokeWidth={2.5} className={`${look.color} shrink-0 ${className}`} />;
};
