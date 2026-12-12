import React from 'react';
import type { NotifGroup } from '../../utils/notificationGroups';
import { KindIcon } from './kinds';
import { Icons } from '../../constants';

/** The left square of a row: the post's picture, a text icon when it has none, or the kind's icon. */
export const GroupTile: React.FC<{ group: NotifGroup; size?: number }> = ({ group, size = 44 }) => {
    // A gone post: the picture of the post that started its thread, when there is one.
    const first0 = group.items[0];
    const root = !first0.post ? group.items.find((n) => n.goneRoot)?.goneRoot : undefined;
    const first = root ? { ...first0, post: root } : first0;
    const box = 'rounded-lg shrink-0 border border-white/10 overflow-hidden';
    if (group.kind === 'post' && first.post?.thumb) {
        return <img data-notif-thumb src={first.post.thumb} alt="" className={`${box} object-cover bg-white/5`} style={{ width: size, height: size }} />;
    }
    // A post without a picture: a text icon (owner 2026-12-11), not a tiny copy of its text.
    if (group.kind === 'post' && first.post) {
        return (
            <span data-notif-thumb="text" className={`${box} bg-white/[0.06] flex items-center justify-center text-gray-300`} style={{ width: size, height: size }}>
                <Icons.AlignLeft size={Math.round(size * 0.45)} />
            </span>
        );
    }
    // A post that can't be read (deleted, or blocked): say so instead of a kind icon.
    if (group.kind === 'post' && first.type !== 'MENTION' && first.type !== 'POST') {
        return (
            <span data-notif-thumb="unavailable" className={`${box} bg-white/[0.04] flex items-center justify-center text-gray-500`} style={{ width: size, height: size }}>
                <Icons.EyeOff size={Math.round(size * 0.42)} />
            </span>
        );
    }
    return (
        <span data-notif-thumb className={`${box} bg-white/[0.06] flex items-center justify-center`} style={{ width: size, height: size }}>
            <KindIcon type={group.kind === 'follows' ? 'FOLLOW' : first.type} size={Math.round(size * 0.45)} />
        </span>
    );
};
