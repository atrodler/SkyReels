import React from 'react';
import type { NotifGroup } from '../../utils/notificationGroups';
import { KindIcon } from './kinds';

/** The left square of a row: the post's picture, its text when it has none, or the kind's icon. */
export const GroupTile: React.FC<{ group: NotifGroup; size?: number }> = ({ group, size = 44 }) => {
    const first = group.items[0];
    const box = 'rounded-lg shrink-0 border border-white/10 overflow-hidden';
    if (group.kind === 'post' && first.post?.thumb) {
        return <img data-notif-thumb src={first.post.thumb} alt="" className={`${box} object-cover bg-white/5`} style={{ width: size, height: size }} />;
    }
    if (group.kind === 'post' && first.post?.text) {
        return (
            <span data-notif-thumb className={`${box} bg-white/[0.06] p-1 text-[6.5px] leading-[8px] text-gray-300 break-words`} style={{ width: size, height: size }}>
                {first.post.text.slice(0, 90)}
            </span>
        );
    }
    return (
        <span data-notif-thumb className={`${box} bg-white/[0.06] flex items-center justify-center`} style={{ width: size, height: size }}>
            <KindIcon type={group.kind === 'follows' ? 'FOLLOW' : first.type} size={Math.round(size * 0.45)} />
        </span>
    );
};
