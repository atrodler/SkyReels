import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { Icons } from '../../constants';
import type { ProfileLink, User } from '../../types';
import { getProfile, linkAddress, MAX_PROFILE_LINKS, saveProfile, type EditedLink } from '../../services/atp';
import { queryKeys } from '../../hooks/useQueries';
import { linkLabel, linkShortUrl } from '../../utils/profileLinks';
import { LinkIcon } from './ProfileLinkParts';

interface EditProfileDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    user?: User | null;
    onProfileUpdated?: () => void;
}

/** A link in the list: what is saved plus the icon to show (kept only while its address doesn't change). */
type Row = EditedLink & { key: string; icon?: string };
const rowsOf = (links: ProfileLink[] | undefined): Row[] => (links ?? []).map((l) => ({ key: l.uri, uri: l.uri, cid: l.cid, url: l.url, title: l.title, savedUrl: l.url, savedTitle: l.title, icon: l.icon }));
/** One row's height plus the gap, for dragging to reorder. */
const ROW_STEP = 62;

/**
 * Edit Profile (owner 2026-12-20, docs/history/design/profile-links/edit-1.png): name, description and Bluesky's profile
 * links — up to 10, each with an optional title, reordered by dragging the handle, removed with the bin. The
 * description is saved as it is written (the links are no longer added to it).
 */
const EditProfileDrawer: React.FC<EditProfileDrawerProps> = ({ isOpen, onClose, user, onProfileUpdated }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState('');
    const queryClient = useQueryClient();

    const [displayName, setDisplayName] = useState('');
    const [bio, setBio] = useState('');
    const [links, setLinks] = useState<Row[]>([]);
    const [removed, setRemoved] = useState<string[]>([]);
    const linksTouched = useRef(false);
    /** The link being added (`key` 'new') or changed: its fields. */
    const [editing, setEditing] = useState<{ key: string; url: string; title: string } | null>(null);
    const [editError, setEditError] = useState('');
    const [drag, setDrag] = useState<{ key: string; from: number; dy: number; startY: number } | null>(null);

    const drawerRef = useRef(null);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            if (user) {
                setDisplayName(user.displayName || '');
                // The description as it is (owner 2026-12-14): its links, line breaks and all.
                setBio(user.description || '');
                setLinks(rowsOf(user.profileLinks));
                setRemoved([]);
                setEditing(null);
                setSaveError('');
                linksTouched.current = false;
                // The links as Bluesky has them now (they may have been changed in another app).
                const id = user.id;
                getProfile(id).then((fresh) => { if (fresh?.profileLinks && !linksTouched.current) setLinks(rowsOf(fresh.profileLinks)); }).catch(() => { });
            }
            setIsRendered(true);
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered, onClose);
    // The keyboard (owner 2026-12-20): the app shrinks to the visible part (useKeyboardFrame in App.tsx), the drawer
    // grows to fill it and its fields scroll inside it, so the page never scrolls and the field stays above the keys.
    const keyboard = useKeyboardInset(isOpen) > 0;
    const contentRef = useRef<HTMLDivElement>(null);
    const showFocused = useCallback(() => {
        requestAnimationFrame(() => {
            const el = document.activeElement as HTMLElement | null;
            if (!el || !contentRef.current?.contains(el)) return;
            (el.closest('[data-link-form], [data-edit-field]') ?? el).scrollIntoView({ block: 'nearest' });
        });
    }, []);
    useEffect(() => {
        if (!keyboard) return;
        showFocused();
        const vv = window.visualViewport;
        vv?.addEventListener('resize', showFocused);
        return () => vv?.removeEventListener('resize', showFocused);
    }, [keyboard, showFocused]);

    const change = (next: Row[]) => { linksTouched.current = true; setLinks(next); };
    const startEdit = (row?: Row) => { setEditError(''); setEditing(row ? { key: row.key, url: row.url, title: row.title ?? '' } : { key: 'new', url: '', title: '' }); };
    const finishEdit = () => {
        if (!editing) return;
        const url = linkAddress(editing.url);
        if (!url) { setEditError('Enter a web address, like example.com'); return; }
        const title = editing.title.trim().slice(0, 40) || undefined;
        if (editing.key === 'new') change([...links, { key: `new-${Date.now()}`, url, title }]);
        else change(links.map((l) => l.key === editing.key ? { ...l, url, title, icon: url === l.savedUrl ? l.icon : undefined } : l));
        setEditing(null);
    };
    const remove = (row: Row) => {
        change(links.filter((l) => l.key !== row.key));
        if (row.uri) setRemoved((r) => [...r, row.uri!]);
        if (editing?.key === row.key) setEditing(null);
    };

    // Dragging a handle moves that link up or down the list (owner: "drag to reorder").
    const onGripDown = (e: React.PointerEvent, row: Row, index: number) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        setDrag({ key: row.key, from: index, dy: 0, startY: e.clientY });
    };
    const onGripMove = (e: React.PointerEvent) => { if (drag) setDrag({ ...drag, dy: e.clientY - drag.startY }); };
    const onGripUp = () => {
        if (!drag) return;
        const to = Math.max(0, Math.min(links.length - 1, drag.from + Math.round(drag.dy / ROW_STEP)));
        if (to !== drag.from) { const next = [...links]; const [moved] = next.splice(drag.from, 1); next.splice(to, 0, moved); change(next); }
        setDrag(null);
    };
    const dragTarget = drag ? Math.max(0, Math.min(links.length - 1, drag.from + Math.round(drag.dy / ROW_STEP))) : -1;
    const shiftOf = (i: number) => {
        if (!drag || i === drag.from) return 0;
        if (drag.from < dragTarget && i > drag.from && i <= dragTarget) return -ROW_STEP;
        if (drag.from > dragTarget && i < drag.from && i >= dragTarget) return ROW_STEP;
        return 0;
    };

    const handleSave = async () => {
        if (isSaving || !user) return;
        if (editing) { finishEdit(); return; }
        setIsSaving(true);
        setSaveError('');
        try {
            const description = bio.trim();
            const refs = await saveProfile({ displayName: displayName.trim(), description, links, removed });
            // Bluesky takes a moment to show the change: the profile shows it now (and is read again shortly).
            const profileLinks: ProfileLink[] = refs.map((r, i) => ({ ...r, url: links[i].url, title: links[i].title, icon: links[i].icon }));
            const patch = (old: User | null | undefined) => old ? { ...old, displayName: displayName.trim() || old.handle, description, profileLinks } : old;
            for (const key of [user.handle, user.id]) if (key) queryClient.setQueryData(queryKeys.profile(key), patch);
            setTimeout(() => queryClient.invalidateQueries({ queryKey: ['profile'] }), 4000);
            onProfileUpdated?.();
            onClose();
        } catch {
            setSaveError("Couldn't save your profile. Try again.");
        } finally {
            setIsSaving(false);
        }
    };

    // The form comes into sight when it opens (at the end of a long list it would be under the edge).
    const showForm = useCallback((el: HTMLDivElement | null) => { if (el) requestAnimationFrame(() => el.scrollIntoView({ block: 'nearest' })); }, []);
    // Adding or changing one link: its address, then an optional title (empty: the site's name).
    const linkForm = editing && (
        <div ref={showForm} data-link-form className="rounded-2xl border border-blue-500/40 bg-blue-500/[.06] p-3 space-y-2">
            <div className="bg-white/5 border border-white/10 rounded-xl px-3 h-[48px] flex items-center gap-3 focus-within:border-blue-500/50">
                <Icons.Link size={16} className="text-gray-500 shrink-0" />
                <input autoFocus type="url" inputMode="url" aria-label="Link address" placeholder="https://" value={editing.url}
                    onChange={(e) => { setEditError(''); setEditing({ ...editing, url: e.target.value }); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') finishEdit(); }}
                    className="bg-transparent text-sm text-white w-full focus:outline-none placeholder-gray-600" />
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl px-3 h-[48px] flex items-center gap-3 focus-within:border-blue-500/50">
                <Icons.Type size={16} className="text-gray-500 shrink-0" />
                <input type="text" aria-label="Link title" maxLength={40} placeholder={`Title (optional)${linkAddress(editing.url) ? `: ${linkLabel({ url: linkAddress(editing.url)! })}` : ''}`} value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    onKeyDown={(e) => { if (e.key === 'Enter') finishEdit(); }}
                    className="bg-transparent text-sm text-white w-full focus:outline-none placeholder-gray-600" />
            </div>
            {editError && <div className="text-[11.5px] font-bold text-red-400 px-1">{editError}</div>}
            <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(null)} className="flex-1 h-[40px] rounded-xl bg-white/5 border border-white/10 text-[13px] font-bold text-zinc-300">Cancel</button>
                <button type="button" onClick={finishEdit} className="flex-1 h-[40px] rounded-xl bg-white text-black text-[13px] font-bold">{editing.key === 'new' ? 'Add' : 'Done'}</button>
            </div>
        </div>
    );

    if (!isRendered) return null;

    return (
        <div className="absolute inset-0 z-[150] flex items-end justify-center pointer-events-none">
            {/* Backdrop */}
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />

            {/* Drawer */}
            <div
                ref={drawerRef}
                className={`w-full md:max-w-md bg-[#0a0a0a]/80 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} ${keyboard ? 'pb-2 max-h-[calc(100%-12px)]' : 'pb-8 max-h-[calc(100%-70px)]'} flex flex-col relative`}
            >
                {/* ... Content ... */}
                {/* Handle - Absolutely Positioned */}
                <div className="absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 bg-white/20 rounded-full pointer-events-none z-20" />

                {/* Header */}
                <div className="h-[60px] flex justify-between items-center px-5 border-b border-white/5 flex-shrink-0 relative">
                    <button onClick={onClose} className="text-white/70 hover:text-white text-[15px] font-medium transition-colors z-10">Cancel</button>

                    <h3 className="absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 text-sm font-bold text-white uppercase tracking-wider">Edit Profile</h3>

                    <button
                        onClick={handleSave}
                        disabled={isSaving}
                        className="bg-white text-black hover:bg-gray-200 text-[14px] font-bold px-5 py-1.5 rounded-full transition-all shadow-[0_0_15px_rgba(255,255,255,0.3)] transform active:scale-95 z-10 disabled:opacity-50 flex flex-row items-center justify-center gap-1 min-w-[70px]"
                    >
                        {isSaving ? <Icons.Loader2 size={16} className="animate-spin text-black" /> : 'Save'}
                    </button>
                </div>

                {/* Content: scrolls when the links make it taller than the screen. */}
                <div ref={contentRef} onFocus={showFocused} data-edit-content className="p-6 flex flex-col gap-5 min-h-0 overflow-y-auto overscroll-contain no-scrollbar">

                    {/* 1. Integrated Avatar & Name Row */}
                    <div className="flex items-start gap-5">
                        {/* Left: Avatar */}
                        <div className="flex flex-col items-center gap-2 pt-1">
                            <div className="relative group cursor-pointer">
                                <div className="w-20 h-20 rounded-full p-[2px] bg-gradient-to-tr from-white/20 to-white/5 border border-white/10">
                                    <img src={user?.avatarUrl || undefined} className="w-full h-full rounded-full object-cover opacity-100 group-hover:opacity-80 transition-opacity" alt="Current Avatar" />
                                </div>
                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                    <div className="bg-black/40 backdrop-blur-md p-1.5 rounded-full border border-white/20 opacity-0 group-hover:opacity-100 transition-opacity transform scale-90 group-hover:scale-100 duration-200">
                                        <Icons.Image size={16} className="text-white" />
                                    </div>
                                </div>
                            </div>
                            <button className="text-[10px] font-bold text-blue-400 hover:text-blue-300 transition-colors">Edit photo</button>
                        </div>

                        {/* Right: Display Name Input */}
                        <div data-edit-field className="flex-1 space-y-1.5 pt-0.5">
                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Display Name</label>
                            <div className="bg-white/5 border border-white/5 rounded-xl px-4 py-3 focus-within:border-blue-500/50 focus-within:bg-white/10 transition-colors flex items-center gap-3 h-[50px]">
                                <Icons.User size={16} className="text-gray-500 flex-shrink-0" />
                                <input
                                    type="text"
                                    value={displayName}
                                    onChange={(e) => setDisplayName(e.target.value)}
                                    className="bg-transparent text-sm font-bold text-white w-full focus:outline-none placeholder-gray-600"
                                />
                            </div>
                        </div>
                    </div>

                    {/* 2. Description (Bio) */}
                    <div data-edit-field className="space-y-1.5">
                        <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Description</label>
                        <div className="bg-white/5 border border-white/5 rounded-xl px-4 py-3 focus-within:border-blue-500/50 focus-within:bg-white/10 transition-colors flex items-start gap-3">
                            <Icons.Edit size={16} className="text-gray-500 mt-0.5 flex-shrink-0" />
                            <textarea
                                value={bio}
                                onChange={(e) => setBio(e.target.value)}
                                rows={3}
                                className="bg-transparent text-sm text-gray-200 w-full focus:outline-none placeholder-gray-600 resize-none leading-relaxed"
                            />
                        </div>
                    </div>

                    {/* 3. Links: Bluesky's profile links (owner 2026-12-20). */}
                    <div data-edit-links className="space-y-2">
                        <div className="flex items-center justify-between">
                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider ml-1">Links ({links.length}/{MAX_PROFILE_LINKS})</label>
                            {links.length > 1 && <span className="text-[10px] font-bold text-gray-600">Drag to reorder</span>}
                        </div>
                        {links.map((row, index) => editing?.key === row.key ? (
                            <React.Fragment key={row.key}>{linkForm}</React.Fragment>
                        ) : (
                            <div
                                key={row.key}
                                data-edit-link={linkShortUrl(row.url)}
                                className={`flex items-center gap-2 ${drag?.key === row.key ? 'relative z-10' : 'transition-transform duration-200'}`}
                                style={{ transform: `translateY(${drag?.key === row.key ? drag.dy : shiftOf(index)}px)` }}
                            >
                                <button
                                    type="button"
                                    aria-label={`Move ${linkLabel(row)}`}
                                    data-no-sheet-drag
                                    onPointerDown={(e) => onGripDown(e, row, index)}
                                    onPointerMove={onGripMove}
                                    onPointerUp={onGripUp}
                                    onPointerCancel={onGripUp}
                                    className="w-5 h-[54px] flex items-center justify-center text-gray-600 touch-none cursor-grab shrink-0"
                                >
                                    <Icons.GripVertical size={16} />
                                </button>
                                <button type="button" onClick={() => startEdit(row)} aria-label={`Edit ${linkLabel(row)}`} className="flex-1 min-w-0 bg-white/5 border border-white/5 rounded-xl px-3 h-[54px] flex items-center gap-3 text-left active:bg-white/10 transition-colors">
                                    <LinkIcon link={row} size={26} className="rounded-[7px]" />
                                    <div className="flex-1 min-w-0">
                                        <div className="text-[13.5px] font-bold text-white truncate">{linkLabel(row)}</div>
                                        <div className="text-[11px] text-gray-500 truncate">{linkShortUrl(row.url)}</div>
                                    </div>
                                    <Icons.Pencil size={15} className="text-gray-500 shrink-0" />
                                </button>
                                <button type="button" onClick={() => remove(row)} aria-label={`Remove ${linkLabel(row)}`} className="w-[44px] h-[54px] rounded-xl bg-white/5 border border-white/5 flex items-center justify-center text-gray-500 hover:bg-red-500/20 hover:border-red-500/30 hover:text-red-500 transition-colors shrink-0">
                                    <Icons.Trash size={17} />
                                </button>
                            </div>
                        ))}
                        {editing?.key === 'new' ? linkForm : links.length < MAX_PROFILE_LINKS && (
                            <button type="button" onClick={() => startEdit()} className="w-full h-[50px] rounded-xl bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 flex items-center justify-center gap-2 text-blue-400 text-[13.5px] font-bold transition-colors">
                                <Icons.Plus size={18} />Add link
                            </button>
                        )}
                    </div>
                    {saveError && <div role="alert" className="text-[12px] font-bold text-red-400 text-center">{saveError}</div>}
                </div>
            </div>
        </div>
    );
};

export default EditProfileDrawer;
