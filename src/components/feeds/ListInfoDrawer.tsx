import { SheetGrip } from '../shared/SheetGrip';
import { requireAccount } from '../../services/signIn';
import React, { useEffect, useRef, useState } from 'react';
import { notify } from '../../services/notices';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { Icons, type IconType } from '../../constants';
import type { User } from '../../types';
import { getListSaveState, setListSaved, setModListMuted, setModListBlocked, getListPeopleToFollow, followAccounts, type LibraryList } from '../../services/atp';
import { ListView } from '../drawers/LibraryDrawer';
import { useBackOverlay } from '../../hooks/useBackState';

/*
 * A list opened from a profile's Lists tab (owner 2026-12-08): the Library's list view (details, the
 * accounts; mine can be edited) in its own glass sheet, with what can be done with it:
 * - a curated list: Save (grey, white once saved) and Pin to Home (blue once pinned) — Bluesky's
 *   `savedFeedsPrefV2`, the same as Save / Pin in the official app (a pinned list is a feed of its
 *   accounts' posts);
 * - a moderation list: Mute accounts / Block accounts (Bluesky's list subscription);
 * - a starter pack (its list, from Starter packs, owner 2026-12-09): its people, and Follow all (owner 2026-12-15,
 *   opened from Explore's People section too).
 */

interface ListInfoDrawerProps {
    isOpen: boolean;
    list: LibraryList | null;
    onClose: () => void;
    onUserClick?: (user: User) => void;
}

const ActionButton: React.FC<{ on: boolean; onClick: () => void; icon: IconType; label: string; onLabel: string; tone: 'white' | 'blue' | 'red' }> = ({ on, onClick, icon: Icon, label, onLabel, tone }) => {
    const onClass = tone === 'white' ? 'bg-white text-black' : tone === 'blue' ? 'bg-blue-600 text-white' : 'bg-red-500 text-white';
    return (
        <button onClick={onClick} aria-pressed={on}
            className={`flex-1 h-11 rounded-xl font-bold text-[13px] flex items-center justify-center gap-2 active:scale-95 transition-all ${on ? onClass : 'bg-white/10 text-white'}`}>
            <Icon size={16} className={on && tone !== 'red' ? (tone === 'white' ? 'fill-black' : 'fill-white') : ''} />{on ? onLabel : label}
        </button>
    );
};

const ListInfoDrawer: React.FC<ListInfoDrawerProps> = ({ isOpen, list: listProp, onClose, onUserClick }) => {
    const [list, setList] = useState<LibraryList | null>(listProp);
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [state, setState] = useState<{ saved: boolean; pinned: boolean; muted: boolean; blocked: boolean }>({ saved: false, pinned: false, muted: false, blocked: false });
    const [followingAll, setFollowingAll] = useState<'idle' | 'checking' | 'busy' | 'done'>('idle');
    /** Follow all asks first (owner 2026-12-15, "F1"): who would be followed, until Follow N or Cancel. */
    const [confirm, setConfirm] = useState<{ dids: string[]; faces: string[] } | null>(null);
    const drawerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let t: ReturnType<typeof setTimeout>;
        if (listProp) {
            setList(listProp);
            setIsRendered(true);
            setState({ saved: false, pinned: false, muted: false, blocked: false });
            setFollowingAll('idle');
            setConfirm(null);
            getListSaveState(listProp.uri).then(s => setState(prev => ({ ...prev, ...s }))).catch(() => { });
        } else {
            setIsAnimating(false);
            t = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(t);
    }, [listProp?.uri]); // eslint-disable-line react-hooks/exhaustive-deps
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered, onClose);
    // The confirmation slides up and fades in, and goes the same way (owner 2026-12-15): kept on screen while it leaves.
    const [shownConfirm, setShownConfirm] = useState<typeof confirm>(null);
    const [confirmIn, setConfirmIn] = useState(false);
    useEffect(() => {
        if (confirm) {
            setShownConfirm(confirm);
            const raf = requestAnimationFrame(() => requestAnimationFrame(() => setConfirmIn(true)));
            return () => cancelAnimationFrame(raf);
        }
        setConfirmIn(false);
        const t = setTimeout(() => setShownConfirm(null), 380);
        return () => clearTimeout(t);
    }, [confirm]);
    useBackOverlay('followAllConfirm', isOpen && !!confirm, (open) => { if (!open) setConfirm(null); });

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); if (confirm) setConfirm(null); else onClose(); } };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [isOpen, onClose, confirm]);

    const showToast = (text: string) => {
        notify(text);
    };

    if (!isRendered || !list) return null;

    /** Optimistic: the buttons change at once and go back if Bluesky says no. */
    const change = async (next: Partial<typeof state>, run: () => Promise<void>, done: string) => {
        const before = state;
        setState(s => ({ ...s, ...next }));
        try { await run(); showToast(done); }
        catch { setState(before); showToast("Couldn't change it"); }
    };
    const toggleSave = () => {
        if (!requireAccount('feeds')) return;
        const saved = !state.saved;
        change({ saved, pinned: saved ? state.pinned : false }, () => setListSaved(list.uri, saved, saved ? state.pinned : false), saved ? 'List saved' : 'List removed from saved');
    };
    const togglePin = () => {
        if (!requireAccount('feeds')) return;
        const pinned = !state.pinned;
        change({ saved: true, pinned }, () => setListSaved(list.uri, true, pinned), pinned ? 'Pinned to Home' : 'Unpinned');
    };
    const toggleMute = () => requireAccount('moderate') && change({ muted: !state.muted }, () => setModListMuted(list.uri, !state.muted), state.muted ? 'Accounts unmuted' : 'Accounts in this list muted');
    const toggleBlock = () => requireAccount('moderate') && change({ blocked: !state.blocked }, () => setModListBlocked(list.uri, !state.blocked), state.blocked ? 'Accounts unblocked' : 'Accounts in this list blocked');

    const followAll = async () => {
        if (followingAll !== 'idle' || !requireAccount('follow')) return;
        setFollowingAll('checking');
        try {
            const todo = await getListPeopleToFollow(list.uri);
            if (!todo.dids.length) { setFollowingAll('done'); showToast('You already follow everyone here'); return; }
            setFollowingAll('idle');
            setConfirm(todo);
        } catch { setFollowingAll('idle'); showToast("Couldn't read who is in it"); }
    };
    const confirmFollowAll = async () => {
        if (!confirm) return;
        const n = confirm.dids.length;
        setConfirm(null);
        setFollowingAll('busy');
        try {
            await followAccounts(confirm.dids);
            setFollowingAll('done');
            showToast(`Following ${n} ${n === 1 ? 'account' : 'accounts'}`);
        } catch { setFollowingAll('idle'); showToast("Couldn't follow them"); }
    };

    // A starter pack's list: its people and Follow all, as in Bluesky.
    const actions = list.purpose === 'reference'
        ? <div className="flex gap-2">
            <ActionButton on={followingAll === 'done'} onClick={followAll} icon={followingAll === 'busy' || followingAll === 'checking' ? Icons.Loader2 : Icons.UserPlus} label={followingAll === 'busy' ? 'Following…' : 'Follow all'} onLabel="Following all" tone="white" />
        </div>
        : list.purpose === 'mod'
        ? <div className="flex gap-2">
            <ActionButton on={state.muted} onClick={toggleMute} icon={Icons.VolumeX} label="Mute accounts" onLabel="Muted" tone="white" />
            <ActionButton on={state.blocked} onClick={toggleBlock} icon={Icons.Ban} label="Block accounts" onLabel="Blocked" tone="red" />
        </div>
        : <div className="flex gap-2">
            <ActionButton on={state.saved} onClick={toggleSave} icon={Icons.Bookmark} label="Save" onLabel="Saved" tone="white" />
            <ActionButton on={state.pinned} onClick={togglePin} icon={Icons.Pin} label="Pin to Home" onLabel="Pinned" tone="blue" />
        </div>;

    return (
        <div className="sheet-place absolute inset-0 z-[170] flex items-end justify-center pointer-events-none">
            <div className={`absolute inset-0 bg-black/55 backdrop-blur-[6px] pointer-events-auto transition-opacity duration-[400ms] ease-out ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
            <div
                ref={drawerRef}
                role="dialog"
                aria-modal="true"
                aria-label="List"
               
                className={`sheet relative w-full md:max-w-md max-h-[calc(100dvh-44px-var(--sat))] flex flex-col rounded-t-[35px] bg-[#0a0a0a]/75 backdrop-blur-3xl border-t border-white/10 pointer-events-auto overflow-hidden transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="relative px-3 pt-2.5 pb-2 flex-shrink-0">
                    <SheetGrip from={10} space={6} />
                    <button onClick={onClose} aria-label="Close"
                        className="absolute right-3 top-2.5 w-9 h-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white active:scale-90 transition-all">
                        <Icons.X size={17} />
                    </button>
                    <div className="h-8" />
                </div>
                {/* The details and the actions stay; only the rounded box of people scrolls (owner 2026-12-15). */}
                <div className="flex-1 min-h-0 px-3 pb-[calc(16px+env(safe-area-inset-bottom))] flex flex-col gap-2.5 [&>*:not([data-list-scroll])]:flex-shrink-0">
                        <ListView
                            scrollPeople
                            list={list}
                            onPatch={(c) => setList(l => (l ? { ...l, ...c } : l))}
                            onUserClick={onUserClick}
                            onToast={showToast}
                            onLoaded={(l) => setState(s => ({ ...s, muted: l.muted, blocked: !!l.blocked }))}
                            actions={actions}
                        />
                </div>
            </div>
            {shownConfirm && (
                <div className={`absolute inset-0 z-[1] flex items-end desk:items-center justify-center ${confirmIn ? 'pointer-events-auto' : 'pointer-events-none'}`}>
                    <div className={`absolute inset-0 bg-black/55 transition-opacity duration-[380ms] ease-out ${confirmIn ? 'opacity-100' : 'opacity-0'}`} onClick={() => setConfirm(null)} />
                    <div role="dialog" aria-modal="true" aria-label="Follow all" data-follow-all-confirm data-open={confirmIn || undefined}
                        style={{ transition: 'transform 380ms cubic-bezier(0.32,0.72,0,1), opacity 260ms ease-out' }}
                        className={`relative w-full md:max-w-md mx-3 mb-[calc(24px+env(safe-area-inset-bottom))] desk:mb-0 rounded-[26px] bg-[#161616] border border-white/10 p-5 ${confirmIn ? 'translate-y-0 scale-100 opacity-100' : 'translate-y-10 scale-[0.96] opacity-0'}`}>
                        {/* A warning: this follows many people at once (owner 2026-12-15). */}
                        <span data-follow-all-warning aria-hidden className="absolute top-4 right-4 w-8 h-8 rounded-full bg-amber-400/15 border border-amber-300/30 flex items-center justify-center text-amber-300">
                            <Icons.CircleAlert size={18} strokeWidth={2.5} />
                        </span>
                        {shownConfirm.faces.length > 0 && (
                            <div className="flex -space-x-2 mb-3">
                                {shownConfirm.faces.map((f) => <img key={f} src={f} alt="" className="w-[30px] h-[30px] rounded-full object-cover bg-zinc-800 border-2 border-[#161616]" />)}
                            </div>
                        )}
                        <div className="text-[16px] font-extrabold text-white pr-10">Follow {shownConfirm.dids.length} {shownConfirm.dids.length === 1 ? 'person' : 'people'}?</div>
                        <div className="text-[12px] text-zinc-400 mt-1 leading-snug">Everyone in “{list.name}” you don't follow yet. You can unfollow them one by one later.</div>
                        <div className="flex gap-2 mt-4">
                            <button onClick={() => setConfirm(null)} className="flex-1 h-11 rounded-xl bg-white/10 text-white font-bold text-[13px] active:scale-95 transition-transform">Cancel</button>
                            <button onClick={confirmFollowAll} className="flex-1 h-11 rounded-xl bg-white text-black font-bold text-[13px] active:scale-95 transition-transform">Follow {shownConfirm.dids.length}</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ListInfoDrawer;
