import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icons } from '../../constants';
import { User } from '../../types';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackOverlay } from '../../hooks/useBackState';
import { agent, getFollowing, searchUsers } from '../../services/atp';

/*
 * "New message" (design "final" → C3, docs/history/design/messages): a glass sheet
 * with a people search, the people you talk to most (Frequent) and the
 * accounts you follow. People who don't take messages from you show a lock
 * and why, instead of failing after you pick them.
 */

/** Why I can't message them, or null when I can. */
export const messageLock = (user: User): string | null => {
    if (user.viewer?.blocking || user.viewer?.blockedBy) return 'Blocked';
    if (user.chatAllowIncoming === 'none') return "Doesn't take messages";
    // No setting = Bluesky's default: only people they follow.
    if ((user.chatAllowIncoming ?? 'following') === 'following' && !user.viewer?.followedBy) return 'Only people they follow';
    return null;
};

const SEARCH_DELAY_MS = 250;

const Avatar: React.FC<{ user: User; size: number }> = ({ user, size }) => (
    <img src={user.avatarUrl} alt="" className="rounded-full object-cover bg-gray-800 border border-white/10 shrink-0" style={{ width: size, height: size }} />
);

const PersonRow: React.FC<{ user: User; onPick: (user: User) => void }> = ({ user, onPick }) => {
    const lock = messageLock(user);
    return (
        <button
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
}

const NewMessageDrawer: React.FC<NewMessageDrawerProps> = ({ isOpen, onClose, frequent, onPick }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);
    const [query, setQuery] = useState('');
    const [following, setFollowing] = useState<User[] | null>(null);
    const [results, setResults] = useState<User[] | null>(null);
    const [searching, setSearching] = useState(false);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) setIsRendered(true);
        else {
            setIsAnimating(false);
            timeout = setTimeout(() => { setIsRendered(false); setQuery(''); setResults(null); }, 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, onClose);
    useBackOverlay('newMessage', isOpen, (open) => { if (!open) onClose(); }, { tab: 2 });

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            onClose();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [isOpen, onClose]);

    // The accounts I follow, once per opening.
    useEffect(() => {
        if (!isOpen || following) return;
        const me = agent.did;
        if (!me) { setFollowing([]); return; }
        let cancelled = false;
        getFollowing(me, 50).then(({ users }) => { if (!cancelled) setFollowing(users); });
        return () => { cancelled = true; };
    }, [isOpen, following]);

    // Searching people on Bluesky, a moment after typing stops.
    useEffect(() => {
        const term = query.trim();
        if (!term) { setResults(null); setSearching(false); return; }
        setSearching(true);
        const timer = setTimeout(async () => {
            const { items } = await searchUsers(term, 15);
            setResults(items);
            setSearching(false);
        }, SEARCH_DELAY_MS);
        return () => clearTimeout(timer);
    }, [query]);

    if (!isRendered) return null;
    const term = query.trim().toLowerCase();
    const matches = (u: User) => !term || [u.displayName, u.handle].some(v => (v || '').toLowerCase().includes(term));
    const shownFrequent = frequent.filter(matches).slice(0, 8);
    const frequentIds = new Set(shownFrequent.map(u => u.id));
    const list = (term ? (results ?? []) : (following ?? [])).filter(u => !frequentIds.has(u.id));
    const pick = (user: User) => { onPick(user); onClose(); };

    return createPortal(
        <div className="fixed inset-0 z-[180] flex items-end justify-center pointer-events-none">
            <div
                className={`absolute inset-0 bg-black/55 backdrop-blur-[6px] pointer-events-auto transition-opacity duration-[400ms] ease-out ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />
            <div
                ref={sheetRef}
                role="dialog"
                aria-modal="true"
                aria-label="New message"
                className={`relative w-full md:max-w-md h-[85dvh] flex flex-col rounded-t-[28px] bg-[#0a0a0a]/80 backdrop-blur-3xl border-t border-white/10 pointer-events-auto transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="px-4 pt-2 shrink-0">
                    <div className="mx-auto w-10 h-1.5 rounded-full bg-white/20 mb-3" />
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
                </div>

                {/* Only the list scrolls, inside its own rounded box, so its corners stay (owner 2026-12-07). */}
                <div className="flex-1 min-h-0 flex flex-col px-4 pb-[calc(16px+env(safe-area-inset-bottom))]">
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
                        ) : (term ? searching : following === null) ? (
                            <div className="py-8 flex justify-center"><Icons.Loader2 size={20} className="animate-spin text-gray-500" /></div>
                        ) : (
                            <p className="py-6 text-center text-[13px] text-gray-500">{term ? 'No one found' : "You don't follow anyone yet"}</p>
                        )}
                    </section>
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default NewMessageDrawer;
