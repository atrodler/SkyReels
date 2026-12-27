import React from 'react';
import { Icons } from '../../constants';
import { User } from '../../types';

/**
 * A group's picture (owner 2026-12-27, designs "A" + "C", docs/history/design/messages-groups/1-list.png): Bluesky has
 * none, so two of its people, one in front of the other; in the list also a white counter with how many they are.
 */
const GroupPicture: React.FC<{ people: User[]; size: number; count?: number }> = ({ people, size, count }) => {
    const small = Math.round(size * 0.67);
    const [front, back] = people;
    const photo = 'absolute rounded-full object-cover bg-gray-800 border border-white/10';
    return (
        <span data-group-picture className="relative inline-block shrink-0" style={{ width: size, height: size }}>
            {!front ? (
                <span className="absolute inset-0 rounded-full bg-white/10 border border-white/10 flex items-center justify-center text-gray-300"><Icons.Users size={Math.round(size * 0.45)} /></span>
            ) : !back ? (
                <img src={front.avatarUrl} alt="" draggable={false} className={`${photo} inset-0 w-full h-full`} />
            ) : (
                <>
                    <img src={back.avatarUrl} alt="" draggable={false} className={`${photo} top-0 right-0`} style={{ width: small, height: small }} />
                    <img src={front.avatarUrl} alt="" draggable={false} className={`${photo} bottom-0 left-0 shadow-[0_0_0_2px_#111]`} style={{ width: small, height: small }} />
                </>
            )}
            {count !== undefined && (
                <span data-group-count className="absolute -bottom-1 -right-1.5 h-[18px] px-1.5 rounded-full bg-white text-black text-[9.5px] font-black flex items-center gap-0.5 shadow-[0_0_0_2px_#111]">
                    <Icons.Users size={9} strokeWidth={3} />{count}
                </span>
            )}
        </span>
    );
};
export default GroupPicture;
