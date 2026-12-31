import { SheetGrip } from '../shared/SheetGrip';
import { useDesktop } from '../../utils/desktop';
import { useSideMode } from '../../utils/sideMode';
import type { PostList } from '../../utils/openedList';
import SideModeButton from '../shared/SideModeButton';
import { avatarOr } from '../../utils/defaultAvatar';
import React, { useState, useEffect, useRef, useLayoutEffect, useCallback } from 'react';
import { useAppActions } from '../../store/appContext';
import { linkifyText } from '../../utils/richtext';
import { TileBoxes, RowBoxes, boxesAfter } from '../shared/TileBoxes';
import { useTileReveal, revealRow } from '../../hooks/useTileReveal';
import { LiveTile } from '../desktop/LiveTile';
import { columnWaits } from '../../utils/escapeOrder';
import { AuthorPaperText } from '../shared/TextPostThumbnail';
import { notify } from '../../services/notices';
import { useQueryClient } from '@tanstack/react-query';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackState } from '../../hooks/useBackState';
import { Icons, type IconType } from '../../constants';
import type { Post, User } from '../../types';
import {
    agent, getBookmarks, deleteBookmark, getLikedPosts, unlikePost, getMyLists, getSavedLists, unsaveList,
    createList, createStarterPack, deleteList, getListMembers, updateListDetails, addToList, removeFromList, searchUsers, getPostByUri, getPostsByUris,
    type LibraryList,
    currentHandle,
} from '../../services/atp';
import { updatePostInCache } from '../../utils/cacheUtils';
import {
    getHistory, removeFromHistory, clearHistory, isHistoryOn, setHistoryOn, HISTORY_EVENT, HISTORY_MAX, type HistoryEntry,
} from '../../utils/viewHistory';

/*
 * Library (owner 2026-12-08, docs/history/design/library/options-1.png): one glass sheet like Settings.
 * Top: manage (left) · Saved / Likes / Lists / History (middle; only the active one named, the white
 * pill slides) · close (right). Saved and Likes are "A · Tiles" (a 3-column grid of rounded tiles,
 * text posts as the profile grid's paper cards); Lists are Settings-style rows (mine + the ones I saved); History is
 * "B · Rows" grouped by day, kept only on this device (utils/viewHistory.ts).
 * Manage removes something different in each tab and says so: Saved → only my bookmark goes; Likes →
 * unlike; Lists → my own list is deleted from my profile (asks first), a saved one is just un-saved;
 * History → only from this device, or all of it (asks first).
 */

type LibraryTab = 'Saved' | 'Likes' | 'Lists' | 'History';
const TABS: { id: LibraryTab; icon: IconType }[] = [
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
    /** `list`: the tab's posts, to go on through them (big screens). */
    onOpenPost?: (post: Post, list?: PostList) => void;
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
        document.fonts?.ready?.then(measure);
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

/** All / Photos / Videos / Text, floating at the bottom like Explore's topic bar (text only). */
const FilterPill: React.FC<{ value: Filter; onChange: (f: Filter) => void }> = ({ value, onChange }) => {
    const refs = useRef<Record<string, HTMLButtonElement | null>>({});
    const [box, setBox] = useState<{ x: number; w: number } | null>(null);
    useLayoutEffect(() => {
        const place = () => { const el = refs.current[value]; if (el) setBox({ x: el.offsetLeft, w: el.offsetWidth }); };
        place();
        document.fonts?.ready?.then(place);
    }, [value]);
    const move = `380ms ${EASE}`;
    return (
        <div data-library-filters role="radiogroup" aria-label="Show" className="relative flex items-center p-1 rounded-full bg-black/60 backdrop-blur-xl border border-white/15 shadow-[0_8px_30px_rgba(0,0,0,0.5)]">
            {box && <div aria-hidden className="absolute top-1 left-0 h-8 rounded-full bg-white" style={{ width: box.w, transform: `translateX(${box.x}px)`, transition: `transform ${move}, width ${move}` }} />}
            {FILTERS.map(f => (
                <button key={f} ref={el => { refs.current[f] = el; }} role="radio" aria-checked={value === f} onClick={() => onChange(f)}
                    className={`relative h-8 px-3.5 rounded-full text-[12px] font-bold transition-colors duration-200 ${value === f ? 'text-black' : 'text-zinc-300'}`}>{f}</button>
            ))}
        </div>
    );
};

const SLIDE_MS = 260;
const SLIDE_KEYFRAMES = `@keyframes library-from-right{from{transform:translateX(18%);opacity:0}to{transform:none;opacity:1}}
@keyframes library-from-left{from{transform:translateX(-18%);opacity:0}to{transform:none;opacity:1}}`;

// ---- Pieces --------------------------------------------------------------------------------------

const Check: React.FC<{ on: boolean }> = ({ on }) => (
    <span className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full border-2 flex items-center justify-center ${on ? 'bg-blue-500 border-blue-500' : 'border-white/80 bg-black/30'}`}>
        {on && <Icons.Check size={11} strokeWidth={4} className="text-white" />}
    </span>
);

const Avatar: React.FC<{ src?: string; size: number }> = ({ src, size }) => (
    <img src={avatarOr(src)} alt="" className="rounded-full object-cover bg-zinc-800 flex-shrink-0" style={{ width: size, height: size }} />
);

const GRID = 'grid grid-cols-3 gap-1.5';
/** The empty boxes' shape while posts load: a tile's. */
const BOX = 'aspect-[3/4] rounded-xl';

/** A post as a tile: its picture, or (text only) the profile grid's paper card. */
const Tile: React.FC<{ post: Post; manage: boolean; selected: boolean; onClick: () => void }> = ({ post, manage, selected, onClick }) => {
    const ref = useTileReveal<HTMLButtonElement>(post.uri);
    const media = post.thumbUrl || post.imageUrl;
    const first = (post.author.displayName || post.author.handle || '').split(' ')[0];
    return (
        <button
            ref={ref}
            onClick={onClick}
            data-library-tile={post.uri}
            aria-label={`${post.author.displayName || post.author.handle}: ${post.text.slice(0, 60)}`}
            aria-pressed={manage ? selected : undefined}
            className="relative desk-tile phone-tile rounded-xl overflow-hidden text-left active:scale-[0.97] transition-transform"
            style={{ aspectRatio: '3 / 4' }}
        >
            {media ? (
                <>
                    <img src={media} data-tile-photo alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover bg-zinc-900" />
                    {!manage && <LiveTile post={post} />}
                    <div className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/60 to-transparent" />
                    {post.videoUrl && <span data-play-sign className="absolute top-1.5 left-1.5 text-white drop-shadow"><Icons.Play size={11} strokeWidth={3} fill="currentColor" /></span>}
                    <span className="absolute bottom-1 left-1.5 right-1.5 flex items-center gap-1 text-[9px] font-bold text-white drop-shadow truncate"><Avatar src={post.author.avatarUrl} size={12} />{first}</span>
                </>
            ) : (
                // The profile grid's paper card (owner 2026-12-18), the author at the bottom like on a picture.
                <AuthorPaperText text={post.text} author={post.author}>
                    <span className="tile-ink relative z-[11] mt-auto pt-1 flex items-center gap-1 text-[9px] font-bold text-[#141414]/70 truncate"><Avatar src={post.author.avatarUrl} size={12} />{first}</span>
                </AuthorPaperText>
            )}
            {!media && !manage && <LiveTile post={post} />}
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

/** The people of a list: as they are, or in their own scrolling box with rounded corners (`scrollPeople`). */
const PeopleBox: React.FC<{ scroll?: boolean; children: React.ReactNode }> = ({ scroll, children }) => scroll
    ? <div data-list-scroll className="flex-1 min-h-0 overflow-y-auto no-scrollbar overscroll-contain rounded-xl flex flex-col gap-2.5 [&>*]:flex-shrink-0">{children}</div>
    : <>{children}</>;

const Empty: React.FC<{ icon: IconType; title: string; text: string }> = ({ icon: Icon, title, text }) => (
    <div className="flex flex-col items-center text-center px-8 pt-16 pb-10">
        <div className="w-12 h-12 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-400 mb-3"><Icon size={20} /></div>
        <div className="text-[14px] font-bold text-white">{title}</div>
        <div className="text-[12px] text-zinc-500 mt-1 leading-snug max-w-[240px]">{text}</div>
    </div>
);

const Retry: React.FC<{ onRetry: () => void }> = ({ onRetry }) => (
    <button onClick={onRetry} className="w-full py-10 text-center text-[13px] text-zinc-400">Couldn't load. <span className="font-bold text-white">Try again</span></button>
);

const Rows: React.FC<{ count: number }> = ({ count }) => <div className="rounded-xl overflow-hidden flex flex-col gap-1"><RowBoxes count={count} className="h-[54px] flex-shrink-0 rounded-xl" /></div>;

const ListIcon: React.FC<{ list: LibraryList }> = ({ list }) => list.avatar
    ? <img src={list.avatar} alt="" className="w-9 h-9 rounded-xl object-cover flex-shrink-0 bg-zinc-800" />
    : list.purpose === 'reference'
    ? <div className="w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center text-white/90 bg-gradient-to-br from-pink-500 to-violet-500"><Icons.Sparkles size={16} /></div>
    : <div className={`w-9 h-9 rounded-xl flex-shrink-0 flex items-center justify-center ${list.purpose === 'mod' ? 'bg-red-500/15 text-red-300' : 'bg-blue-500/15 text-blue-300'}`}>{list.purpose === 'mod' ? <Icons.ShieldBan size={16} /> : <Icons.Users size={16} />}</div>;

const listKind = (l: LibraryList) => l.purpose === 'mod' ? 'Moderation list' : l.purpose === 'reference' ? 'Starter pack' : 'Curated list';

const ListRow: React.FC<{ list: LibraryList; mine: boolean; manage: boolean; onOpen: () => void; onRemove: () => void }> = ({ list, mine, manage, onOpen, onRemove }) => (
    <div ref={revealRow(`library:${list.uri}`)} data-library-list={list.name} className="flex items-center gap-2.5 px-2.5 h-[54px]">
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
    <button ref={revealRow(`history:${entry.uri}`)} onClick={onClick} data-history-row={entry.uri} aria-pressed={manage ? selected : undefined} className="w-full flex items-center gap-2.5 px-2.5 py-2 text-left active:bg-white/5 transition-colors">
        {manage && (
            <span className={`w-5 h-5 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${selected ? 'bg-blue-500 border-blue-500' : 'border-white/40'}`}>
                {selected && <Icons.Check size={11} strokeWidth={4} className="text-white" />}
            </span>
        )}
        {entry.thumb
            ? <span data-row-photo className="relative w-11 h-14 rounded-lg overflow-hidden flex-shrink-0 bg-zinc-900">
                <img src={entry.thumb} alt="" loading="lazy" className="w-full h-full object-cover" />
                {entry.isVideo && <span className="absolute top-1 left-1 text-white drop-shadow"><Icons.Play size={9} strokeWidth={3} fill="currentColor" /></span>}
              </span>
            : <span aria-hidden className="relative w-11 h-14 rounded-lg overflow-hidden flex-shrink-0"><AuthorPaperText text={entry.text} author={{ avatarUrl: entry.authorAvatar!, handle: entry.authorHandle! }} mini /></span>}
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
    <div className="absolute inset-0 z-40 flex items-end desk:items-center" data-no-sheet-drag>
        <div className="absolute inset-0 bg-black/55 backdrop-blur-[3px] animate-fade-in" onClick={onNo} />
        <div role="alertdialog" aria-label={title} className="relative m-3 mb-[calc(12px+env(safe-area-inset-bottom))] desk:mb-3 w-full rounded-[26px] bg-[#161616]/95 border border-white/10 p-4 flex flex-col items-center text-center gap-2 animate-slide-up">
            <div className="w-11 h-11 rounded-full bg-red-500/15 text-red-400 flex items-center justify-center"><Icons.Trash2 size={20} /></div>
            <div className="text-[15px] font-black text-white">{title}</div>
            <div className="text-[11.5px] text-zinc-400 leading-snug">{text}</div>
            <button onClick={onYes} className="w-full h-11 mt-1 rounded-2xl bg-red-500 text-white font-bold text-[13px] active:scale-[0.98] transition-transform">{action}</button>
            <button onClick={onNo} className="w-full h-10 rounded-2xl bg-white/10 text-white font-bold text-[13px] active:scale-[0.98] transition-transform">Keep it</button>
        </div>
    </div>
);

// ---- The drawer ----------------------------------------------------------------------------------

interface Member { user: User; itemUri: string }

/**
 * A list's details and accounts (Library → Lists, and a profile's Lists tab through ListInfoDrawer).
 * A list of mine can be edited here: name + description (pencil), "Add people" (search → Add / Added)
 * and Remove on each account (owner 2026-12-08). `actions` sits under the details card (Save / Pin...).
 * More accounts load as the end of the list comes into view.
 */
export const ListView: React.FC<{
    list: LibraryList;
    /** The list changed here (name, count): the caller keeps its own copy in step. */
    onPatch?: (change: Partial<LibraryList>) => void;
    onUserClick?: (user: User) => void;
    onToast?: (text: string) => void;
    /** Details read from Bluesky (description, mute / block state of a moderation list). */
    onLoaded?: (list: Awaited<ReturnType<typeof getListMembers>>['list']) => void;
    actions?: React.ReactNode;
    /** Only the box of people scrolls (the caller is a flex column with a limited height): the details and the
     *  actions stay on top (ListInfoDrawer, owner 2026-12-15). Otherwise everything scrolls with the caller. */
    scrollPeople?: boolean;
}> = ({ list, onPatch, onUserClick, onToast, onLoaded, actions, scrollPeople }) => {
    const { openHandle, openHashtag } = useAppActions();
    const [members, setMembers] = useState<{ items: Member[]; cursor?: string; status: 'loading' | 'error' | 'done' | 'more' }>({ items: [], status: 'loading' });
    const [description, setDescription] = useState('');
    const [editing, setEditing] = useState<{ name: string; description: string } | null>(null);
    const [addQuery, setAddQuery] = useState('');
    const [addResults, setAddResults] = useState<User[]>([]);
    /** Accounts being added / removed right now (by DID). */
    const [pending, setPending] = useState<Set<string>>(new Set());
    const endRef = useRef<HTMLDivElement>(null);
    const mine = list.uri.startsWith(`at://${agent.did}/`);
    const toast = (t: string) => onToast?.(t);

    const load = async (more: boolean) => {
        setMembers(prev => ({ ...(more ? prev : { items: [] }), status: more ? 'more' : 'loading' }));
        try {
            const res = await getListMembers(list.uri, more ? members.cursor : undefined);
            if (!more) { setDescription(res.list.description); onLoaded?.(res.list); }
            setMembers(prev => ({ items: [...(more ? prev.items : []), ...res.members], cursor: res.cursor, status: 'done' }));
        } catch {
            setMembers(prev => ({ ...prev, status: more ? 'done' : 'error' }));
        }
    };
    useEffect(() => {
        setEditing(null); setAddQuery(''); setAddResults([]); setDescription('');
        load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [list.uri]);

    // More accounts when the end of the list shows.
    useEffect(() => {
        const el = endRef.current;
        if (!el || !members.cursor || members.status !== 'done') return;
        const io = new IntersectionObserver((entries) => { if (entries.some(e => e.isIntersecting)) load(true); }, { rootMargin: '400px' });
        io.observe(el);
        return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [members.cursor, members.status]);

    // People search to add to the list.
    useEffect(() => {
        const term = addQuery.trim();
        if (!term) { setAddResults([]); return; }
        let live = true;
        const timer = setTimeout(async () => {
            const res = await searchUsers(term, 12);
            if (live) setAddResults(res.items);
        }, 250);
        return () => { live = false; clearTimeout(timer); };
    }, [addQuery]);

    const busy = (did: string, on: boolean) => setPending(p => { const n = new Set(p); on ? n.add(did) : n.delete(did); return n; });

    const addMember = async (user: User) => {
        if (pending.has(user.id) || members.items.some(m => m.user.id === user.id)) return;
        busy(user.id, true);
        try {
            const itemUri = await addToList(list.uri, user.id);
            setMembers(prev => ({ ...prev, items: [{ user, itemUri }, ...prev.items] }));
            onPatch?.({ count: list.count + 1 });
        } catch { toast(`Couldn't add @${user.handle}`); }
        busy(user.id, false);
    };

    const removeMember = async (m: Member) => {
        if (pending.has(m.user.id)) return;
        busy(m.user.id, true);
        try {
            await removeFromList(m.itemUri);
            setMembers(prev => ({ ...prev, items: prev.items.filter(x => x.itemUri !== m.itemUri) }));
            onPatch?.({ count: Math.max(0, list.count - 1) });
        } catch { toast(`Couldn't remove @${m.user.handle}`); }
        busy(m.user.id, false);
    };

    const saveDetails = async () => {
        if (!editing) return;
        const name = editing.name.trim(), text = editing.description.trim();
        if (!name) return;
        const before = { name: list.name, description };
        setEditing(null);
        onPatch?.({ name });
        setDescription(text);
        try { await updateListDetails(list.uri, name, text); }
        catch { onPatch?.({ name: before.name }); setDescription(before.description); toast("Couldn't save the list"); }
    };

    // Escape closes the editor first (captured before the drawer's own Escape).
    useEffect(() => {
        if (!editing) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setEditing(null); } };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [editing]);

    return (
        <>
            <div className="rounded-xl bg-white/5 border border-white/5 p-3 flex flex-col gap-2" data-list-details>
                {editing ? (
                    <>
                        <input autoFocus value={editing.name} maxLength={64} onChange={e => setEditing({ ...editing, name: e.target.value })} aria-label="List name"
                            className="h-9 rounded-lg bg-black/25 border border-white/10 px-3 text-[13px] font-bold text-white outline-none" />
                        <textarea value={editing.description} maxLength={300} rows={3} onChange={e => setEditing({ ...editing, description: e.target.value })} aria-label="Description" placeholder="Description (optional)"
                            className="rounded-lg bg-black/25 border border-white/10 px-3 py-2 text-[12.5px] text-white placeholder-zinc-500 outline-none resize-none" />
                        <div className="flex justify-end gap-2">
                            <PillButton onClick={() => setEditing(null)}>Cancel</PillButton>
                            <PillButton filled onClick={saveDetails}>Save</PillButton>
                        </div>
                    </>
                ) : (
                    <div className="flex items-start gap-2.5">
                        <ListIcon list={list} />
                        <div className="flex-1 min-w-0">
                            <div className="text-[14px] font-black text-white break-words">{list.name}</div>
                            <div className="text-[10.5px] text-zinc-500">{listKind(list)} · {list.count} {list.count === 1 ? 'person' : 'people'}{mine ? '' : ` · by @${list.creatorHandle}`}</div>
                            {description && <div className="text-[12px] text-zinc-300 leading-snug mt-1.5 whitespace-pre-line break-words">{linkifyText(description, openHandle, undefined, (tag) => openHashtag(tag))}</div>}
                        </div>
                        {mine && (
                            <button onClick={() => setEditing({ name: list.name, description })} aria-label="Edit name and description"
                                className="w-8 h-8 flex-shrink-0 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-300 active:scale-90 transition-transform"><Icons.Pencil size={14} /></button>
                        )}
                    </div>
                )}
            </div>

            {actions}

            {mine && (
                <div className="h-10 rounded-xl bg-white/5 border border-white/5 flex items-center gap-2.5 px-3 focus-within:bg-white/10 transition-colors">
                    <Icons.UserPlus size={16} className="text-zinc-400 flex-shrink-0" />
                    <input value={addQuery} onChange={e => setAddQuery(e.target.value)} placeholder="Add people" aria-label="Add people"
                        className="flex-1 min-w-0 bg-transparent text-[13px] text-white placeholder-zinc-500 outline-none" />
                    {addQuery && <button onClick={() => setAddQuery('')} aria-label="Clear search" className="text-zinc-500"><Icons.X size={14} strokeWidth={3} /></button>}
                </div>
            )}
            {mine && addResults.length > 0 && (
                <Card>
                    {addResults.map(u => {
                        const inList = members.items.some(m => m.user.id === u.id);
                        return (
                            <div key={u.id} data-add-row={u.handle} className="h-[54px] px-2.5 flex items-center gap-2.5">
                                <Avatar src={u.avatarUrl} size={34} />
                                <span className="flex-1 min-w-0 leading-tight"><span className="block text-[12.5px] font-bold text-white truncate">{u.displayName || u.handle}</span><span className="block text-[10.5px] text-zinc-500 truncate">@{u.handle}</span></span>
                                <button onClick={() => (inList ? removeMember(members.items.find(m => m.user.id === u.id)!) : addMember(u))} disabled={pending.has(u.id)} aria-pressed={inList}
                                    className={`h-7 px-3 rounded-full text-[11px] font-bold flex-shrink-0 transition-all active:scale-95 disabled:opacity-50 ${inList ? 'bg-transparent border border-white/15 text-white' : 'bg-white text-black'}`}>{inList ? 'Added' : 'Add'}</button>
                            </div>
                        );
                    })}
                </Card>
            )}

            {members.status === 'loading' ? <Rows count={Math.min(8, list.count || 4)} />
                : members.status === 'error' ? <Retry onRetry={() => load(false)} />
                : members.items.length === 0 ? <Empty icon={Icons.Users} title="No one here yet" text={mine ? 'Search above to add people to this list.' : 'This list has no accounts.'} />
                : <>
                    <Label right={<span className="text-[10px] text-zinc-500">{list.count}</span>}>People</Label>
                    <PeopleBox scroll={scrollPeople}>
                    <Card>{members.items.map(m => (
                        <div key={m.itemUri} ref={revealRow(m.itemUri)} data-member-row={m.user.handle} className="h-[56px] px-2.5 flex items-center gap-2.5">
                            <button onClick={() => onUserClick?.(m.user)} className="flex-1 min-w-0 flex items-center gap-2.5 text-left">
                                <Avatar src={m.user.avatarUrl} size={36} />
                                <span className="flex-1 min-w-0 leading-tight"><span className="block text-[13px] font-bold text-white truncate">{m.user.displayName || m.user.handle}</span><span className="block text-[11px] text-zinc-500 truncate">@{m.user.handle}</span></span>
                            </button>
                            {mine && (
                                <button onClick={() => removeMember(m)} disabled={pending.has(m.user.id)} aria-label={`Remove @${m.user.handle}`}
                                    className="h-7 px-3 rounded-full text-[11px] font-bold flex-shrink-0 bg-white/10 text-white active:scale-95 transition-all disabled:opacity-50">Remove</button>
                            )}
                        </div>
                    ))}</Card>
                    {members.status === 'more' && <Rows count={2} />}
                    <div ref={endRef} className="h-px" />
                    </PeopleBox>
                </>}
        </>
    );
};

/** Pages read at most, one after another, while a filter looks further back for its kind of post. */
const FILTER_SEARCH_PAGES = 20;
/** Enough matches to fill the screen. */
const FILTER_ENOUGH = 15;
const SWIPE_MIN_PX = 60;
/** Bluesky gives 25 posts at a time; of them, this many are before the one opened from the History. */
const HISTORY_PAGE = 25, HISTORY_BEFORE = 12;

const LibraryDrawer: React.FC<LibraryDrawerProps> = ({ isOpen, onClose, initialTab = 'Saved', openId, onOpenPost, onUserClick, onBookmarksRemoved }) => {
    const desktop = useDesktop();
    const side = useSideMode('library');
    const queryClient = useQueryClient();
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const drawerRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    const [tab, setTabState] = useState<LibraryTab>('Saved');
    const [slideFrom, setSlideFrom] = useState<'left' | 'right' | null>(null);
    const [manage, setManage] = useState(false);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [filter, setFilter] = useState<Record<'Saved' | 'Likes', Filter>>({ Saved: 'All', Likes: 'All' });
    const [saved, setSaved] = useState<PostsState>(EMPTY);
    const [likes, setLikes] = useState<PostsState>(EMPTY);
    const [lists, setLists] = useState<{ mine: LibraryList[]; saved: LibraryList[]; status: 'idle' | 'loading' | 'error' | 'done' }>({ mine: [], saved: [], status: 'idle' });
    const [history, setHistory] = useState<HistoryEntry[]>([]);
    const [historyOn, setHistoryOnState] = useState(true);
    const [newListName, setNewListName] = useState<string | null>(null);
    // What "Create" makes: a list, or a starter pack (owner 2026-12-21).
    const [newKind, setNewKind] = useState<'list' | 'pack'>('list');
    const [confirm, setConfirm] = useState<{ title: string; text: string; action: string; run: () => void } | null>(null);
    const [busy, setBusy] = useState(false);
    /** A list opened to see (and, if mine, edit) its accounts: a view of the same sheet, a back step. */
    const [openList, setOpenList] = useState<LibraryList | null>(null);
    /** Pages read by the filter's search since it was chosen. */
    const filterPages = useRef(0);
    const touch = useRef<{ x: number; y: number } | null>(null);

    useBackState<LibraryList | null>('libraryList', {
        kind: 'overlay', key: openList?.uri ?? '', value: openList, restore: (l) => setOpenList(l ?? null),
    });

    const setTab = (t: LibraryTab) => {
        if (t === tab) return;
        const from = TABS.findIndex(x => x.id === tab), to = TABS.findIndex(x => x.id === t);
        setSlideFrom(to > from ? 'right' : 'left');
        setTabState(t);
        remembered = { ...remembered, tab: t };
        setManage(false);
        setSelected(new Set());
        setNewListName(null);
        filterPages.current = 0;
        scrollRef.current?.scrollTo({ top: 0 });
    };

    const showToast = (text: string) => {
        notify(text);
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
            openedId.current = openId;
            const fresh = remembered.openId !== openId;
            const first = (fresh ? initialTab : remembered.tab) as LibraryTab;
            remembered = { openId, tab: TABS.some(t => t.id === first) ? first : 'Saved' };
            setIsRendered(true);
            setTabState(remembered.tab);
            setSlideFrom(null);
            setManage(false);
            setSelected(new Set());
            setConfirm(null);
            setNewListName(null);
            filterPages.current = 0;
            if (agent.did) {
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
    // A big screen's menu is still there while it is open: another row changes its tab.
    const openedId = useRef(openId);
    useEffect(() => {
        if (!isOpen || openedId.current === openId) return;
        openedId.current = openId;
        setOpenList(null);
        setTab(initialTab as LibraryTab);
        remembered = { openId, tab: initialTab as LibraryTab };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, openId]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered && !side, onClose);


    /** Changes the open list (and its row in the Lists tab). */
    const patchList = (uri: string, change: Partial<LibraryList>) => {
        setOpenList(l => (l && l.uri === uri ? { ...l, ...change } : l));
        setLists(prev => ({ ...prev, mine: prev.mine.map(l => (l.uri === uri ? { ...l, ...change } : l)) }));
    };

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            // As a column there can be something over it (full screen, a drawer): that closes first (useEscapeKey).
            // So does what the page itself has open, unless the column is being used.
            if (side && ((!confirm && !openList && !manage) || columnWaits('library'))) return;
            e.stopImmediatePropagation();
            if (confirm) setConfirm(null);
            else if (openList) setOpenList(null);
            else if (manage) { setManage(false); setSelected(new Set()); }
            else onClose();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [isOpen, onClose, confirm, openList, manage, side]);

    // ---- what is on screen ----
    const postsTabState = tab === 'Saved' ? saved : tab === 'Likes' ? likes : null;
    const activeFilter: Filter = tab === 'Saved' || tab === 'Likes' ? filter[tab] : 'All';
    const gridPosts = postsTabState ? postsTabState.posts.filter(p => matches(p, activeFilter)) : [];
    const selectable: string[] = tab === 'History' ? history.map(h => h.uri) : gridPosts.map(p => p.uri);

    // A filter looks through everything saved / liked, not only what is loaded: while it has
    // few matches, older pages are read one after another (up to FILTER_SEARCH_PAGES at a time).
    const searchingFurther = !!postsTabState && activeFilter !== 'All' && gridPosts.length < FILTER_ENOUGH
        && !!postsTabState.cursor && filterPages.current < FILTER_SEARCH_PAGES;
    useEffect(() => {
        if (!isOpen || !postsTabState || !searchingFurther || postsTabState.status !== 'idle') return;
        filterPages.current += 1;
        loadPosts(tab as 'Saved' | 'Likes', true, postsTabState.cursor);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen, searchingFurther, postsTabState?.status, postsTabState?.cursor, tab, activeFilter]);

    const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
        const el = e.currentTarget;
        if (el.scrollHeight - el.scrollTop - el.clientHeight > 400) return;
        if (openList) return;
        if (postsTabState && postsTabState.cursor && postsTabState.status === 'idle') {
            filterPages.current = 0; // scrolling on: the filter may look further again
            loadPosts(tab as 'Saved' | 'Likes', true, postsTabState.cursor);
        }
    };

    // Sideways swipe = the next / previous tab (nothing else in the Library uses it).
    const onTouchStart = (e: React.TouchEvent) => {
        const target = e.target as Element;
        touch.current = manage || openList || confirm || target.closest('input, textarea, [data-no-tab-swipe]')
            ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
    };
    const onTouchEnd = (e: React.TouchEvent) => {
        const start = touch.current;
        touch.current = null;
        if (!start) return;
        const dx = e.changedTouches[0].clientX - start.x, dy = e.changedTouches[0].clientY - start.y;
        if (Math.abs(dx) < SWIPE_MIN_PX || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        const next = TABS[TABS.findIndex(t => t.id === tab) + (dx < 0 ? 1 : -1)];
        if (next) setTab(next.id);
    };

    const toggle = (id: string) => setSelected(prev => {
        const next = new Set(prev);
        next.has(id) ? next.delete(id) : next.add(id);
        return next;
    });

    const openPost = async (uri: string, post?: Post) => {
        if (post) {
            const which = tab, only = activeFilter;
            onOpenPost?.(post, desktop ? {
                posts: gridPosts, cursor: postsTabState?.cursor,
                load: async (cursor) => {
                    const res = await (which === 'Saved' ? getBookmarks : getLikedPosts)(cursor);
                    return { posts: res.posts.filter((p) => matches(p, only)), cursor: res.cursor };
                },
            } : undefined);
            return;
        }
        if (desktop) {
            // History keeps only their addresses: read in pages from a few before this one, as they are now (each post
            // seen from here on moves to the top of the History).
            const uris = history.map((h) => h.uri), from = Math.max(0, uris.indexOf(uri) - HISTORY_BEFORE);
            const load = async (at: string) => {
                const next = Number(at) + HISTORY_PAGE;
                return { posts: await getPostsByUris(uris.slice(Number(at), next)), cursor: next < uris.length ? String(next) : undefined };
            };
            const page = await load(String(from)).catch(() => null);
            const found = page?.posts.find((p) => p.uri === uri);
            if (page && found) { onOpenPost?.(found, { ...page, load }); return; }
        }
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
                    updatePostInCache(queryClient, uri, (p) => ({ ...p, isLiked: false, likeUri: undefined, likesCount: Math.max((p.likesCount || 1) - 1, 0) }));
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
                : list.purpose === 'reference'
                ? 'The starter pack is erased from your profile for everyone. The people in it are not affected.'
                : `The list is erased from your profile for everyone, and from the Home of whoever pinned it.`,
            action: list.purpose === 'reference' ? 'Delete starter pack' : 'Delete list',
            run: async () => {
                setLists(prev => ({ ...prev, mine: prev.mine.filter(l => l.uri !== list.uri) }));
                try { await deleteList(list.uri, { starterPack: list.purpose === 'reference' }); showToast(list.purpose === 'reference' ? 'Starter pack deleted' : 'List deleted'); }
                catch { showToast(`Couldn't delete ${list.name}`); loadLists(); }
            },
        });
    };

    const submitNewList = async () => {
        const name = (newListName ?? '').trim();
        if (!name) { setNewListName(null); return; }
        setNewListName(null);
        try {
            const pack = newKind === 'pack';
            const uri = pack ? (await createStarterPack(name)).listUri : (await createList(name)).uri;
            const list: LibraryList = { uri, name, purpose: pack ? 'reference' : 'curate', count: pack ? 1 : 0, creatorHandle: currentHandle() ?? '' };
            setLists(prev => ({ ...prev, mine: [list, ...prev.mine] }));
            setOpenList(list); // straight in, to add people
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
    const showFilters = !openList && !manage && (tab === 'Saved' || tab === 'Likes') && !!postsTabState?.posts.length;
    const bottomRoom = manage && tab !== 'Lists' ? 104 : showFilters ? 64 : 8;

    const postsTab = (which: 'Saved' | 'Likes') => {
        const state = which === 'Saved' ? saved : likes;
        if (state.status === 'loading') return <div className={GRID}><TileBoxes count={15} className={BOX} /></div>;
        if (state.status === 'error') return <Retry onRetry={() => loadPosts(which, false)} />;
        if (!state.posts.length) return which === 'Saved'
            ? <Empty icon={Icons.Bookmark} title="Nothing saved yet" text="Tap Save in a post's menu (•••) to keep it here. Only you see them." />
            : <Empty icon={Icons.Heart} title="No likes yet" text="Posts you like show up here." />;
        const looking = state.status === 'more' || searchingFurther;
        return (
            <>
                {(gridPosts.length > 0 || looking) && (
                    <div className={GRID} data-library-grid={which}>
                        {gridPosts.map(p => <Tile key={p.uri} post={p} manage={manage} selected={selected.has(p.uri)} onClick={() => manage ? toggle(p.uri) : openPost(p.uri, p)} />)}
                        {looking && <TileBoxes count={boxesAfter(gridPosts.length, false)} className={BOX} />}
                    </div>
                )}
                {looking
                    ? activeFilter !== 'All' && <p className="py-4 text-center text-[11px] text-zinc-500">Looking further back for {activeFilter.toLowerCase()}…</p>
                    : gridPosts.length === 0 && <p className="py-10 text-center text-[12.5px] text-zinc-500">No {activeFilter.toLowerCase()} {which === 'Saved' ? 'saved' : 'liked'} yet</p>}
            </>
        );
    };

    const listsTab = () => lists.status === 'loading' && !lists.mine.length && !lists.saved.length ? <Rows count={6} />
        : lists.status === 'error' ? <Retry onRetry={loadLists} />
        : <>
            <Label right={<span className="text-[10px] text-zinc-500">{lists.mine.length || ''}</span>}>My lists</Label>
            <Card>
                {lists.mine.map(l => <ListRow key={l.uri} list={l} mine manage={manage} onOpen={() => setOpenList(l)} onRemove={() => removeList(l, true)} />)}
                {!manage && (newListName === null ? <>
                    <button onClick={() => { setNewKind('list'); setNewListName(''); }} className="w-full flex items-center gap-2.5 px-2.5 h-[46px] text-blue-400 text-left">
                        <span className="w-9 h-9 rounded-xl bg-blue-500/15 flex items-center justify-center"><Icons.Plus size={17} strokeWidth={2.5} /></span>
                        <span className="text-[12.5px] font-bold">New list</span>
                    </button>
                    <button onClick={() => { setNewKind('pack'); setNewListName(''); }} data-new-starter-pack className="w-full flex items-center gap-2.5 px-2.5 h-[46px] text-pink-300 text-left">
                        <span className="w-9 h-9 rounded-xl bg-pink-500/15 flex items-center justify-center"><Icons.Sparkles size={16} strokeWidth={2.25} /></span>
                        <span className="text-[12.5px] font-bold">New starter pack</span>
                    </button>
                </> : (
                    <div className="flex items-center gap-2 px-2.5 h-[50px]">
                        <input autoFocus value={newListName} onChange={e => setNewListName(e.target.value)} maxLength={newKind === 'pack' ? 50 : 64} placeholder={newKind === 'pack' ? 'Starter pack name' : 'List name'}
                            aria-label={newKind === 'pack' ? 'Starter pack name' : 'List name'}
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
        </>;

    const historyTab = () => <>
        <button onClick={() => setHistoryOn(!historyOn)} aria-pressed={historyOn} aria-label="Keep history" disabled={manage}
            className="rounded-xl bg-white/5 border border-white/5 flex items-center gap-2.5 px-3 h-[46px] text-left disabled:opacity-40 transition-opacity">
            <Icons.History size={16} className="text-zinc-400" />
            <span className="flex-1 leading-tight"><span className="block text-[12px] font-bold text-white">Keep history</span><span className="block text-[9.5px] text-zinc-500">Only on this device · last {HISTORY_MAX} posts</span></span>
            <Toggle on={historyOn} />
        </button>
        {history.length === 0
            ? <Empty icon={Icons.History} title={historyOn ? 'Nothing here yet' : 'History is off'} text={historyOn ? 'Posts you look at will show up here, newest first.' : 'Turn it on to find again the posts you saw.'} />
            : historyGroups.map(([label, entries]) => (
                <React.Fragment key={label}>
                    <Label>{label}</Label>
                    <Card>{entries.map(h => <HistoryRow key={h.uri} entry={h} manage={manage} selected={selected.has(h.uri)} onClick={() => manage ? toggle(h.uri) : openPost(h.uri)} />)}</Card>
                </React.Fragment>
            ))}
    </>;

    return (
        <div className={`absolute inset-0 flex items-end overflow-hidden pointer-events-none ${side ? 'z-[69] justify-end p-3' : 'sheet-place z-[160] justify-center'}`}>
            <style>{SLIDE_KEYFRAMES}</style>
            {!side && <div className={`absolute inset-0 bg-black/55 backdrop-blur-[6px] pointer-events-auto transition-opacity duration-[400ms] ease-out ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />}
            <div
                ref={drawerRef}
                // A big screen: a column at the far right, beside the page (docs/specs/desktop.md).
                role={side ? 'region' : 'dialog'}
                aria-modal={side ? undefined : true}
                data-side-panel={side ? 'library' : undefined}
                aria-label="Library"
                data-library
                className={`relative flex flex-col pointer-events-auto overflow-hidden border-white/10 ${side
                    ? `h-full rounded-[28px] desk-glass border desk-panel ${isAnimating ? 'translate-x-0' : 'translate-x-[calc(100%+24px)]'}`
                    : `sheet w-full md:max-w-md h-[calc(100dvh-44px-var(--sat))] rounded-t-[35px] bg-[#0a0a0a]/75 backdrop-blur-3xl border-t transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}`}
            >
                <div className="px-3 pt-2.5 pb-2.5 flex-shrink-0">
                    {!side && <SheetGrip from={10} space={16} />}
                    {openList ? (
                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 h-10">
                            <div className="justify-self-start"><RoundButton label="Back" onClick={() => setOpenList(null)}><Icons.ArrowLeft size={17} /></RoundButton></div>
                            <div className="min-w-0 max-w-[220px] text-center text-[13px] font-black text-white truncate">{openList.name}</div>
                            <div className="justify-self-end"><RoundButton label="Close" onClick={onClose}><Icons.X size={17} /></RoundButton></div>
                        </div>
                    ) : manage ? (
                        // Equal sides, so the title is always centred (owner 2026-12-08).
                        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 h-10" data-library-manage-header>
                            <div className="justify-self-start"><PillButton onClick={() => { setManage(false); setSelected(new Set()); }}>Cancel</PillButton></div>
                            <div className="text-center leading-tight min-w-0" data-library-manage-title><div className="text-[13px] font-black text-white">{manageTitle.title}</div><div className="text-[10.5px] text-zinc-400 truncate">{manageTitle.sub}</div></div>
                            <div className="justify-self-end">
                                {tab === 'Lists'
                                    ? <PillButton filled onClick={() => setManage(false)}>Done</PillButton>
                                    : <PillButton filled={allOn} label={allOn ? 'Select none' : 'Select all'} onClick={() => setSelected(allOn ? new Set() : new Set(selectable))}>All</PillButton>}
                            </div>
                        </div>
                    ) : (
                        // Big screens: equal sides, so the tabs are centred with two buttons at one of them (owner 2026-12-27).
                        <div className="flex items-center justify-between h-10 desk:grid desk:grid-cols-[1fr_auto_1fr] desk:gap-1.5">
                            <div className="flex items-center gap-1.5">
                            <button onClick={() => canManage && setManage(true)} aria-label="Manage" disabled={!canManage}
                                className="w-9 h-9 flex-shrink-0 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white active:scale-90 transition-all disabled:opacity-30">
                                <Icons.SquareCheckBig size={17} />
                            </button>
                            <SideModeButton id="library" className="desk:w-9 desk:h-9" />
                            </div>
                            <LibraryTabs active={tab} onChange={setTab} />
                            <div className="justify-self-end"><RoundButton label="Close" onClick={onClose}><Icons.X size={17} /></RoundButton></div>
                        </div>
                    )}
                </div>

                {/* The content scrolls inside a rounded box, so its corners stay round while scrolling. */}
                <div className="flex-1 min-h-0 px-3 pb-[calc(12px+env(safe-area-inset-bottom))]" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
                    <div ref={scrollRef} onScroll={onScroll} data-library-scroll className="h-full overflow-y-auto no-scrollbar rounded-xl" style={{ paddingBottom: bottomRoom }}>
                        <div
                            key={openList ? `list:${openList.uri}` : tab}
                            className="flex flex-col gap-2.5 [&>*]:flex-shrink-0"
                            style={slideFrom && !openList ? { animation: `library-from-${slideFrom} ${SLIDE_MS}ms ${EASE}` } : undefined}
                        >
                            {openList ? <ListView list={openList} onPatch={(c) => patchList(openList.uri, c)} onUserClick={onUserClick} onToast={showToast} />
                                : tab === 'Saved' ? <>
                                    <div className="flex items-center gap-2 px-1 h-4 text-[10.5px] text-zinc-500"><Icons.Lock size={12} /><span>Only you see them · also in the Bluesky app</span></div>
                                    {postsTab('Saved')}
                                </>
                                : tab === 'Likes' ? postsTab('Likes')
                                : tab === 'Lists' ? listsTab()
                                : historyTab()}
                        </div>
                    </div>
                </div>

                {showFilters && (
                    <div className="absolute inset-x-0 bottom-[calc(20px+env(safe-area-inset-bottom))] z-20 flex justify-center pointer-events-none">
                        <div className="pointer-events-auto"><FilterPill value={activeFilter} onChange={(f) => { filterPages.current = 0; setFilter(prev => ({ ...prev, [tab]: f })); scrollRef.current?.scrollTo({ top: 0 }); }} /></div>
                    </div>
                )}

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
                {confirm && <Confirm title={confirm.title} text={confirm.text} action={confirm.action} onNo={() => setConfirm(null)} onYes={() => { const run = confirm.run; setConfirm(null); run(); }} />}
            </div>
        </div>
    );
};

export default LibraryDrawer;
