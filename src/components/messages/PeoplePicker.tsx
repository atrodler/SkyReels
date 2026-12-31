import { revealRow } from '../../hooks/useTileReveal';
import { RowBoxes } from '../shared/TileBoxes';
import React, { useState } from 'react';
import { Icons } from '../../constants';
import { User } from '../../types';
import { usePeopleSearch } from '../../hooks/usePeopleSearch';
import { shortName } from '../../services/chatMappers';

/** Why I can't add them to a group, or null when I can. */
const groupLock = (user: User): string | null => {
    if (user.viewer?.blocking || user.viewer?.blockedBy) return 'Blocked';
    if (user.chatAllowGroups === 'none') return 'No group invites';
    // No setting = Bluesky's default: only people they follow.
    if ((user.chatAllowGroups ?? 'following') === 'following' && !user.viewer?.followedBy) return 'Only people they follow';
    return null;
};

/** Choosing the people of a group (docs/history/design/messages-groups/4-new.png): search, those chosen, the list. */
const PeoplePicker: React.FC<{
    chosen: User[];
    onChange: (users: User[]) => void;
    /** Already in the group: marked, not chosen again. */
    inside?: Set<string>;
    /** How many more fit. */
    room: number;
}> = ({ chosen, onChange, inside, room }) => {
    const [query, setQuery] = useState('');
    const { people, loading, searching, isSearch } = usePeopleSearch(true, query);
    const has = (user: User) => chosen.some((u) => u.id === user.id);
    const toggle = (user: User) => onChange(has(user) ? chosen.filter((u) => u.id !== user.id) : chosen.length < room ? [...chosen, user] : chosen);
    const title = isSearch ? 'People' : 'Following';
    return (
        <div className="flex-1 min-h-0 flex flex-col">
            <div className="shrink-0 h-[42px] rounded-[12px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-3.5 focus-within:bg-white/10 transition-colors">
                <Icons.Search size={16} className="text-gray-500 shrink-0" />
                <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search people" className="bg-transparent text-[14px] w-full focus:outline-none placeholder-gray-500 text-gray-200" />
                {searching && <Icons.Loader2 size={15} className="animate-spin text-gray-500 shrink-0" />}
            </div>
            {chosen.length > 0 && (
                <div data-chosen className="shrink-0 mt-3 max-h-[70px] overflow-y-auto no-scrollbar flex flex-wrap gap-1.5">
                    {chosen.map((user) => (
                        <button key={user.id} onClick={() => toggle(user)} aria-label={`Take out ${user.displayName || user.handle}`} className="h-[30px] pl-1 pr-2 rounded-full bg-blue-500/20 border border-blue-500/40 flex items-center gap-1.5 text-[12px] font-bold text-white">
                            <img src={user.avatarUrl} alt="" className="w-[22px] h-[22px] rounded-full object-cover bg-gray-800" />
                            {shortName(user)}<Icons.X size={12} strokeWidth={2.5} className="text-white/60" />
                        </button>
                    ))}
                </div>
            )}
            <section aria-label={title} className="flex-1 min-h-0 flex flex-col">
                <h3 className="shrink-0 mt-5 mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500">{title}</h3>
                {people.length > 0 ? (
                    <div className="min-h-0 overflow-y-auto no-scrollbar rounded-[18px] bg-white/5 border border-white/10">
                        {people.map((user) => {
                            const on = has(user);
                            const already = inside?.has(user.id);
                            const lock = already ? null : groupLock(user);
                            const off = already || !!lock || (!on && chosen.length >= room);
                            const name = user.displayName || user.handle;
                            return (
                                <button
                                    key={user.id} ref={revealRow(`pick:${user.id}`)} role="checkbox" aria-checked={on || !!already} aria-disabled={off} aria-label={`${name}${already ? ', in the group' : lock ? `, ${lock}` : ''}`}
                                    onClick={() => { if (!off) toggle(user); }}
                                    className={`w-full h-[56px] px-3.5 flex items-center gap-3 text-left border-b border-white/[0.06] last:border-b-0 transition-colors ${off ? 'cursor-default' : 'active:bg-white/10'}`}
                                >
                                    <img src={user.avatarUrl} alt="" className={`w-[36px] h-[36px] rounded-full object-cover bg-gray-800 border border-white/10 shrink-0 ${off ? 'opacity-50' : ''}`} />
                                    <span className={`flex-1 min-w-0 leading-tight ${off ? 'opacity-50' : ''}`}>
                                        <span className="block text-[14px] font-bold text-white truncate">{name}</span>
                                        <span className="block text-[12px] text-gray-400 truncate">@{user.handle}</span>
                                    </span>
                                    {already ? <span className="text-[11px] text-gray-500 shrink-0">In the group</span>
                                        : lock ? <span className="flex items-center gap-1 text-[11px] text-gray-500 shrink-0"><Icons.Lock size={12} /> {lock}</span>
                                            : on ? <span className="w-[22px] h-[22px] rounded-full bg-blue-500 text-white flex items-center justify-center shrink-0"><Icons.Check size={13} strokeWidth={3} /></span>
                                                : <span className="w-[22px] h-[22px] rounded-full border-2 border-white/25 shrink-0" />}
                                </button>
                            );
                        })}
                    </div>
                ) : loading ? (
                    <div className="min-h-0 overflow-hidden flex flex-col gap-1"><RowBoxes count={10} className="h-[52px] shrink-0 rounded-[14px]" /></div>
                ) : (
                    <p className="py-6 text-center text-[13px] text-gray-500">{isSearch ? 'No one found' : "You don't follow anyone yet"}</p>
                )}
            </section>
            <p className="shrink-0 mt-3 px-1 text-[11.5px] leading-[16px] text-gray-500">Each person gets an invitation in their Requests and joins only if they accept it.</p>
        </div>
    );
};
export default PeoplePicker;
