import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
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
import PhotoCropper from './PhotoCropper';
import SubDrawer, { Group } from '../composer/SubDrawer';
import { useBackOverlay } from '../../hooks/useBackState';
import { avatarOr, DEFAULT_AVATAR, isOwnPhoto } from '../../utils/defaultAvatar';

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
const ROW_STEP = 54;
/** The description grows with its text up to this many lines, then scrolls. */
const BIO_MAX_LINES = 6;
const BIO_LINE = 19;
/** A phone (a finger, not a mouse): it can take a photo with the camera. */
const canTakePhoto = () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;

/**
 * Edit Profile (owner 2026-12-20, design A "Compact", docs/history/design/edit-profile/options-1.png): the photo (a tap
 * changes it: choose, take or remove, then move and scale it in a circle — photo-1.png), the name, the description
 * and Bluesky's profile links — up to 10, each with an optional title, reordered by dragging the handle, removed with
 * the bin (profile-links/edit-1.png). The description is saved as it is written. As tall as what it holds.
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
    /** The photo: unchanged (undefined), a new one, or removed (null). Nothing is sent until Save. */
    const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null | undefined>(undefined);
    /** The cover (owner 2026-12-28), the same way. */
    const [cover, setCover] = useState<{ blob: Blob; url: string } | null | undefined>(undefined);
    const [isPhotoMenuOpen, setIsPhotoMenuOpen] = useState(false);
    /** Which of the two is being changed. */
    const [picking, setPicking] = useState<'photo' | 'cover'>('photo');
    const [cropFile, setCropFile] = useState<File | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const cameraRef = useRef<HTMLInputElement>(null);
    const bioRef = useRef<HTMLTextAreaElement>(null);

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
                setPhoto(undefined);
                setCover(undefined);
                setIsPhotoMenuOpen(false);
                setCropFile(null);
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
    useBackOverlay('editProfilePhotoMenu', isOpen && isPhotoMenuOpen, setIsPhotoMenuOpen, { transient: true });
    useBackOverlay('editProfileCrop', isOpen && !!cropFile, (open) => { if (!open) setCropFile(null); });

    // The description grows with what is written (no empty lines below a short one).
    useLayoutEffect(() => {
        const el = bioRef.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, BIO_MAX_LINES * BIO_LINE)}px`;
    }, [bio, isRendered]);

    const shownPhoto = photo ? photo.url : photo === null ? DEFAULT_AVATAR : avatarOr(user?.avatarUrl);
    const hasPhoto = photo ? true : photo === null ? false : isOwnPhoto(avatarOr(user?.avatarUrl));
    const shownCover = cover ? cover.url : cover === null ? undefined : user?.bannerUrl;
    const isCover = picking === 'cover';
    const openPictureMenu = (which: 'photo' | 'cover') => { setPicking(which); setIsPhotoMenuOpen(true); };
    const pickPhoto = (input: HTMLInputElement | null) => { setIsPhotoMenuOpen(false); input?.click(); };
    const onPhotoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) setCropFile(file);
    };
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
    // The row never leaves the Links section (owner 2026-12-21): from the first place to the last, no further.
    const onGripMove = (e: React.PointerEvent) => {
        if (!drag) return;
        const dy = Math.max(-drag.from * ROW_STEP, Math.min((links.length - 1 - drag.from) * ROW_STEP, e.clientY - drag.startY));
        setDrag({ ...drag, dy });
    };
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
            const refs = await saveProfile({ displayName: displayName.trim(), description, links, removed, avatar: photo === undefined ? undefined : photo ? photo.blob : null, banner: cover === undefined ? undefined : cover ? cover.blob : null });
            // Bluesky takes a moment to show the change: the profile shows it now (and is read again shortly).
            const profileLinks: ProfileLink[] = refs.map((r, i) => ({ ...r, url: links[i].url, title: links[i].title, icon: links[i].icon }));
            const avatarUrl = photo === undefined ? undefined : photo ? photo.url : DEFAULT_AVATAR;
            const patch = (old: User | null | undefined) => old ? { ...old, displayName: displayName.trim() || old.handle, description, profileLinks, ...(avatarUrl ? { avatarUrl } : {}), ...(cover === undefined ? {} : { bannerUrl: cover?.url }) } : old;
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
        <div ref={showForm} data-link-form className="rounded-2xl border border-blue-500/40 bg-blue-500/[.06] p-2.5 space-y-2">
            <div className="bg-white/5 border border-white/10 rounded-xl px-3 h-[42px] flex items-center gap-3 focus-within:border-blue-500/50">
                <Icons.Link size={16} className="text-gray-500 shrink-0" />
                <input autoFocus type="url" inputMode="url" aria-label="Link address" placeholder="https://" value={editing.url}
                    onChange={(e) => { setEditError(''); setEditing({ ...editing, url: e.target.value }); }}
                    onKeyDown={(e) => { if (e.key === 'Enter') finishEdit(); }}
                    className="bg-transparent text-sm text-white w-full focus:outline-none placeholder-gray-600" />
            </div>
            <div className="bg-white/5 border border-white/10 rounded-xl px-3 h-[42px] flex items-center gap-3 focus-within:border-blue-500/50">
                <Icons.Type size={16} className="text-gray-500 shrink-0" />
                <input type="text" aria-label="Link title" maxLength={40} placeholder={`Title (optional)${linkAddress(editing.url) ? `: ${linkLabel({ url: linkAddress(editing.url)! })}` : ''}`} value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    onKeyDown={(e) => { if (e.key === 'Enter') finishEdit(); }}
                    className="bg-transparent text-sm text-white w-full focus:outline-none placeholder-gray-600" />
            </div>
            {editError && <div className="text-[11.5px] font-bold text-red-400 px-1">{editError}</div>}
            <div className="flex gap-2">
                <button type="button" onClick={() => setEditing(null)} className="flex-1 h-[38px] rounded-xl bg-white/5 border border-white/10 text-[13px] font-bold text-zinc-300">Cancel</button>
                <button type="button" onClick={finishEdit} className="flex-1 h-[38px] rounded-xl bg-white text-black text-[13px] font-bold">{editing.key === 'new' ? 'Add' : 'Done'}</button>
            </div>
        </div>
    );

    if (!isRendered) return null;

    return (
        <div className="sheet-place absolute inset-0 z-[150] flex items-end justify-center pointer-events-none">
            {/* Backdrop */}
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />

            {/* Drawer */}
            <div
                ref={drawerRef}
                className={`sheet w-full md:max-w-md bg-[#0a0a0a]/80 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} ${keyboard ? 'pb-2 max-h-[calc(100%-12px)]' : 'pb-[calc(20px+env(safe-area-inset-bottom))] desk:pb-2.5 max-h-[calc(100%-70px)]'} flex flex-col relative`}
            >
                {/* Handle - Absolutely Positioned */}
                <div className="sheet-grip absolute top-2 left-1/2 -translate-x-1/2 w-10 h-1 bg-white/20 rounded-full pointer-events-none z-20" />

                {/* Header */}
                <div className="h-[52px] mt-1 flex justify-between items-center px-4 border-b border-white/5 flex-shrink-0 relative">
                    <button onClick={onClose} className="text-white/70 hover:text-white text-[15px] font-medium transition-colors z-10">Cancel</button>

                    <h3 className="absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 text-[13px] font-bold text-white uppercase tracking-wider">Edit Profile</h3>

                    <button
                        onClick={handleSave}
                        disabled={isSaving}
                        className="bg-white text-black hover:bg-gray-200 text-[14px] font-bold px-5 py-1.5 rounded-full transition-all shadow-[0_0_15px_rgba(255,255,255,0.3)] transform active:scale-95 z-10 disabled:opacity-50 flex flex-row items-center justify-center gap-1 min-w-[70px]"
                    >
                        {isSaving ? <Icons.Loader2 size={16} className="animate-spin text-black" /> : 'Save'}
                    </button>
                </div>

                {/* Content: scrolls when the links make it taller than the screen. */}
                <div ref={contentRef} onFocus={showFocused} data-edit-content className="px-4 pt-3 pb-1 flex flex-col gap-3 min-h-0 overflow-y-auto overscroll-contain no-scrollbar">

                    {/* The cover (a tap changes it), as wide as the drawer and with its real shape. */}
                    <button type="button" aria-label={shownCover ? 'Change cover' : 'Add a cover'} data-edit-cover onClick={() => openPictureMenu('cover')}
                        className={`relative shrink-0 w-full rounded-xl overflow-hidden border border-white/10 active:scale-[0.99] transition-transform ${shownCover ? 'aspect-[3/1]' : 'h-[64px] bg-white/5'}`}>
                        {shownCover
                            ? <><img src={shownCover} alt="" className="absolute inset-0 w-full h-full object-cover" />
                                <span className="absolute bottom-2 right-2 w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center text-white"><Icons.Camera size={12} strokeWidth={2.25} /></span></>
                            : <span className="flex items-center justify-center gap-2 text-[13px] font-bold text-zinc-300"><Icons.Image size={17} />Add a cover</span>}
                    </button>

                    {/* The photo (a tap changes it) beside the name; labels inside the boxes. */}
                    <div className="flex items-center gap-3">
                        <button type="button" aria-label="Change photo" data-edit-photo onClick={() => openPictureMenu('photo')} className="relative shrink-0 w-16 h-16 rounded-full active:scale-95 transition-transform">
                            <img src={shownPhoto} alt="" className="w-16 h-16 rounded-full object-cover border border-white/10" />
                            <span className="absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-blue-500 border-2 border-[#0a0a0a] flex items-center justify-center text-white">
                                <Icons.Camera size={12} strokeWidth={2.25} />
                            </span>
                        </button>
                        <label data-edit-field className="flex-1 min-w-0 block rounded-xl bg-white/5 border border-white/5 px-3 py-1.5 focus-within:border-blue-500/60 focus-within:bg-white/10 transition-colors">
                            <span className="block text-[9.5px] font-bold text-gray-500 uppercase tracking-wider">Display name</span>
                            <input
                                type="text"
                                aria-label="Display name"
                                value={displayName}
                                onChange={(e) => setDisplayName(e.target.value)}
                                className="bg-transparent text-[14px] font-bold text-white w-full focus:outline-none placeholder-gray-600"
                            />
                        </label>
                    </div>

                    <label data-edit-field className="block rounded-xl bg-white/5 border border-white/5 px-3 py-1.5 focus-within:border-blue-500/60 focus-within:bg-white/10 transition-colors">
                        <span className="block text-[9.5px] font-bold text-gray-500 uppercase tracking-wider">Description</span>
                        <textarea
                            ref={bioRef}
                            aria-label="Description"
                            value={bio}
                            onChange={(e) => setBio(e.target.value)}
                            rows={1}
                            placeholder="Tell people about yourself"
                            className="block bg-transparent text-[14px] leading-[19px] text-gray-100 w-full focus:outline-none placeholder-gray-600 resize-none no-scrollbar"
                        />
                    </label>

                    {/* 3. Links: Bluesky's profile links (owner 2026-12-20). */}
                    <div data-edit-links className="space-y-2">
                        <div className="flex items-center justify-between px-1 -mb-0.5">
                            <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Links ({links.length}/{MAX_PROFILE_LINKS})</label>
                            {links.length > 1 && <span className="text-[10px] font-bold text-gray-600">Drag to reorder</span>}
                        </div>
                        {links.map((row, index) => editing?.key === row.key ? (
                            <React.Fragment key={row.key}>{linkForm}</React.Fragment>
                        ) : (
                            <div
                                key={row.key}
                                data-edit-link={linkShortUrl(row.url)}
                                className={`flex items-center gap-1.5 ${drag?.key === row.key ? 'relative z-10' : 'transition-transform duration-200'}`}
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
                                    className="w-4 h-[46px] flex items-center justify-center text-gray-600 touch-none cursor-grab shrink-0"
                                >
                                    <Icons.GripVertical size={15} />
                                </button>
                                <button type="button" onClick={() => startEdit(row)} aria-label={`Edit ${linkLabel(row)}`} className="flex-1 min-w-0 bg-white/5 border border-white/5 rounded-xl px-2.5 h-[46px] flex items-center gap-2.5 text-left active:bg-white/10 transition-colors">
                                    <LinkIcon link={row} size={24} className="rounded-[6px]" />
                                    <div className="flex-1 min-w-0 leading-tight">
                                        <div className="text-[13px] font-bold text-white truncate">{linkLabel(row)}</div>
                                        <div className="text-[11px] text-gray-500 truncate">{linkShortUrl(row.url)}</div>
                                    </div>
                                    <Icons.Pencil size={14} className="text-gray-500 shrink-0" />
                                </button>
                                <button type="button" onClick={() => remove(row)} aria-label={`Remove ${linkLabel(row)}`} className="w-[40px] h-[46px] rounded-xl bg-white/5 border border-white/5 flex items-center justify-center text-gray-500 hover:bg-red-500/20 hover:border-red-500/30 hover:text-red-500 transition-colors shrink-0">
                                    <Icons.Trash size={16} />
                                </button>
                            </div>
                        ))}
                        {editing?.key === 'new' ? linkForm : links.length < MAX_PROFILE_LINKS && (
                            <button type="button" onClick={() => startEdit()} className="w-full h-[42px] rounded-xl bg-blue-500/10 hover:bg-blue-500/20 border border-blue-500/30 flex items-center justify-center gap-2 text-blue-400 text-[13px] font-bold transition-colors">
                                <Icons.Plus size={17} />Add link
                            </button>
                        )}
                    </div>
                    {saveError && <div role="alert" className="text-[12px] font-bold text-red-400 text-center">{saveError}</div>}
                </div>
            </div>

            <input ref={fileRef} type="file" accept="image/*" data-photo-file onChange={onPhotoFile} className="hidden" />
            <input ref={cameraRef} type="file" accept="image/*" capture={isCover ? 'environment' : 'user'} onChange={onPhotoFile} className="hidden" />

            {/* A tap on the photo or the cover: choose one, take one (on a phone) or remove it. */}
            <SubDrawer id="editProfilePhoto" isOpen={isOpen && isPhotoMenuOpen} onClose={() => setIsPhotoMenuOpen(false)} title={isCover ? 'Cover' : 'Profile photo'}>
                <div data-photo-menu className="px-4 pt-2 pb-[env(safe-area-inset-bottom)]">
                    <Group>
                        <button type="button" onClick={() => pickPhoto(fileRef.current)} className="w-full h-[50px] px-4 flex items-center gap-3 text-[14px] font-bold text-white active:bg-white/10 transition-colors"><Icons.Image size={18} />Choose a photo</button>
                        {canTakePhoto() && <button type="button" onClick={() => pickPhoto(cameraRef.current)} className="w-full h-[50px] px-4 flex items-center gap-3 text-[14px] font-bold text-white active:bg-white/10 transition-colors"><Icons.Camera size={18} />Take a photo</button>}
                        {(isCover ? !!shownCover : hasPhoto) && <button type="button" onClick={() => { (isCover ? setCover : setPhoto)(null); setIsPhotoMenuOpen(false); }} className="w-full h-[50px] px-4 flex items-center gap-3 text-[14px] font-bold text-red-400 active:bg-white/10 transition-colors"><Icons.Trash size={18} />{isCover ? 'Remove cover' : 'Remove photo'}</button>}
                    </Group>
                </div>
            </SubDrawer>

            {cropFile && <PhotoCropper file={cropFile} shape={picking} onCancel={() => setCropFile(null)} onUse={(blob, url) => { (isCover ? setCover : setPhoto)({ blob, url }); setCropFile(null); }} />}
        </div>
    );
};

export default EditProfileDrawer;
