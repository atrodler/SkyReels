import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icons } from '../../constants';
import { useStoreSetters, useUIState } from '../../store/useAppStore';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackOverlay } from '../../hooks/useBackState';
import {
    addToList, removeFromList, createList, createStarterPackWith, getMyListsFor, getMyStarterPacksFor,
    type Membership,
} from '../../services/atp';
import type { User } from '../../types';

/*
 * "Add to lists" / "Add to starter packs" from a profile's ⋯ menu (design "L2", owner 2026-12-13,
 * docs/history/design/profile/options-5.png): my lists or starter packs, a round check on each one the person
 * is in; a tap adds them or takes them out on Bluesky at once. "New list" / "New starter pack" asks a
 * name and creates it with the person in it. Opened with `setMembershipTarget` in the store.
 */

const KIND_LABEL: Record<Membership['kind'], string> = { list: 'List', modlist: 'Moderation list', pack: 'Starter pack' };
const TILES = ['#3b82f6,#7c3aed', '#16a34a,#a3e635', '#f97316,#facc15', '#ec4899,#8b5cf6', '#0ea5e9,#22d3ee', '#ef4444,#f59e0b'];
const tileOf = (m: Membership) => m.kind === 'modlist' ? '#ef4444,#7f1d1d'
    : TILES[[...m.uri].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TILES.length];
const people = (n: number) => `${n} ${n === 1 ? 'person' : 'people'}`;

const Pic: React.FC<{ m: Membership }> = ({ m }) => m.avatar
    ? <img src={m.avatar} alt="" className="w-10 h-10 rounded-xl object-cover shrink-0" />
    : (
        <span className="w-10 h-10 rounded-xl shrink-0 flex items-center justify-center" style={{ background: `linear-gradient(135deg,${tileOf(m)})` }}>
            {m.kind === 'pack' ? <Icons.Sparkles size={18} className="text-white/90" /> : <Icons.List size={18} className="text-white/90" />}
        </span>
    );

const Check: React.FC<{ on: boolean; busy: boolean }> = ({ on, busy }) => busy
    ? <span className="w-6 h-6 flex items-center justify-center shrink-0"><Icons.Loader2 size={16} className="animate-spin text-zinc-400" /></span>
    : on
        ? <span className="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center shrink-0"><Icons.Check size={14} strokeWidth={3.5} /></span>
        : <span className="w-6 h-6 rounded-full border-2 border-white/25 shrink-0" />;

const MembershipDrawer: React.FC = () => {
    const { setMembershipTarget } = useStoreSetters();
    const { membershipTarget } = useUIState();
    // Keeps showing what it showed while it slides away.
    const [target, setTarget] = useState<{ kind: 'lists' | 'packs'; user: User } | null>(null);
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [items, setItems] = useState<Membership[] | null>(null);
    const [loadError, setLoadError] = useState(false);
    const [busy, setBusy] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [newName, setNewName] = useState<string | null>(null);
    const sheetRef = useRef<HTMLDivElement>(null);
    const isOpen = !!membershipTarget;
    const close = () => setMembershipTarget(null);

    const load = (t: { kind: 'lists' | 'packs'; user: User }) => {
        setItems(null); setLoadError(false);
        (t.kind === 'lists' ? getMyListsFor(t.user.id) : getMyStarterPacksFor(t.user.id))
            .then(setItems).catch(() => setLoadError(true));
    };

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (membershipTarget) {
            setTarget(membershipTarget);
            setError(null); setBusy(null); setNewName(null);
            load(membershipTarget);
            setIsRendered(true);
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [membershipTarget]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, close);
    useBackOverlay('membership', isOpen, (open) => { if (!open) close(); });

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            close();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    });

    if (!isRendered || !target) return null;
    const { user } = target;
    const handle = user.handle.replace('@', '');
    const isPacks = target.kind === 'packs';
    const title = isPacks ? 'Add to starter packs' : 'Add to lists';

    const toggle = async (m: Membership) => {
        if (busy) return;
        setBusy(m.uri); setError(null);
        try {
            if (m.itemUri) {
                await removeFromList(m.itemUri);
                setItems(xs => xs!.map(x => x.uri === m.uri ? { ...x, itemUri: undefined, count: Math.max(0, x.count - 1) } : x));
            } else {
                const itemUri = await addToList(m.listUri, user.id);
                setItems(xs => xs!.map(x => x.uri === m.uri ? { ...x, itemUri, count: x.count + 1 } : x));
            }
        } catch {
            setError(m.itemUri ? `Couldn't take @${handle} out of “${m.name}”` : `Couldn't add @${handle} to “${m.name}”`);
        }
        setBusy(null);
    };

    const create = async () => {
        const name = newName?.trim();
        if (!name || busy) return;
        setBusy('new'); setError(null);
        try {
            if (isPacks) await createStarterPackWith(name, user.id);
            else { const list = await createList(name); await addToList(list.uri, user.id); }
            setNewName(null);
            load(target);
        } catch {
            setError(isPacks ? 'Couldn\'t create the starter pack' : 'Couldn\'t create the list');
        }
        setBusy(null);
    };

    const createRow = newName === null ? (
        <button onClick={() => setNewName('')} className="w-full flex items-center gap-3 px-3 py-2.5 active:bg-white/10" data-membership-new>
            <span className="w-10 h-10 rounded-xl border border-dashed border-white/25 flex items-center justify-center text-zinc-300 shrink-0"><Icons.Plus size={18} /></span>
            <span className="text-[13px] font-bold text-zinc-200">{isPacks ? 'New starter pack' : 'New list'}</span>
        </button>
    ) : (
        <form onSubmit={(e) => { e.preventDefault(); create(); }} className="flex items-center gap-2 px-3 py-2.5">
            <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value.slice(0, 64))}
                placeholder={isPacks ? 'Starter pack name' : 'List name'}
                aria-label={isPacks ? 'Starter pack name' : 'List name'}
                className="flex-1 min-w-0 h-9 px-3 rounded-xl bg-black/25 border border-white/10 text-[13px] text-white placeholder:text-zinc-500 outline-none focus:border-white/25"
            />
            <button type="button" onClick={() => setNewName(null)} className="h-8 px-3 rounded-full text-[12.5px] font-bold text-zinc-400">Cancel</button>
            <button type="submit" disabled={!newName.trim() || !!busy} className="h-8 px-4 rounded-full bg-white text-black text-[12.5px] font-bold disabled:opacity-40 flex items-center gap-1.5">
                {busy === 'new' && <Icons.Loader2 size={13} className="animate-spin" />}Create
            </button>
        </form>
    );

    let content: React.ReactNode;
    if (loadError) {
        content = (
            <div className="rounded-2xl bg-white/5 border border-white/5 px-5 py-6 text-center">
                <div className="text-[13px] font-bold">{isPacks ? 'Couldn\'t load your starter packs' : 'Couldn\'t load your lists'}</div>
                <button onClick={() => load(target)} className="mt-3 h-8 px-4 rounded-full bg-white/10 border border-white/15 text-[12.5px] font-bold">Try again</button>
            </div>
        );
    } else if (!items) {
        content = <div className="py-10 flex justify-center"><Icons.Loader2 size={22} className="animate-spin text-zinc-500" /></div>;
    } else if (!items.length && newName === null) {
        content = (
            <div className="rounded-2xl bg-white/5 border border-white/5 px-5 py-6 text-center" data-membership-empty>
                <div className="mx-auto w-12 h-12 rounded-2xl flex items-center justify-center mb-3" style={{ background: `linear-gradient(135deg,${isPacks ? '#ec4899,#8b5cf6' : '#3b82f6,#7c3aed'})` }}>
                    {isPacks ? <Icons.Sparkles size={22} /> : <Icons.List size={22} />}
                </div>
                <div className="text-[13px] font-bold">{isPacks ? 'You have no starter packs yet' : 'You have no lists yet'}</div>
                <div className="text-[11.5px] text-zinc-500 mt-1 leading-snug">
                    {isPacks ? 'A starter pack is a group of people you recommend, for new people to follow in one tap.' : 'A list groups people, to read their posts together or to share them.'}
                </div>
                <button onClick={() => setNewName('')} className="mt-4 h-8 px-4 rounded-full bg-white text-black text-[12.5px] font-bold inline-flex items-center gap-1">
                    <Icons.Plus size={13} strokeWidth={3} />{isPacks ? 'Create a starter pack' : 'Create a list'}
                </button>
            </div>
        );
    } else {
        content = (
            <>
                {items.length > 0 && (
                    <div className="rounded-2xl bg-white/5 border border-white/5 overflow-y-auto no-scrollbar max-h-[50vh]" role="group" aria-label={isPacks ? 'Your starter packs' : 'Your lists'}>
                        {items.map(m => (
                            <button
                                key={m.uri}
                                role="checkbox"
                                aria-checked={!!m.itemUri}
                                aria-label={m.name}
                                onClick={() => toggle(m)}
                                className="w-full flex items-center gap-3 px-3 py-2.5 border-b border-white/5 last:border-b-0 text-left active:bg-white/10"
                                data-membership-row
                            >
                                <Pic m={m} />
                                <span className="flex-1 min-w-0">
                                    <span className="block text-[13px] font-bold truncate">{m.name}</span>
                                    <span className="block text-[11px] text-zinc-500 truncate">{KIND_LABEL[m.kind]} · {people(m.count)}</span>
                                </span>
                                <Check on={!!m.itemUri} busy={busy === m.uri} />
                            </button>
                        ))}
                    </div>
                )}
                <div className="rounded-2xl bg-white/5 border border-white/5 overflow-hidden">{createRow}</div>
            </>
        );
    }

    return createPortal(
        <div className="sheet-place fixed inset-0 z-[940] flex items-end justify-center pointer-events-none">
            <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={close} />
            <div
                ref={sheetRef}
                role="dialog"
                aria-label={title}
                className={`sheet relative w-full md:max-w-md bg-[#0a0a0a]/80 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} flex flex-col max-h-[90vh] text-white`}
            >
                <div className="sheet-grip w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-2 pointer-events-none flex-shrink-0" />
                <div className="px-4 pb-[max(40px,calc(16px+var(--sab)))] desk:pb-[18px] pt-1 space-y-2 overflow-y-auto no-scrollbar">
                    <div className="flex items-center gap-3 px-1 pb-1">
                        {user.avatarUrl
                            ? <img src={user.avatarUrl} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
                            : <span className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-violet-600 shrink-0" />}
                        <div className="min-w-0">
                            <div className="text-[14px] font-black">{title}</div>
                            <div className="text-[11px] text-zinc-500 truncate">@{handle}</div>
                        </div>
                    </div>
                    {error && <div role="alert" className="px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 text-[12px]">{error}</div>}
                    {content}
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default MembershipDrawer;
