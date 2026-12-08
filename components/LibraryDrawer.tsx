import React, { useState, useEffect, useRef, useLayoutEffect, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useOpeningSlide } from '../hooks/useOpeningSlide';
import { useSheetDrag } from '../hooks/useSheetDrag';
import { useBackState } from '../hooks/useBackState';
import { Icons } from '../constants';
import type { Post, User } from '../types';
import {
    agent, getBookmarks, deleteBookmark, getLikedPosts, unlikePost, getMyLists, getSavedLists, unsaveList,
    createList, deleteList, getListPage, getPostByUri, type LibraryList,
} from '../services/atp';
import { updatePostInCache } from '../utils/cacheUtils';
import {
    getHistory, removeFromHistory, clearHistory, isHistoryOn, setHistoryOn, HISTORY_EVENT, HISTORY_MAX, type HistoryEntry,
} from '../utils/viewHistory';

/*
 * Library (owner 2026-12-08, docs/design/library/options-1.png): one glass sheet like Settings.
 * Top: manage (left) · Saved / Likes / Lists / History (middle; only the active one named, the white
 * pill slides) · close (right). Saved and Likes are "A · Tiles" (a 3-column grid of rounded tiles,
 * text posts as small glass cards); Lists are Settings-style rows (mine + the ones I saved); History is
 * "B · Rows" grouped by day, kept only on this device (utils/viewHistory.ts).
 * Manage removes something different in each tab and says so: Saved → only my bookmark goes; Likes →
 * unlike; Lists → my own list is deleted from my profile (asks first), a saved one is just un-saved;
 * History → only from this device, or all of it (asks first).
 */

export type LibraryTab = 'Saved' | 'Likes' | 'Lists' | 'History';
const TABS: { id: LibraryTab; icon: any }[] = [
    { id: 'Saved', icon: Icons.Bookmark },
    { id: 'Likes', icon: Icons.Heart },
    { id: 'Lists', icon: Icons.List },
    { id: 'History', icon: Icons.History },
];

interface LibraryDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    initialTab?: string;
    /** Changes every time the Library is opened from the menu (not when back reopens it). */
    openId?: number;
    onOpenPost?: (post: Post) => void;
    onUserClick?: (user: User) => void;
    /** Posts taken out of Saved here (the post menu shows them unsaved). */
    onBookmarksRemoved?: (uris: string[]) => void;
}

type Filter = 'All' | 'Photos' | 'Videos' | 'Text';
const FILTERS: Filter[] = ['All', 'Photos', 'Videos', 'Text'];
const hasMedia = (p: Post) => !!(p.videoUrl || p.thumbUrl || p.imageUrl);
const matches = (p: Post, f: Filter) => f === 'All' || (f === 'Videos' ? !!p.videoUrl : f === 'Photos' ? !p.videoUrl && hasMedia(p) : !hasMedia(p));

interface PostsState { posts: Post[]; cursor?: string; status: 'idle' | 'loading' | 'more' | 'error' | 'done' }
const EMPTY: PostsState = { posts: [], status: 'idle' };

/** The tab and its scroll as they were, for when back reopens the Library. */
let remembered: { openId?: number; tab: LibraryTab } = { tab: 'Saved' };

// ---- Header ------------------------------------------------------------------------------------

const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const ICON_W = 36;

/** Icons in a glass capsule; the active one named, on a white pill that slides (like the profile tabs). */
const LibraryTabs: React.FC<{ active: LibraryTab; onChange: (t: LibraryTab) => void }> = ({ active, onChange }) => {
    const copies = useRef<HTMLDivElement>(null);
    const [widths, setWidths] = useState<Record<string, number> | null>(null);
    useLayoutEffect(() => {
        const measure = () => {
            const w: Record<string, number> = {};
            copies.current?.querySelectorAll<HTMLElement>('[data-copy]').forEach(el => { w[el.dataset.copy!] = el.offsetWidth; });
            setWidths(w);
        };
        measure();
        (document as any).fonts?.ready?.then(measure);
    }, []);
    const index = TABS.findIndex(t => t.id === active);
    const activeW = widths?.[active] ?? 90;
    const move = `380ms ${EASE}`;
    return (
        <div role="tablist" aria-label="Library" className="relative flex items-center p-1 rounded-full bg-white/5 border border-white/10">
            {widths && (
                <div aria-hidden className="absolute top-1 left-1 h-8 rounded-full bg-white" style={{ width: activeW, transform: `translateX(${index * ICON_W}px)`, transition: `transform ${move}, width ${move}` }} />
            )}
            {TABS.map(tab => {
                const isActive = tab.id === active;
                return (
                    <button
                        key={tab.id}
                        role="tab"
                        aria-selected={isActive}
                        aria-label={tab.id}
                        onClick={() => onChange(tab.id)}
                        className={`relative h-8 flex items-center justify-center overflow-hidden rounded-full text-[12.5px] font-bold whitespace-nowrap ${isActive ? 'text-black' : 'text-zinc-500 hover:text-white'}`}
                        style={{ width: isActive ? activeW : ICON_W, transition: `width ${move}, color 200ms ease-out` }}
                    >
                        <tab.icon size={isActive ? 15 : 17} strokeWidth={isActive ? 2.5 : 2} className="flex-shrink-0" />
                        <span aria-hidden={!isActive} className="overflow-hidden" style={{ maxWidth: isActive ? 80 : 0, marginLeft: isActive ? 6 : 0, opacity: isActive ? 1 : 0, transition: `max-width ${move}, margin-left ${move}, opacity ${isActive ? '380ms' : '120ms'} ease-out` }}>{tab.id}</span>
                    </button>
                );
            })}
            <div ref={copies} aria-hidden className="absolute left-0 top-0 flex invisible pointer-events-none">
                {TABS.map(tab => (
                    <div key={tab.id} data-copy={tab.id} className="flex-none h-8 px-3 flex items-center gap-1.5 text-[12.5px] font-bold whitespace-nowrap"><tab.icon size={15} strokeWidth={2.5} /><span>{tab.id}</span></div>
                ))}
            </div>
        </div>
    );
};

const RoundButton: React.FC<{ label: string; onClick: () => void; children: React.ReactNode }> = ({ label, onClick, children }) => (
    <button onClick={onClick} aria-label={label} className="w-9 h-9 flex-shrink-0 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white active:scale-90 transition-all">{children}</button>
);
const PillButton: React.FC<{ onClick: () => void; filled?: boolean; children: React.ReactNode; label?: string }> = ({ onClick, filled, children, label }) => (
    <button onClick={onClick} aria-label={label} className={`h-8 px-3.5 rounded-full text-[12px] font-bold flex-shrink-0 active:scale-95 transition-all ${filled ? 'bg-white text-black' : 'bg-white/10 text-white'}`}>{children}</button>
);

// ---- Pieces --------------------------------------------------------------------------------------

const Check: React.FC<{ on: boolean }> = ({ on }) => (
    <span className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full border-2 flex items-center justify-center ${on ? 'bg-blue-500 border-blue-500' : 'border-white/80 bg-black/30'}`}>
        {on && <Icons.Check size={11} strokeWidth={4} className="text-white" />}
    </span>
);

const Avatar: React.FC<{ src?: string; size: number }> = ({ src, size }) => (
    <img src={src} alt="" className="rounded-full object-cover bg-zinc-800 flex-shrink-0" style={{ width: size, height: size }} />
);

/** A post as a tile: its picture, or (text only) its first lines on glass. */
const Tile: React.FC<{ post: Post; manage: boolean; selected: boolean; onClick: () => void }> = ({ post, manage, selected, onClick }) => {
    const media = post.thumbUrl || post.imageUrl;
    const first = (post.author.displayName || post.author.handle || '').split(' ')[0];
    return (
        <button
            onClick={onClick}
            data-library-tile={post.uri}
            aria-label={`${post.author.displayName || post.author.handle}: ${post.text.slice(0, 60)}`}
            aria-pressed={manage ? selected : undefined}
            className="relative rounded-xl overflow-hidden text-left active:scale-[0.97] transition-transform"
            style={{ aspectRatio: '3 / 4' }}
        >
            {media ? (
                <>
                    <img src={media} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover bg-zinc-900" />
                    <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/60 to-transparent" />
                    {post.videoUrl && <span className="absolute top-1.5 left-1.5 text-white drop-shadow"><Icons.Play size={11} strokeWidth={3} fill="currentColor" /></span>}
                    <span className="absolute bottom-1 left-1.5 right-1.5 flex items-center gap-1 text-[9px] font-bold text-white drop-shadow truncate"><Avatar src={post.author.avatarUrl} size={12} />{first}</span>
                </>
            ) : (
                <div className="absolute inset-0 bg-white/[0.07] border border-white/5 rounded-xl p-2 flex flex-col">
                    <span className="flex items-center gap-1 mb-1 min-w-0"><Avatar src={post.author.avatarUrl} size={14} /><span className="text-[8.5px] font-bold text-zinc-400 truncate">{first}</span></span>
                    <span className="text-[9.5px] leading-snug text-zinc-200 font-medium line-clamp-5 break-words">{post.text}</span>
                </div>
            )}
            {manage && <Check on={selected} />}
            {manage && selected && <span className="absolute inset-0 bg-blue-500/15 ring-2 ring-inset ring-blue-500 rounded-xl" />}
        </button>
    );
};

const Label: React.FC<{ children: React.ReactNode; right?: React.ReactNode }> = ({ children, right }) => (
    <div className="flex items-center justify-between px-1 pt-1"><span className="text-[10px] font-black uppercase tracking-widest text-zinc-500">{children}</span>{right}</div>
);

const Card: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="rounded-xl bg-white/5 border border-white/5 overflow-hidden divide-y divide-white/5">{children}</div>
);

const Empty: React.FC<{ icon: any; title: string; text: string }> = ({ icon: Icon, title, text }) => (
    <div className="flex flex-col items-center text-center px-8 pt-16 pb-10">
        <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-400 mb-3"><Icon size={20} /></div>
        <div className="text-[14px] font-bold text-white">{title}</div>
        <div className="text-[12px] text-zinc-500 mt-1 leading-snug max-w-[240px]">{text}</div>
    </div>
);

const Retry: React.FC<{ onRetry: () => void }> = ({ onRetry }) => (
    <button onClick={onRetry} className="w-full py-10 text-center text-[13px] text-zinc-400">Couldn't load. <span className="font-bold text-white">Try again</span></button>
);

const Spinner = () => <div className="py-8 flex justify-center"><Icons.Loader2 size={20} className="animate-spin text-zinc-500" /></div>;

const ListIcon: React.FC<{ list: LibraryList }> = ({ list }) => list.avatar
    ? <img src={list.avatar} alt="" className="w-9 h-9 rounded-xl object-cover flex-shrink-0 bg-zinc-800" />
    : <div className={`w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center ${list.purpose === 'mod' ? 'bg-red-500/15 text-red-300' : 'bg-blue-500/15 text-blue-300'}`}>{list.purpose === 'mod' ? <Icons.ShieldBan size={16} /> : <Icons.Users size={16} />}</div>;

const listKind = (l: LibraryList) => l.purpose === 'mod' ? 'Moderation list' : l.purpose === 'reference' ? 'Starter pack list' : 'Curated list';

const ListRow: React.FC<{ list: LibraryList; mine: boolean; manage: boolean; onOpen: () => void; onRemove: () => void }> = ({ list, mine, manage, onOpen, onRemove }) => (
    <div data-library-list={list.name} className="flex items-center gap-2.5 px-2.5 h-[54px]">
        {manage && (
            <button onClick={onRemove} aria-label={mine ? `Delete ${list.name}` : `Stop saving ${list.name}`} className="w-6 h-6 rounded-full bg-red-500 flex items-center justify-center flex-shrink-0 active:scale-90 transition-transform">
                <Icons.Minus size={13} strokeWidth={4} className="text-white" />
            </button>
        )}
        <button onClick={manage ? undefined : onOpen} className="flex-1 min-w-0 flex items-center gap-2.5 text-left">
            <ListIcon list={list} />
            <span className="flex-1 min-w-0">
                <span className="block text-[12.5px] font-bold text-white truncate">{list.name}</span>
                <span className="block text-[10px] text-zinc-500 truncate">{listKind(list)} · {list.count} {list.count === 1 ? 'person' : 'people'}{mine ? '' : ` · by @${list.creatorHandle}`}{list.pinned ? ' · Pinned' : ''}</span>
            </span>
            {!manage && <Icons.ChevronRight size={14} className="text-white/30 flex-shrink-0" />}
        </button>
    </div>
);

const dayLabel = (t: number) => {
    const d = new Date(t), today = new Date();
    const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((start(today) - start(d)) / 86_400_000);
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    if (days < 7) return d.toLocaleDateString(undefined, { weekday: 'long' });
    return d.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
};
const timeOf = (t: number) => new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

const HistoryRow: React.FC<{ entry: HistoryEntry; manage: boolean; selected: boolean; onClick: () => void }> = ({ entry, manage, selected, onClick }) => (
    <button onClick={onClick} data-history-row={entry.uri} aria-pressed={manage ? selected : undefined} className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left active:bg-white/5 transition-colors">
        {manage && (
            <span className={`w-5 h-5 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${selected ? 'bg-blue-500 border-blue-500' : 'border-white/40'}`}>
                {selected && <Icons.Check size={11} strokeWidth={4} className="text-white" />}
            </span>
        )}
        {entry.thumb
            ? <span className="relative w-11 h-14 rounded-lg overflow-hidden flex-shrink-0 bg-zinc-900">
                <img src={entry.thumb} alt="" loading="lazy" className="w-full h-full object-cover" />
                {entry.isVideo && <span className="absolute top-1 left-1 text-white drop-shadow"><Icons.Play size={9} strokeWidth={3} fill="currentColor" /></span>}
              </span>
            : <span className="w-11 h-14 rounded-lg flex-shrink-0 bg-white/[0.07] flex items-center justify-center text-zinc-500"><Icons.TextAlignStart size={16} /></span>}
        <span className="flex-1 min-w-0">
            <span className="flex items-center gap-1.5 min-w-0"><Avatar src={entry.authorAvatar} size={14} /><span className="text-[11.5px] font-bold text-white truncate">{entry.authorName}</span></span>
            {entry.text && <span className="block text-[11px] text-zinc-300 leading-snug mt-0.5 line-clamp-2 break-words">{entry.text}</span>}
            <span className="block text-[9.5px] text-zinc-500 mt-0.5">Seen at {timeOf(entry.seenAt)}</span>
        </span>
    </button>
);

const Toggle: React.FC<{ on: boolean }> = ({ on }) => (
    <span className={`w-9 h-[22px] rounded-full relative flex-shrink-0 transition-colors ${on ? 'bg-blue-500' : 'bg-white/15'}`}>
        <span className={`absolute top-[3px] w-4 h-4 rounded-full bg-white transition-all ${on ? 'left-[17px]' : 'left-[3px]'}`} />
    </span>
);

/** A question over the sheet (delete a list, clear the history). */
const Confirm: React.FC<{ title: string; text: string; action: string; onYes: () => void; onNo: () => void }> = ({ title, text, action, onYes, onNo }) => (
    <div className="absolute inset-0 z-40 flex items-end" data-no-sheet-drag>
        <div className="absolute inset-0 bg-black/55 backdrop-blur-[3px] animate-fade-in" onClick={onNo} />
        <div role="alertdialog" aria-label={title} className="relative m-3 mb-[calc(12px+env(safe-area-inset-bottom))] w-full rounded-[26px] bg-[#161616]/95 border border-white/10 p-4 flex flex-col items-center text-center gap-2 animate-slide-up">
            <div className="w-11 h-11 rounded-full bg-red-500/15 text-red-400 flex items-center justify-center"><Icons.Trash2 size={20} /></div>
            <div className="text-[15px] font-black text-white">{title}</div>
            <div className="text-[11.5px] text-zinc-400 leading-snug">{text}</div>
            <button onClick={onYes} className="w-full h-11 mt-1 rounded-2xl bg-red-500 text-white font-bold text-[13px] active:scale-[0.98] transition-transform">{action}</button>
            <button onClick={onNo} className="w-full h-10 rounded-2xl bg-white/10 text-white font-bold text-[13px] active:scale-[0.98] transition-transform">Keep it</button>
        </div>
    </div>
);

// ---- The drawer ----------------------------------------------------------------------------------

const LibraryDrawer: React.FC<LibraryDrawerProps> = ({ isOpen, onClose, initialTab = 'Saved', openId, onOpenPost, onUserClick, onBookmarksRemoved }) => {
    const queryClient = useQueryClient();
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const drawerRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    const [tab, setTabState] = useState<LibraryTab>('Saved');
    const [manage, setManage] = useState(false);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [filter, setFilter] = useState<Record<'Saved' | 'Likes', Filter>>({ Saved: 'All', Likes: 'All' });
    const [saved, setSaved] = useState<PostsState>(EMPTY);
    const [likes, setLikes] = useState<PostsState>(EMPTY);
    const [lists, setLists] = useState<{ mine: LibraryList[]; saved: LibraryList[]; status: 'idle' | 'loading' | 'error' | 'done' }>({ mine: [], saved: [], status: 'idle' });
    const [history, setHistory] = useState<HistoryEntry[]>([]);
    const [historyOn, setHistoryOnState] = useState(true);
    const [newListName, setNewListName] = useState<string | null>(null);
    const [confirm, setConfirm] = useState<{ title: string; text: string; action: string; run: () => void } | null>(null);
    const [toast, setToast] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    /** A list opened to see its accounts (a view of the same sheet, a back step). */
    const [openList, setOpenList] = useState<LibraryList | null>(null);
    const [members, setMembers] = useState<{ users: User[]; cursor?: string; status: 'loading' | 'error' | 'done' | 'more' }>({ users: [], status: 'loading' });

    useBackState<LibraryList | null>('libraryList', {
        kind: 'overlay', key: openList?.uri ?? '', value: openList, restore: (l) => setOpenList(l ?? null),
    });

    const setTab = (t: LibraryTab) => {
        setTabState(t);
        remembered = { ...remembered, tab: t };
        setManage(false);
        setSelected(new Set());
        setNewListName(null);
        scrollRef.current?.scrollTo({ top: 0 });
    };

    const showToast = (text: string) => {
        setToast(text);
        window.setTimeout(() => setToast(t => (t === text ? null : t)), 2200);
    };

    // ---- loading ----
    const loadPosts = useCallback(async (which: 'Saved' | 'Likes', more: boolean, cursor?: string) => {
        const set = which === 'Saved' ? setSaved : setLikes;
        set(prev => ({ ...prev, status: more ? 'more' : 'loading', ...(more ? {} : { posts: [], cursor: undefined }) }));
        try {
            const res = await (which === 'Saved' ? getBookmarks : getLikedPosts)(more ? cursor : undefined);
            set(prev => {
                const seen = new Set(more ? prev.posts.map(p => p.uri) : []);
                const posts = [...(more ? prev.posts : []), ...res.posts.filter(p => !seen.has(p.uri))];
                return { posts, cursor: res.cursor, status: res.cursor ? 'idle' : 'done' };
            });
        } catch (e) {
            console.error('Library load error', e);
            set(prev => ({ ...prev, status: more ? 'idle' : 'error' }));
        }
    }, []);

    const loadLists = useCallback(async () => {
        setLists(prev => ({ ...prev, status: 'loading' }));
        try {
            const [mine, other] = await Promise.all([getMyLists(), getSavedLists()]);
            setLists({ mine, saved: other, status: 'done' });
        } catch (e) {
            console.error('Library lists error', e);
            setLists(prev => ({ ...prev, status: 'error' }));
        }
    }, []);

    const readHistory = useCallback(() => { setHistory(getHistory()); setHistoryOnState(isHistoryOn()); }, []);

    useEffect(() => {
        window.addEventListener(HISTORY_EVENT, readHistory);
        return () => window.removeEventListener(HISTORY_EVENT, readHistory);
    }, [readHistory]);

    // Opening: the tab asked for from the menu; reopened by back, the tab it was on.
    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            const fresh = remembered.openId !== openId;
            const first = (fresh ? initialTab : remembered.tab) as LibraryTab;
            remembered = { openId, tab: TABS.some(t => t.id === first) ? first : 'Saved' };
            setIsRendered(true);
            setTabState(remembered.tab);
            setManage(false);
            setSelected(new Set());
            setConfirm(null);
            setNewListName(null);
            if (agent.session) {
                loadPosts('Saved', false);
                loadPosts('Likes', false);
                loadLists();
            }
            readHistory();
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => { setIsRendered(false); setOpenList(null); }, 400);
        }
        return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered, onClose);

    // A list's accounts.
    const loadMembers = async (list: LibraryList, more: boolean) => {
        setMembers(prev => ({ ...(more ? prev : { users: [] }), status: more ? 'more' : 'loading' }));
        try {
            const res = await getListPage(list.uri, more ? members.cursor : undefined);
            setMembers(prev => ({ users: [...(more ? prev.users : []), ...res.members], cursor: res.cursor, status: 'done' }));
        } catch {
            setMembers(prev => ({ ...prev, status: more ? 'done' : 'error' }));
        }
    };
    useEffect(() => {
        if (openList) loadMembers(openList, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [openList?.uri]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            if (confirm) setConfirm(null);
            else if (openList) setOpenList(null);
            else if (manage) { setManage(false); setSelected(new Set()); }
            else onClose();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [isOpen, onClose, confirm, openList, manage]);

    const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const el = e.currentTarget;
        if (el.scrollHeight - el.scrollTop - el.clientHeight > 400) return;
        if (openList) { if (members.cursor && members.status === 'done') loadMembers(openList, true); return; }
        const state = tab === 'Saved' ? saved : tab === 'Likes' ? likes : null;
        if (state && state.cursor && state.status === 'idle') loadPosts(tab as 'Saved' | 'Likes', true, state.cursor);
    };

    // ---- what is on screen ----
    const gridPosts = tab === 'Saved' || tab === 'Likes' ? (tab === 'Saved' ? saved : likes).posts.filter(p => matches(p, filter[tab])) : [];
    const selectable: string[] = tab === 'History' ? history.map(h => h.uri) : gridPosts.map(p => p.uri);

    const toggle = (id: string) => setSelected(prev => {
        const next = new Set(prev);
        next.has(id) ? next.delete(id) : next.add(id);
        return next;
    });

    const openPost = async (uri: string, post?: Post) => {
        if (post) { onOpenPost?.(post); return; }
        const fresh = await getPostByUri(uri);
        if (fresh) onOpenPost?.(fresh);
        else showToast('This post is no longer available');
    };

    // ---- actions ----
    const removeSelected = async () => {
        const uris = [...selected];
        if (!uris.length || busy) return;
        if (tab === 'History') {
            removeFromHistory(new Set(uris));
            setSelected(new Set());
            setManage(false);
            showToast(uris.length === 1 ? 'Removed from history' : `${uris.length} removed from history`);
            return;
        }
        setBusy(true);
        const list = tab === 'Saved' ? saved.posts : likes.posts;
        const failed: string[] = [];
        await Promise.all(uris.map(async uri => {
            const post = list.find(p => p.uri === uri);
            try {
                if (tab === 'Saved') await deleteBookmark(uri);
                else {
                    if (!post?.likeUri) throw new Error('No like record');
                    await unlikePost(post.likeUri);
                    updatePostInCache(queryClient as any, uri, (p) => ({ ...p, isLiked: false, likeUri: undefined, likesCount: Math.max((p.likesCount || 1) - 1, 0) }));
                }
            } catch { failed.push(uri); }
        }));
        const done = uris.filter(u => !failed.includes(u));
        const drop = (s: PostsState) => ({ ...s, posts: s.posts.filter(p => !done.includes(p.uri)) });
        if (tab === 'Saved') { setSaved(drop); onBookmarksRemoved?.(done); } else setLikes(drop);
        setBusy(false);
        setSelected(new Set(failed));
        if (failed.length) showToast(tab === 'Saved' ? `Couldn't remove ${failed.length}` : `Couldn't unlike ${failed.length}`);
        else {
            setManage(false);
            showToast(tab === 'Saved' ? (done.length === 1 ? 'Removed from saved' : `${done.length} removed from saved`) : (done.length === 1 ? 'Unliked' : `${done.length} posts unliked`));
        }
    };

    const removeList = (list: LibraryList, mine: boolean) => {
        if (!mine) {
            setLists(prev => ({ ...prev, saved: prev.saved.filter(l => l.uri !== list.uri) }));
            unsaveList(list.uri).catch(() => { showToast(`Couldn't remove ${list.name}`); loadLists(); });
            return;
        }
        setConfirm({
            title: `Delete “${list.name}”?`,
            text: list.purpose === 'mod'
                ? `The list is erased from your profile for everyone. Its ${list.count} ${list.count === 1 ? 'person is' : 'people are'} not muted or blocked by it any more.`
                : `The list is erased from your profile for everyone, and from the Home of whoever pinned it.`,
            action: 'Delete list',
            run: async () => {
                setLists(prev => ({ ...prev, mine: prev.mine.filter(l => l.uri !== list.uri) }));
                try { await deleteList(list.uri); showToast('List deleted'); }
                catch { showToast(`Couldn't delete ${list.name}`); loadLists(); }
            },
        });
    };

    const submitNewList = async () => {
        const name = (newListName ?? '').trim();
        if (!name) { setNewListName(null); return; }
        setNewListName(null);
        try {
            const res = await createList(name);
            setLists(prev => ({ ...prev, mine: [{ uri: res.uri, name, purpose: 'curate', count: 0, creatorHandle: agent.session?.handle ?? '' }, ...prev.mine] }));
        } catch { showToast(`Couldn't create ${name}`); }
    };

    if (!isRendered) return null;

    const manageTitle = tab === 'Lists'
        ? { title: 'Edit lists', sub: 'Tap − to remove' }
        : { title: 'Select', sub: selected.size ? `${selected.size} selected` : tab === 'History' ? 'Posts you saw' : tab === 'Saved' ? 'Saved posts' : 'Liked posts' };
    const allOn = selectable.length > 0 && selectable.every(id => selected.has(id));
    const actionLabel = tab === 'Saved' ? `Remove ${selected.size || ''} from Saved` : tab === 'Likes' ? `Unlike ${selected.size || ''} ${selected.size === 1 ? 'post' : 'posts'}` : `Remove ${selected.size || ''}`;
    const actionNote = tab === 'Saved' ? 'The posts stay on Bluesky, only your bookmark goes' : tab === 'Likes' ? 'Their authors will see the like go away' : 'Only from this device';
    const historyGroups: [string, HistoryEntry[]][] = [];
    history.forEach(h => {
        const label = dayLabel(h.seenAt);
        const last = historyGroups[historyGroups.length - 1];
        if (last && last[0] === label) last[1].push(h); else historyGroups.push([label, [h]]);
    });
    const canManage = !openList && (tab === 'Lists' ? lists.mine.length + lists.saved.length > 0 : selectable.length > 0);

    const postsTab = (which: 'Saved' | 'Likes') => {
        const state = which === 'Saved' ? saved : likes;
        if (state.status === 'loading') return <Spinner />;
        if (state.status === 'error') return <Retry onRetry={() => loadPosts(which, false)} />;
        if (!state.posts.length) return which === 'Saved'
            ? <Empty icon={Icons.Bookmark} title="Nothing saved yet" text="Tap Save in a post's menu (•••) to keep it here. Only you see them." />
            : <Empty icon={Icons.Heart} title="No likes yet" text="Posts you like show up here." />;
        return (
            <>
                {!manage && (
                    <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-3 px-3 flex-shrink-0">
                        {FILTERS.map(f => (
                            <button key={f} onClick={() => setFilter(prev => ({ ...prev, [which]: f }))} aria-pressed={filter[which] === f}
                                className={`h-7 px-3 rounded-full text-[11px] font-bold flex-shrink-0 transition-colors ${filter[which] === f ? 'bg-white text-black' : 'bg-white/5 border border-white/10 text-zinc-300'}`}>{f}</button>
                        ))}
                    </div>
                )}
                {gridPosts.length === 0
                    ? <p className="py-10 text-center text-[12.5px] text-zinc-500">No {filter[which].toLowerCase()} here</p>
                    : <div className="grid grid-cols-3 gap-1.5" data-library-grid={which}>
                        {gridPosts.map(p => <Tile key={p.uri} post={p} manage={manage} selected={selected.has(p.uri)} onClick={() => manage ? toggle(p.uri) : openPost(p.uri, p)} />)}
                    </div>}
                {state.status === 'more' && <Spinner />}
            </>
        );
    };

    return (
        <div className="absolute inset-0 z-[160] flex items-end justify-center pointer-events-none">
            <div className={`absolute inset-0 bg-black/55 backdrop-blur-[6px] pointer-events-auto transition-opacity duration-[400ms] ease-out ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
            <div
                ref={drawerRef}
                role="dialog"
                aria-modal="true"
                aria-label="Library"
                data-library
                className={`relative w-full max-w-md h-[calc(100dvh-44px)] flex flex-col rounded-t-[35px] bg-[#0a0a0a]/75 backdrop-blur-3xl border-t border-white/10 pointer-events-auto overflow-hidden transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="px-3 pt-2.5 pb-2.5 flex-shrink-0">
                    <div className="mx-auto w-10 h-1.5 rounded-full bg-white/20 mb-2.5" />
                    {openList ? (
                        <div className="flex items-center gap-2 h-10">
                            <RoundButton label="Back" onClick={() => setOpenList(null)}><Icons.ArrowLeft size={17} /></RoundButton>
                            <div className="flex-1 min-w-0 text-center">
                                <div className="text-[13px] font-black text-white truncate">{openList.name}</div>
                                <div className="text-[10.5px] text-zinc-400 truncate">{listKind(openList)} · by @{openList.creatorHandle}</div>
                            </div>
                            <RoundButton label="Close" onClick={onClose}><Icons.X size={17} /></RoundButton>
                        </div>
                    ) : manage ? (
                        <div className="flex items-center justify-between gap-2 h-10">
                            <PillButton onClick={() => { setManage(false); setSelected(new Set()); }}>Cancel</PillButton>
                            <div className="text-center leading-tight min-w-0"><div className="text-[13px] font-black text-white">{manageTitle.title}</div><div className="text-[10.5px] text-zinc-400 truncate">{manageTitle.sub}</div></div>
                            {tab === 'Lists'
                                ? <PillButton filled onClick={() => setManage(false)}>Done</PillButton>
                                : <PillButton filled={allOn} label={allOn ? 'Select none' : 'Select all'} onClick={() => setSelected(allOn ? new Set() : new Set(selectable))}>All</PillButton>}
                        </div>
                    ) : (
                        <div className="flex items-center justify-between h-10">
                            <button onClick={() => canManage && setManage(true)} aria-label="Manage" disabled={!canManage}
                                className="w-9 h-9 flex-shrink-0 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white active:scale-90 transition-all disabled:opacity-30">
                                <Icons.SquareCheckBig size={17} />
                            </button>
                            <LibraryTabs active={tab} onChange={setTab} />
                            <RoundButton label="Close" onClick={onClose}><Icons.X size={17} /></RoundButton>
                        </div>
                    )}
                </div>

                <div ref={scrollRef} onScroll={onScroll} className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 flex flex-col gap-2.5" style={{ paddingBottom: manage && tab !== 'Lists' ? 110 : 'calc(16px + env(safe-area-inset-bottom))' }}>
                    {openList ? (
                        members.status === 'loading' ? <Spinner />
                            : members.status === 'error' ? <Retry onRetry={() => loadMembers(openList, false)} />
                            : members.users.length === 0 ? <Empty icon={Icons.Users} title="No one here yet" text="This list has no accounts." />
                            : <Card>{members.users.map(u => (
                                <button key={u.id} onClick={() => onUserClick?.(u)} className="w-full h-[56px] px-2.5 flex items-center gap-2.5 text-left active:bg-white/5">
                                    <Avatar src={u.avatarUrl} size={36} />
                                    <span className="flex-1 min-w-0 leading-tight"><span className="block text-[13px] font-bold text-white truncate">{u.displayName || u.handle}</span><span className="block text-[11px] text-zinc-500 truncate">@{u.handle}</span></span>
                                </button>
                            ))}</Card>
                    ) : tab === 'Saved' ? (
                        <>
                            {!manage && <div className="flex items-center gap-2 px-1 text-[10.5px] text-zinc-500 flex-shrink-0"><Icons.Lock size={12} /><span>Only you see them · also in the Bluesky app</span></div>}
                            {postsTab('Saved')}
                        </>
                    ) : tab === 'Likes' ? postsTab('Likes')
                    : tab === 'Lists' ? (
                        lists.status === 'loading' && !lists.mine.length && !lists.saved.length ? <Spinner />
                            : lists.status === 'error' ? <Retry onRetry={loadLists} />
                            : <>
                                <Label right={<span className="text-[10px] text-zinc-500">{lists.mine.length || ''}</span>}>My lists</Label>
                                <Card>
                                    {lists.mine.map(l => <ListRow key={l.uri} list={l} mine manage={manage} onOpen={() => setOpenList(l)} onRemove={() => removeList(l, true)} />)}
                                    {!manage && (newListName === null ? (
                                        <button onClick={() => setNewListName('')} className="w-full flex items-center gap-2.5 px-2.5 h-[46px] text-blue-400 text-left">
                                            <span className="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center"><Icons.Plus size={17} strokeWidth={2.5} /></span>
                                            <span className="text-[12.5px] font-bold">New list</span>
                                        </button>
                                    ) : (
                                        <div className="flex items-center gap-2 px-2.5 h-[50px]">
                                            <input autoFocus value={newListName} onChange={e => setNewListName(e.target.value)} maxLength={64} placeholder="List name"
                                                onKeyDown={e => { if (e.key === 'Enter') submitNewList(); if (e.key === 'Escape') { e.stopPropagation(); setNewListName(null); } }}
                                                className="flex-1 min-w-0 h-9 rounded-lg bg-black/25 border border-white/10 px-3 text-[13px] text-white placeholder-zinc-500 outline-none" />
                                            <PillButton filled onClick={submitNewList}>Create</PillButton>
                                        </div>
                                    ))}
                                </Card>
                                {lists.saved.length > 0 && <>
                                    <Label right={<span className="text-[10px] text-zinc-500">{lists.saved.length}</span>}>Saved lists</Label>
                                    <Card>{lists.saved.map(l => <ListRow key={l.uri} list={l} mine={false} manage={manage} onOpen={() => setOpenList(l)} onRemove={() => removeList(l, false)} />)}</Card>
                                </>}
                            </>
                    ) : (
                        <>
                            {!manage && (
                                <button onClick={() => setHistoryOn(!historyOn)} aria-pressed={historyOn} aria-label="Keep history"
                                    className="flex-shrink-0 rounded-xl bg-white/5 border border-white/5 flex items-center gap-2.5 px-3 h-[46px] text-left">
                                    <Icons.History size={16} className="text-zinc-400" />
                                    <span className="flex-1 leading-tight"><span className="block text-[12px] font-bold text-white">Keep history</span><span className="block text-[9.5px] text-zinc-500">Only on this device · last {HISTORY_MAX} posts</span></span>
                                    <Toggle on={historyOn} />
                                </button>
                            )}
                            {history.length === 0
                                ? <Empty icon={Icons.History} title={historyOn ? 'Nothing here yet' : 'History is off'} text={historyOn ? 'Posts you look at will show up here, newest first.' : 'Turn it on to find again the posts you saw.'} />
                                : historyGroups.map(([label, entries]) => (
                                    <React.Fragment key={label}>
                                        <Label>{label}</Label>
                                        <Card>{entries.map(h => <HistoryRow key={h.uri} entry={h} manage={manage} selected={selected.has(h.uri)} onClick={() => manage ? toggle(h.uri) : openPost(h.uri)} />)}</Card>
                                    </React.Fragment>
                                ))}
                        </>
                    )}
                </div>

                {manage && tab !== 'Lists' && (
                    <div className="absolute inset-x-0 bottom-0 z-20 px-3 pt-6 pb-[calc(12px+env(safe-area-inset-bottom))] bg-gradient-to-t from-black via-black/90 to-transparent">
                        <div className="flex gap-2">
                            {tab === 'History' && (
                                <button onClick={() => setConfirm({ title: 'Clear all history?', text: 'Every post you saw is forgotten on this device.', action: 'Clear history', run: () => { clearHistory(); setManage(false); setSelected(new Set()); showToast('History cleared'); } })}
                                    className="flex-1 h-11 rounded-2xl bg-white/10 text-white font-bold text-[12.5px] active:scale-[0.98] transition-transform">Clear all history</button>
                            )}
                            <button onClick={removeSelected} disabled={!selected.size || busy} data-library-action
                                className="flex-1 h-11 rounded-2xl bg-red-500 text-white font-bold text-[13px] flex items-center justify-center gap-2 disabled:opacity-40 active:scale-[0.98] transition-all">
                                {busy ? <Icons.Loader2 size={16} className="animate-spin" /> : tab === 'Saved' ? <Icons.BookmarkX size={16} /> : tab === 'Likes' ? <Icons.HeartOff size={16} /> : null}
                                {actionLabel.replace(/\s+/g, ' ')}
                            </button>
                        </div>
                        <div className="text-center text-[10px] text-zinc-500 mt-1.5">{actionNote}</div>
                    </div>
                )}

                {toast && (
                    <div role="status" className="absolute left-1/2 -translate-x-1/2 bottom-[calc(24px+env(safe-area-inset-bottom))] z-50 px-4 py-2 rounded-full bg-white text-black text-[12px] font-bold shadow-xl animate-fade-in whitespace-nowrap">{toast}</div>
                )}
                {confirm && <Confirm title={confirm.title} text={confirm.text} action={confirm.action} onNo={() => setConfirm(null)} onYes={() => { const run = confirm.run; setConfirm(null); run(); }} />}
            </div>
        </div>
    );
};

export default LibraryDrawer;
