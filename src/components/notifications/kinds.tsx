import React from 'react';
import { Icons } from '../../constants';
import type { Notification } from '../../types';

/** Icon and color of each kind of notification (the badge on a row's picture, the drawer's sections, the filters). */
export const KIND_LOOK: Record<Notification['type'], { icon: string; color: string; bg: string }> = {
    LIKE: { icon: 'Heart', color: 'text-red-400', bg: 'bg-red-500' },
    COMMENT: { icon: 'MessageCircle', color: 'text-green-400', bg: 'bg-green-500' },
    REPOST: { icon: 'Repeat2', color: 'text-purple-400', bg: 'bg-purple-500' },
    QUOTE: { icon: 'Quote', color: 'text-yellow-400', bg: 'bg-yellow-500' },
    MENTION: { icon: 'AtSign', color: 'text-sky-400', bg: 'bg-sky-500' },
    FOLLOW: { icon: 'UserPlus', color: 'text-blue-400', bg: 'bg-blue-500' },
    POST: { icon: 'BellRing', color: 'text-zinc-300', bg: 'bg-zinc-500' },
    STARTERPACK: { icon: 'Package', color: 'text-teal-400', bg: 'bg-teal-500' },
    VERIFIED: { icon: 'BadgeCheck', color: 'text-blue-400', bg: 'bg-blue-500' },
    OTHER: { icon: 'Bell', color: 'text-zinc-300', bg: 'bg-zinc-500' },
};

export const KindIcon: React.FC<{ type: Notification['type']; size?: number; className?: string }> = ({ type, size = 12, className = '' }) => {
    const look = KIND_LOOK[type];
    const Icon = Icons[look.icon] || Icons.Bell;
    return <Icon size={size} strokeWidth={2.5} className={`${look.color} shrink-0 ${className}`} />;
};

/** The kind's coloured circle on the corner of a row's picture (owner 2026-12-12, round 7 option 1). */
export const KindBadge: React.FC<{ type: Notification['type']; size?: number }> = ({ type, size = 18 }) => {
    const look = KIND_LOOK[type];
    const Icon = Icons[look.icon] || Icons.Bell;
    return (
        <span data-notif-badge={type} className={`absolute -bottom-0.5 -right-0.5 rounded-full flex items-center justify-center border-2 border-[#050505] ${look.bg}`} style={{ width: size, height: size }}>
            <Icon size={size / 2} strokeWidth={2.5} className="text-white" />
        </span>
    );
};
