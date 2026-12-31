import { revealRow } from '../../hooks/useTileReveal';
import { RowBoxes } from '../shared/TileBoxes';
import { SheetGrip } from '../shared/SheetGrip';
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icons } from '../../constants';
import { Conversation, User } from '../../types';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackOverlay } from '../../hooks/useBackState';
import { usePeopleSearch } from '../../hooks/usePeopleSearch';
import { createGroup, groupErrorText, GROUP_NAME_MAX } from '../../services/groupChats';
import PeoplePicker from './PeoplePicker';

/*
 * "New message" (design "final" → C3, docs/history/design/messages): a glass sheet
 * with a people search, the people you talk to most (Frequent) and the
 * accounts you follow. People who don't take messages from you show a lock
 * and why, instead of failing after you pick them. "New group" turns the same
 * sheet into a group's name and people (docs/history/design/messages-groups/4-new.png).
 */

/** Why I can't message them, or null when I can. */
export const messageLock = (user: User): string | null => {
    if (user.viewer?.blocking || user.viewer?.blockedBy) return 'Blocked';
    if (user.chatAllowIncoming === 'none') return "Doesn't take messages";
    // No setting = Bluesky's default: only people they follow.
    if ((user.chatAllowIncoming ?? 'following') === 'following' && !user.viewer?.followedBy) return 'Only people they follow';
    return null;
};

const Avatar: React.FC<{ user: User; size: number }> = ({ user, size }) => (
    <img src={user.avatarUrl} alt="" className="rounded-full object-cover bg-gray-800 border border-white/10 shrink-0" style={{ width: size, height: size }} />
);

const PersonRow: React.FC<{ user: User; onPick: (user: User) => void }> = ({ user, onPick }) => {
    const lock = messageLock(user);
    return (
        <button
            ref={revealRow(`message:${user.id}`)}
            onClick={() => { if (!lock) onPick(user); }}
            aria-disabled={!!lock}
            aria-label={`${user.displayName || user.handle}${lock ? `, ${lock}` : ''}`}
            className={`w-full h-[60px] px-3.5 flex items-center gap-3 text-left border-b border-white/[0.06] last:border-b-0 transition-colors ${lock ? 'cursor-default' : 'active:bg-white/10'}`}
        >
            <Avatar user={user} size={38} />
            <span className={`flex-1 min-w-0 leading-tight ${lock ? 'opacity-50' : ''}`}>
                <span className="block text-[14px] font-bold text-white truncate">{user.displayName || user.handle}</span>
                <span className="block text-[12px] text-gray-400 truncate">@{user.handle}</span>
            </span>
            {lock
                ? <span className="flex items-center gap-1 text-[11px] text-gray-500 shrink-0"><Icons.Lock size={12} /> {lock}</span>
                : <Icons.ChevronRight size={17} className="text-gray-500 shrink-0" />}
        </button>
    );
};

interface NewMessageDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    /** The people I talk to most, newest first. */
    frequent: User[];
    onPick: (user: User) => void;
    onGroupCreated: (convo: Conversation) => void;
}

/** Bluesky allows 100 people in a group, me included. */
const GROUP_ROOM = 99;

const NewMessageDrawer: React.FC<NewMessageDrawerProps> = ({ isOpen, onClose, frequent, onPick, onGroupCreated }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);
    const [query, setQuery] = useState('');
    const { people, loading, searching, isSearch } = usePeopleSearch(isOpen, query);
    const [isGroup, setIsGroup] = useState(false);
    const [groupName, setGroupName] = useState('');
    const [chosen, setChosen] = useState<User[]>([]);
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) setIsRendered(true);
        else {
            setIsAnimating(false);
            timeout = setTimeout(() => { setIsRendered(false); setQuery(''); setIsGroup(false); setGroupName(''); setChosen([]); setError(null); }, 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, onClose);
    useBackOverlay('newMessage', isOpen, (open) => { if (!open) onClose(); }, { tab: 2 });
    useBackOverlay('newGroup', isOpen && isGroup, setIsGroup, { tab: 2 });

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            if (isGroup) setIsGroup(false); else onClose();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [isOpen, isGroup, onClose]);

    const name = groupName.trim();
    const canCreate = !!name && chosen.length > 0 && !creating;
    const create = async () => {
        if (!canCreate) return;
        setCreating(true);
        setError(null);
        try {
            const convo = await createGroup(name, chosen.map((u) => u.id));
            onGroupCreated(convo);
            onClose();
        } catch (e) {
            console.error('Failed to create the group', e);
            setError(groupErrorText(e, "Couldn't create the group"));
        } finally { setCreating(false); }
    };

    if (!isRendered) return null;
    const term = query.trim().toLowerCase();
    const matches = (u: User) => !term || [u.displayName, u.handle].some(v => (v || '').toLowerCase().includes(term));
    const shownFrequent = frequent.filter(matches).slice(0, 8);
    const frequentIds = new Set(shownFrequent.map(u => u.id));
    const list = people.filter(u => !frequentIds.has(u.id));
    const pick = (user: User) => { onPick(user); onClose(); };

    return createPortal(
        <div className="sheet-place fixed inset-0 z-[180] flex items-end justify-center pointer-events-none">
            <div
                className={`absolute inset-0 bg-black/55 backdrop-blur-[6px] pointer-events-auto transition-opacity duration-[400ms] ease-out ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />
            <div
                ref={sheetRef}
                role="dialog"
                aria-modal="true"
                aria-label={isGroup ? 'New group' : 'New message'}
                className={`sheet relative w-full md:max-w-md h-[85dvh] flex flex-col rounded-t-[28px] bg-[#0a0a0a]/80 backdrop-blur-3xl border-t border-white/10 pointer-events-auto transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="px-4 pt-2 shrink-0">
                    <SheetGrip from={8} space={18} />
                    {isGroup ? (
                        <>
                            <div className="flex items-center justify-between h-[36px]">
                                <div className="text-[18px] font-black text-white flex items-center gap-1">
                                    <button aria-label="Back to New message" onClick={() => setIsGroup(false)} className="w-8 h-8 -ml-2 flex items-center justify-center rounded-full active:bg-white/10"><Icons.ChevronLeft size={22} /></button>
                                    <h2>New group</h2>
                                </div>
                                <button onClick={create} disabled={!canCreate} className="h-[30px] min-w-[76px] px-3.5 rounded-full bg-white text-black text-[12px] font-black uppercase tracking-wide flex items-center justify-center disabled:opacity-40 active:scale-95 transition-all">
                                    {creating ? <Icons.Loader2 size={14} className="animate-spin" /> : 'Create'}
                                </button>
                            </div>
                            <div className="mt-3 mb-2.5 h-[42px] rounded-[12px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-3.5 focus-within:border-blue-500/60 transition-colors">
                                <Icons.Pencil size={15} className="text-gray-500 shrink-0" />
                                <input type="text" value={groupName} onChange={(e) => setGroupName(e.target.value)} maxLength={GROUP_NAME_MAX} placeholder="Group name" className="bg-transparent text-[14px] w-full focus:outline-none placeholder-gray-500 text-white" />
                            </div>
                            {error && <p role="alert" className="mb-2.5 px-1 text-[12.5px] font-semibold text-red-400">{error}</p>}
                        </>
                    ) : (<>
                    <div className="flex items-center justify-between h-[36px]">
                        <h2 className="text-[18px] font-black text-white">New message</h2>
                        <button onClick={onClose} className="h-[30px] px-3.5 rounded-full bg-white text-black text-[12px] font-black uppercase tracking-wide active:scale-95 transition-transform">Done</button>
                    </div>
                    <div className="mt-3 h-[40px] rounded-[12px] bg-white/5 border border-white/10 flex items-center gap-2.5 px-3.5 focus-within:bg-white/10 transition-colors">
                        <Icons.Search size={16} className="text-gray-500 flex-shrink-0" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search people"
                            className="bg-transparent text-[14px] w-full focus:outline-none placeholder-gray-500 text-gray-200"
                        />
                        {searching && <Icons.Loader2 size={15} className="animate-spin text-gray-500 shrink-0" />}
                    </div>
                    {!isSearch && (
                        <button onClick={() => setIsGroup(true)} className="mt-3 w-full h-[58px] px-3 rounded-[16px] bg-blue-500/10 border border-blue-500/30 flex items-center gap-3 text-left active:bg-blue-500/20 transition-colors">
                            <span className="w-[38px] h-[38px] rounded-full bg-blue-500 text-white flex items-center justify-center shrink-0"><Icons.Users size={18} strokeWidth={2.25} /></span>
                            <span className="flex-1 min-w-0 leading-tight">
                                <span className="block text-[14px] font-bold text-white">New group</span>
                                <span className="block mt-0.5 text-[11px] text-gray-400">Talk with several people at once</span>
                            </span>
                            <Icons.ChevronRight size={17} className="text-gray-500 shrink-0" />
                        </button>
                    )}
                    </>)}
                </div>

                {/* Only the list scrolls, inside its own rounded box, so its corners stay (owner 2026-12-07). */}
                <div className="flex-1 min-h-0 flex flex-col px-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
                    {isGroup ? <PeoplePicker chosen={chosen} onChange={setChosen} room={GROUP_ROOM} /> : (<>
                    {shownFrequent.length > 0 && (
                        <section aria-label="Frequent" className="shrink-0">
                            <h3 className="mt-5 mb-3 text-[11px] font-bold uppercase tracking-wider text-gray-500">Frequent</h3>
                            <div className="grid grid-cols-4 gap-y-4">
                                {shownFrequent.map(user => (
                                    <button key={user.id} onClick={() => pick(user)} className="flex flex-col items-center gap-1.5 min-w-0 active:scale-95 transition-transform">
                                        <Avatar user={user} size={52} />
                                        <span className="text-[11px] text-gray-300 truncate max-w-[72px]">{(user.displayName || user.handle).split(' ')[0]}</span>
                                    </button>
                                ))}
                            </div>
                        </section>
                    )}

                    <section aria-label={term ? 'People' : 'Following'} className="flex-1 min-h-0 flex flex-col">
                        <h3 className="shrink-0 mt-6 mb-2 text-[11px] font-bold uppercase tracking-wider text-gray-500">{term ? 'People' : 'Following'}</h3>
                        {list.length > 0 ? (
                            <div className="min-h-0 overflow-y-auto no-scrollbar rounded-[18px] bg-white/5 border border-white/10" data-new-message-list>
                                {list.map(user => <PersonRow key={user.id} user={user} onPick={pick} />)}
                            </div>
                        ) : loading ? (
                            <div className="min-h-0 overflow-hidden flex flex-col gap-1"><RowBoxes count={10} className="h-14 shrink-0 rounded-[14px]" /></div>
                        ) : (
                            <p className="py-6 text-center text-[13px] text-gray-500">{term ? 'No one found' : "You don't follow anyone yet"}</p>
                        )}
                    </section>
                    </>)}
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default NewMessageDrawer;
