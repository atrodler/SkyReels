import React, { useState, useEffect, useRef, forwardRef, useImperativeHandle, useMemo } from 'react';
import { swipeShouldClose, type SwipeSample } from '../../utils/swipeClose';
import { useGestures } from '../../hooks/useGestures';
import { RefreshIndicator } from '../shared/RefreshIndicator';
import { Icons, type IconName } from '../../constants';
import { getNotifications, markNotificationsSeen } from '../../services/atp';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../hooks/useQueries';
import { notifTime } from '../../services/mappers';
import { Notification, User } from '../../types';
import { useModerationOpts } from '../../hooks/usePreferences';
import { isNotificationFiltered } from '../../utils/moderation';
import { useStoreSetters, useUIState } from '../../store/useAppStore';
import { groupNotifications, groupPeople, rowLines, type NotifFilter, type NotifGroup } from '../../utils/notificationGroups';
import { GroupTile } from './GroupTile';
import NotificationDetails from './NotificationDetails';

/** Filters at the bottom (owner 2026-12-11): Explore's glass bar, icons only, the chosen one with its name. */
const FILTERS: { id: NotifFilter; label: string; icon: IconName }[] = [
    { id: 'all', label: 'All', icon: 'Layers' },
    { id: 'likes', label: 'Likes', icon: 'Heart' },
    { id: 'replies', label: 'Replies', icon: 'MessageCircle' },
    { id: 'reposts', label: 'Reposts', icon: 'Repeat2' },
    { id: 'quotes', label: 'Quotes', icon: 'Quote' },
    { id: 'mentions', label: 'Mentions', icon: 'AtSign' },
    { id: 'follows', label: 'Follows', icon: 'UserPlus' },
];

interface NotificationsMenuProps {
    isOpen: boolean;
    onClose: () => void;
    onNotificationClick?: (notif: Notification) => void;
    /** A photo opens that person's card. */
    onUserClick?: (user: Notification['user']) => void;
    /** A repost's "See it": that person's profile. */
    onOpenProfile?: (user: User) => void;
    /** The details drawer's "Open post". */
    onOpenPost?: (notif: Notification) => void;
}

/** Readable and modern: San Francisco on Apple devices, Inter (much like it) elsewhere. */
const NOTIF_FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", Inter, system-ui, sans-serif';

const NotificationsMenu = forwardRef<HTMLDivElement, NotificationsMenuProps>(({ isOpen, onClose, onNotificationClick, onUserClick, onOpenProfile, onOpenPost }, ref) => {
    // Internal Gesture State (For Closing)
    // The finger's sideways drag moves the panel directly (no re-render of the list on every move).
    const dragXRef = useRef(0);
    const dragSamplesRef = useRef<SwipeSample[]>([]);
    const [isDragging, setIsDragging] = useState(false);
    const dragStartRef = useRef<{ x: number; y: number } | null>(null);
    const dragAxisRef = useRef<'x' | 'y' | null>(null);

    // Data State
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(false);
    const [activeFilter, setActiveFilter] = useState<NotifFilter>('all');
    // The row whose details are open (the drawer's open flag is in the store: it counts as a drawer).
    const [detailsGroup, setDetailsGroup] = useState<NotifGroup | null>(null);
    const { setIsNotifDetailsOpen } = useStoreSetters();
    const { isNotifDetailsOpen } = useUIState();
    const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

    const menuRef = useRef<HTMLDivElement>(null);
    useImperativeHandle(ref, () => menuRef.current!);

    // Older ones load in batches while scrolling down, with no limit (owner 2026-12-11).
    const [cursor, setCursor] = useState<string | undefined>();
    const [loadingMore, setLoadingMore] = useState(false);
    const loadingMoreRef = useRef(false);
    const queryClient = useQueryClient();

    const fetchNotifs = async () => {
        // Only show loader if we don't have data yet
        if (!hasLoadedOnce) setLoading(true);
        try {
            const { notifications: newNotifs, cursor: next } = await getNotifications();
            setNotifications(newNotifs);
            setCursor(next);
            // Mark as seen after loading: the bell's red dot goes away.
            if (newNotifs.length > 0) {
                queryClient.setQueryData(queryKeys.unreadNotifications(), 0);
                markNotificationsSeen().then(() => queryClient.invalidateQueries({ queryKey: queryKeys.unreadNotifications() }));
            }
        } catch (e) {
            console.error('Failed to load notifications', e);
        } finally {
            setLoading(false);
            setHasLoadedOnce(true);
        }
    };

    const loadMore = async () => {
        if (!cursor || loadingMoreRef.current) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
        try {
            const { notifications: older, cursor: next } = await getNotifications(cursor);
            setNotifications((prev) => {
                const seen = new Set(prev.map((n) => n.id));
                return [...prev, ...older.filter((n) => !seen.has(n.id))];
            });
            setCursor(next);
        } catch (e) {
            console.error('Failed to load more notifications', e);
        } finally {
            loadingMoreRef.current = false;
            setLoadingMore(false);
        }
    };
    // A short list (or a filter with little in the loaded batches) can't be scrolled: keep loading.
    useEffect(() => {
        if (!isOpen || !hasLoadedOnce || !cursor) return;
        // Measured a moment later: Tailwind (CDN) styles new rows asynchronously, so right after a render
        // the height can still be wrong.
        const t = setTimeout(() => {
            const el = listScrollRef.current;
            if (el && el.scrollHeight - el.clientHeight < 600) loadMore();
        }, 150);
        return () => clearTimeout(t);
    }, [isOpen, hasLoadedOnce, cursor, notifications, activeFilter]);
    const onListScroll = (e: React.UIEvent<HTMLElement>) => {
        const el = e.currentTarget;
        if (el.scrollHeight - el.scrollTop - el.clientHeight < 600) loadMore();
    };

    // Fetch Notifications when opened
    useEffect(() => {
        if (isOpen) fetchNotifs();
    }, [isOpen]);

    const listScrollRef = useRef<HTMLDivElement>(null);
    const { pull, isRefreshing, pullTransform, pullTransitionCss, pullTarget, pullHandlers } = useGestures(fetchNotifs, listScrollRef, false);

    // --- GESTURE HANDLING (swipe right to close) ---
    // Owner 2026-12-17: closing needed too long a swipe. It now closes past 60 px, or with a quick flick, and the
    // panel follows the finger without re-drawing the list on every move.
    const setPanelX = (x: number) => { if (menuRef.current) (menuRef.current as HTMLElement).style.transform = `translateX(${x}px)`; };
    const handleTouchStart = (e: React.TouchEvent) => {
        dragStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        dragAxisRef.current = null;
        dragXRef.current = 0;
        dragSamplesRef.current = [{ x: e.touches[0].clientX, t: e.timeStamp }];
        setIsDragging(true);
        if (menuRef.current) {
            menuRef.current!.style.transition = 'none';
        }
    };

    const handleTouchMove = (e: React.TouchEvent) => {
        const start = dragStartRef.current;
        if (!start) return;
        const dx = e.touches[0].clientX - start.x;
        const dy = e.touches[0].clientY - start.y;

        // Which way, on the first meaningful movement: sideways wins unless it is clearly vertical.
        if (!dragAxisRef.current && (Math.abs(dx) > 6 || Math.abs(dy) > 8)) {
            dragAxisRef.current = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
        }
        if (dragAxisRef.current !== 'x') return; // vertical: the list scrolls as usual
        dragXRef.current = Math.max(0, dx);
        setPanelX(dragXRef.current);
        const samples = dragSamplesRef.current;
        samples.push({ x: e.touches[0].clientX, t: e.timeStamp });
        if (samples.length > 6) samples.shift();
    };

    const handleTouchEnd = () => {
        const close = dragAxisRef.current === 'x' && swipeShouldClose(dragXRef.current, dragSamplesRef.current);
        setIsDragging(false);
        dragStartRef.current = null;
        dragAxisRef.current = null;
        dragXRef.current = 0;
        if (menuRef.current) {
            menuRef.current!.style.transition = '';
        }
        if (close) onClose();
    };

    // A touch can end without touchend: the phone's back gesture (or anything
    // else that takes over the touch) sends touchcancel instead. Without this
    // the panel stayed "held" on screen after closing, with no X, and the next
    // back acted on whatever was underneath.
    const resetDrag = () => {
        setIsDragging(false);
        dragStartRef.current = null;
        dragAxisRef.current = null;
        dragXRef.current = 0;
        if (menuRef.current) {
            menuRef.current!.style.transition = '';
            menuRef.current!.style.transform = '';
        }
    };
    useEffect(() => { if (!isOpen) resetDrag(); }, [isOpen]);

    // What the account's moderation leaves out (muted / blocked accounts, muted words...), like Bluesky.
    const moderationOpts = useModerationOpts(isOpen);
    const shownNotifications = useMemo(() => notifications.filter((n) => !isNotificationFiltered(n.raw, moderationOpts)), [notifications, moderationOpts]);
    const groups = useMemo(() => groupNotifications(shownNotifications, activeFilter), [shownNotifications, activeFilter]);
    const newGroups = groups.filter((g) => g.unread);
    const earlierGroups = groups.filter((g) => !g.unread);

    const unreadCount = shownNotifications.filter(n => !n.isRead).length;

    // The details close with the panel (closing it from anywhere).
    useEffect(() => { if (!isOpen && isNotifDetailsOpen) setIsNotifDetailsOpen(false); }, [isOpen]);

    /** One thing: straight to it, as before. More: the details drawer. */
    const openGroup = (g: NotifGroup) => {
        if (g.items.length === 1) { onNotificationClick?.(g.items[0]); return; }
        setDetailsGroup(g);
        setIsNotifDetailsOpen(true);
    };

    const groupRow = (g: NotifGroup) => {
        const people = groupPeople(g);
        const lines = rowLines(g);
        return (
            <div
                key={g.key}
                role="button"
                tabIndex={0}
                data-notif-group={g.kind}
                data-unread={g.unread || undefined}
                onClick={() => openGroup(g)}
                className={`relative flex items-center gap-3 pl-3 pr-3 py-3 cursor-pointer active:bg-white/5 transition-colors ${g.unread ? 'bg-blue-500/[0.07]' : ''}`}
            >
                {/* The time, on the line above the row, on the right (owner 2026-12-12): the line, "↓ 2h", then a
                    short piece of line. Drawn over the row's edge, so the row is no taller. */}
                <div data-notif-time-line aria-hidden="true" className="absolute inset-x-0 top-0 -translate-y-1/2 flex items-center gap-1 pointer-events-none z-[1]" style={{ fontFamily: NOTIF_FONT }}>
                    <span className="flex-1 h-px bg-white/[0.09]" />
                    <span data-notif-row-time className="flex items-center gap-[1px] text-[9px] leading-none font-medium text-zinc-500 whitespace-nowrap">
                        <Icons.ArrowDown size={8} strokeWidth={2.5} />{notifTime(g.items[0].indexedAt)}
                    </span>
                    <span className="w-3 h-px bg-white/[0.09] shrink-0" />
                </div>
                <GroupTile group={g} size={52} badge />
                {/* The middle, by kind (owner 2026-12-12, round 7): 3 lines at most — who, what on what (grey),
                    their words (white). 12/16 px, the grey lines 11/15 px (owner 2026-12-15: a little smaller), in the system's font on Apple devices (SF), else
                    Inter (owner 2026-12-12: a little bigger, iOS-like). */}
                <div className="flex-1 min-w-0 self-center" data-notif-layout={lines.layout} style={{ fontFamily: NOTIF_FONT }}>
                    <div
                        data-notif-title
                        className={`text-[12px] leading-[16px] ${lines.headWrap ? '' : 'truncate'}`}
                        style={lines.headWrap ? { display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' } : undefined}
                    >
                        {lines.head.map((seg, i) => seg.b
                            ? <b key={i} className="font-semibold text-white">{seg.t}</b>
                            : <span key={i} className="text-zinc-500">{seg.t}</span>)}
                    </div>
                    {lines.context && (
                        <div data-notif-context className="flex items-center gap-0.5 min-w-0 text-[11px] leading-[15px] text-zinc-500 mt-[2px]">
                            {lines.arrow && <Icons.CornerDownRight size={12} strokeWidth={2} className="text-zinc-600 shrink-0" />}
                            <span className="truncate">{lines.context}</span>
                        </div>
                    )}
                    {lines.text && (
                        <div
                            data-notif-summary
                            className="text-[12px] leading-[16px] text-white mt-[2px]"
                            style={{ display: '-webkit-box', WebkitLineClamp: lines.textLines, WebkitBoxOrient: 'vertical', overflow: 'hidden', wordBreak: 'break-word' }}
                        >
                            {lines.textBy && <span className="text-zinc-400">{lines.textBy} </span>}{lines.text}
                        </div>
                    )}
                    {!!lines.more && (
                        <div data-notif-more className="flex items-center gap-0.5 text-[11px] leading-[15px] font-semibold text-zinc-300 mt-[3px]">
                            And {lines.more} more<Icons.ChevronRight size={13} strokeWidth={2.5} />
                        </div>
                    )}
                </div>
                {/* Who: always in the same place on the right (owner); no "+n more". The time moved to the line
                    above the row, so the faces fill the column: 44 px (owner 2026-12-12). One person: their
                    photo opens their card. The column is only as wide as its faces, so the text gets the rest (owner
                    2026-12-12), with the row's 12 px gap as the margin. */}
                <div className="self-center shrink-0 flex justify-end">
                    {people.length === 1 ? (
                        <button
                            type="button"
                            data-notif-avatar
                            aria-label={`Open ${people[0].displayName || people[0].handle}'s profile`}
                            onClick={(e) => { e.stopPropagation(); onUserClick?.(people[0]); }}
                            className="rounded-full active:scale-95 transition-transform"
                        >
                            <img src={people[0].avatarUrl} alt="" width={44} height={44} className="w-[44px] h-[44px] rounded-full object-cover border-[3px] border-[#0b0b0b]" />
                        </button>
                    ) : (
                        <span className="flex" data-notif-faces>
                            {people.slice(0, 3).map((u, i) => (
                                <img key={u.id} src={u.avatarUrl} alt="" width={44} height={44} className="w-[44px] h-[44px] rounded-full object-cover border-[3px] border-[#0b0b0b] relative" style={{ marginLeft: i ? -20 : 0, zIndex: 3 - i }} />
                            ))}
                        </span>
                    )}
                </div>
            </div>
        );
    };
    const sectionTitle = (t: string) => <div className="px-4 pt-2.5 pb-2 text-[9.5px] font-black uppercase tracking-[0.15em] text-gray-500">{t}</div>;

    return (
        <div className={`absolute inset-0 z-[70] overflow-hidden desk:pointer-events-none ${!isOpen ? 'pointer-events-none' : 'pointer-events-auto'}`}>
            {/* Backdrop */}
            <div
                className={`absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-[opacity,visibility] duration-500 will-change-[opacity] backdrop-layer desk:hidden ${isOpen ? 'opacity-100' : 'opacity-0 invisible'}`}
                onClick={onClose}
            />

            {/* Menu Panel - Slides from RIGHT */}
            <div
                ref={menuRef}
                data-side-panel="notifications"
                className={`absolute inset-y-0 right-0 w-full max-w-[380px] ${isOpen ? 'desk:pointer-events-auto' : ''} desk:inset-y-3 desk:right-3 desk:max-w-none desk:rounded-[28px] desk:border desk:overflow-hidden desk:shadow-none bg-[#050505]/85 backdrop-blur-3xl saturate-150 desk-glass-over border-l border-white/10 text-white flex flex-col shadow-[-10px_0_40px_rgba(0,0,0,0.5)] transform transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] desk-panel will-change-transform ${isOpen && !isDragging ? 'translate-x-0 opacity-100' : 'translate-x-[110%] opacity-0 invisible'}`}
                style={isDragging && isOpen ? { transform: 'translateX(0px)', opacity: 1, visibility: 'visible' } : undefined}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onTouchCancel={resetDrag}
            >
                {/* Header Row */}
                <div className="flex-shrink-0 px-4 pt-[calc(7px+var(--sat))] pb-2 z-20 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <h1 className="text-lg font-black tracking-tight text-white">Notifications</h1>
                        {unreadCount > 0 && (
                            <div className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full shadow-[0_0_10px_rgba(239,68,68,0.4)] leading-none">{unreadCount}</div>
                        )}
                    </div>

                    {/* Spacer for global fixed Notifications button */}
                    <div className="w-[40px] h-[40px] flex-shrink-0 desk:hidden" />
                    <button onClick={onClose} aria-label="Close notifications" className="hidden desk:flex w-7 h-7 my-1.5 rounded-full bg-white/5 items-center justify-center text-zinc-400 hover:text-white transition-colors"><Icons.X size={15} strokeWidth={3} /></button>
                </div>

                {/* Scrollable Content */}
                <div className="flex-1 min-h-0 relative flex flex-col">
                <RefreshIndicator pull={pull} isRefreshing={isRefreshing} />
                <div
                    ref={listScrollRef}
                    className="flex-1 overflow-y-auto no-scrollbar pb-[calc(76px+var(--sab))]"
                    onScroll={onListScroll}
                    style={{ transform: pullTransform(), transition: pullTransitionCss }}
                    {...pullTarget}
                    {...pullHandlers}
                >

                    {loading && !hasLoadedOnce ? (
                        <div className="flex flex-col items-center justify-center h-40 gap-3 opacity-50">
                            <Icons.Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                            <span className="text-[10px] font-black uppercase tracking-[0.2em]">Checking...</span>
                        </div>
                    ) : (
                        <div className="flex flex-col pt-1.5">
                            {newGroups.length > 0 && sectionTitle('New')}
                            {newGroups.map(groupRow)}
                            {earlierGroups.length > 0 && newGroups.length > 0 && sectionTitle('Earlier')}
                            {earlierGroups.map(groupRow)}

                            {loadingMore && (
                                <div data-notif-loading-more className="flex justify-center py-4 opacity-60"><Icons.Loader2 className="w-5 h-5 animate-spin text-blue-500" /></div>
                            )}

                            {groups.length === 0 && !cursor && (
                                <div className="p-12 text-center flex flex-col items-center justify-center opacity-30 mt-10">
                                    <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4 border border-white/5">
                                        <Icons.BellOff size={24} className="text-gray-400" />
                                    </div>
                                    <span className="text-gray-500 text-[10px] font-black uppercase tracking-[0.2em]">No notifications</span>
                                </div>
                            )}
                        </div>
                    )}
                </div>
                {/* Filters: centred at the bottom, Explore's topic bar (owner 2026-12-11). */}
                <div className="absolute inset-x-0 bottom-0 h-[calc(90px+var(--sab))] bg-gradient-to-t from-black/80 to-transparent pointer-events-none" />
                <div className="absolute inset-x-0 bottom-[calc(12px+var(--sab))] flex justify-center px-3 pointer-events-none">
                    <div role="tablist" aria-label="Notification filters" data-notif-filters className="h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center px-1 shadow-[0_8px_30px_rgba(0,0,0,0.45)] pointer-events-auto">
                        {FILTERS.map((f) => {
                            const on = activeFilter === f.id;
                            const Icon = Icons[f.icon];
                            return (
                                <button
                                    key={f.id}
                                    type="button"
                                    role="tab"
                                    aria-selected={on}
                                    aria-label={f.label}
                                    onClick={() => setActiveFilter(f.id)}
                                    className={`h-[32px] shrink-0 rounded-full flex items-center justify-center gap-1.5 text-[12px] font-bold transition-colors duration-200 active:scale-95 ${on ? 'px-3 bg-white text-black' : 'w-[34px] text-gray-300'}`}
                                >
                                    <Icon size={15} />{on && f.label}
                                </button>
                            );
                        })}
                    </div>
                </div>
                </div>
            </div>
            <NotificationDetails
                group={detailsGroup}
                isOpen={isNotifDetailsOpen && isOpen}
                onClose={() => setIsNotifDetailsOpen(false)}
                onOpenItem={(n) => onNotificationClick?.(n)}
                onUserClick={(u) => onUserClick?.(u)}
                onOpenProfile={(u) => onOpenProfile?.(u)}
                onOpenPost={(n) => onOpenPost?.(n)}
            />
        </div>
    );
});

export default React.memo(NotificationsMenu);
