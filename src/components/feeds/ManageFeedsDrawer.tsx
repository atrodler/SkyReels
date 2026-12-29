import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useDesktop } from '../../utils/desktop';
import { useSideMode } from '../../utils/sideMode';
import SideModeButton from '../shared/SideModeButton';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import type { Feed } from '../../types';
import { Icons } from '../../constants';

interface ManageFeedsDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    feeds: Feed[];
    onFeedsChange: (feeds: Feed[]) => void;
    onFeedInfo?: (feed: Feed) => void;
    onFeedSelect?: (feedName: string) => void;
    /** Opens Home's Following feed. */
    onOpenFollowing?: () => void;
    onDiscoverFeeds?: () => void;
    /** Called when the drawer closes with feeds pinned, unpinned, moved or removed: the new list and the feeds it opened with. */
    onSave?: (feeds: Feed[], openedWith: Feed[]) => void;
}

/** Home's Following feed, listed first (owner 2026-12-16): it can be opened and its info seen, never edited or
 *  moved (it is Home's own tab, not a saved feed). Its info is FeedInfoModal's `kind: 'following'` view. */
const FOLLOWING_FEED = {
    id: 'following', kind: 'following', name: 'Following', icon: 'Users',
    description: 'Posts from the people you follow.',
} as Feed; // No uri: it is not a Bluesky feed.

const ROUND = 'w-9 h-9 flex-shrink-0 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-zinc-300 hover:text-white active:scale-90 transition-all';

/** What is stored: order, pins, which feeds. */
const layoutOf = (feeds: Feed[]) => JSON.stringify(feeds.map(f => [f.uri ?? f.id, !!f.viewerState?.isPinned]));

const ManageFeedsDrawer: React.FC<ManageFeedsDrawerProps> = ({ isOpen, onClose, feeds, onFeedsChange, onFeedInfo, onFeedSelect, onOpenFollowing, onDiscoverFeeds, onSave }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);

    // Modes
    const [isManageMode, setIsManageMode] = useState(false);
    const [selectedFeedIds, setSelectedFeedIds] = useState<Set<string>>(new Set());

    // Undo / Snapshot State
    const initialFeedsRef = useRef<Feed[]>([]);
    const openedWithRef = useRef<Feed[]>([]);
    const feedsRef = useRef(feeds);
    feedsRef.current = feeds;

    // Drag State (Drawer)
    const drawerRef = useRef<HTMLDivElement>(null);
    const scrollRef = useRef<HTMLDivElement>(null);

    // Reordering (owner 2026-12-21): the grip moves its row at once — no long press — and the row keeps its own size
    // while it follows the finger; it stays inside its group (Pinned or More Feeds). The browser's own drag-and-drop
    // waited for a long press on a phone and drew a resized copy of the row.
    const [drag, setDrag] = useState<{ id: string; from: number; min: number; max: number; step: number; dy: number } | null>(null);
    const draggedIndex = drag ? drag.from : null;
    const dragStart = useRef({ y: 0, scroll: 0, lastY: 0, frame: 0 });

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;

        if (isOpen) {
            setIsRendered(true);
            setIsManageMode(false);
            setSelectedFeedIds(new Set());

            const sorted = getSortedFeeds(feeds);
            if (JSON.stringify(sorted.map(f => f.id)) !== JSON.stringify(feeds.map(f => f.id))) {
                onFeedsChange(sorted);
            }
            openedWithRef.current = sorted;

        } else if (isRendered) {
            // Owner 2026-12-13: pins and order came back after reopening the app; they were never stored.
            if (layoutOf(feedsRef.current) !== layoutOf(openedWithRef.current)) onSave?.(feedsRef.current, openedWithRef.current);
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400); // 400ms
        }

        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    // Not while a feed is being reordered.
    const side = useSideMode('myfeeds');
    /** Big screens (owner 2026-12-26): Library's small round buttons — edit and side mode left, close right; Cancel / Save only while editing. */
    const roundButtons = useDesktop() && !isManageMode;
    useSheetDrag(drawerRef, isRendered && draggedIndex === null && !side, onClose);
    /** What was chosen opens beside it; as a drawer it makes way. */
    const closeUnlessSide = () => { if (!side) onClose(); };

    const getSortedFeeds = (currentFeeds: Feed[]) => {
        const followingFeed = currentFeeds.find(f => f.id === 'feed1');
        const pinnedFeeds = currentFeeds.filter(f => f.viewerState?.isPinned && f.id !== 'feed1');
        const unpinnedFeeds = currentFeeds.filter(f => !f.viewerState?.isPinned && f.id !== 'feed1');

        return followingFeed ? [followingFeed, ...pinnedFeeds, ...unpinnedFeeds] : [...pinnedFeeds, ...unpinnedFeeds];
    };

    // Pinning moves the feed up to Pinned (unpinning, down to More Feeds) but the view stays where it was (owner
    // 2026-12-21: to pin the next feed right there): the row after it keeps its place on the screen.
    const keepView = useRef<{ id: string; top: number } | null>(null);
    const keepViewAround = (feedId: string) => {
        const box = scrollRef.current;
        const i = feeds.findIndex(f => f.id === feedId);
        const neighbour = feeds[i + 1] ?? feeds[i - 1];
        const el = neighbour && box?.querySelector<HTMLElement>(`[data-feed-row="${CSS.escape(neighbour.id)}"]`);
        keepView.current = el && box ? { id: neighbour.id, top: el.getBoundingClientRect().top } : null;
    };
    useLayoutEffect(() => {
        const keep = keepView.current;
        const box = scrollRef.current;
        if (!keep || !box) return;
        keepView.current = null;
        const el = box.querySelector<HTMLElement>(`[data-feed-row="${CSS.escape(keep.id)}"]`);
        if (el) box.scrollTop += el.getBoundingClientRect().top - keep.top;
    }, [feeds]);

    const toggleSelection = (feedId: string) => {
        if (feedId === 'feed1') return;
        const newSet = new Set(selectedFeedIds);
        if (newSet.has(feedId)) newSet.delete(feedId);
        else newSet.add(feedId);
        setSelectedFeedIds(newSet);
    };

    const deleteSelected = () => {
        const remaining = feeds.filter(f => !selectedFeedIds.has(f.id));
        onFeedsChange(remaining);
        setSelectedFeedIds(new Set());
    };

    const bulkTogglePin = () => {
        const selectedFeeds = feeds.filter(f => selectedFeedIds.has(f.id));
        if (selectedFeeds.length === 0) return;
        const allPinned = selectedFeeds.every(f => f.viewerState?.isPinned);
        const targetState = !allPinned;

        const updated = feeds.map(f => {
            if (selectedFeedIds.has(f.id)) {
                return { ...f, viewerState: { ...f.viewerState, isPinned: targetState } };
            }
            return f;
        });

        onFeedsChange(getSortedFeeds(updated));
        setSelectedFeedIds(new Set());
    };

    const handleIndividualPinToggle = (feedId: string, e: React.MouseEvent) => {
        e.stopPropagation();
        if (feedId === 'feed1') return;
        keepViewAround(feedId);
        const updated = feeds.map(f => {
            if (f.id === feedId) {
                return { ...f, viewerState: { ...f.viewerState, isPinned: !f.viewerState?.isPinned } };
            }
            return f;
        });
        onFeedsChange(getSortedFeeds(updated));
    };

    const dragTarget = drag ? Math.max(drag.min, Math.min(drag.max, drag.from + Math.round(drag.dy / drag.step))) : -1;
    const updateDrag = () => {
        const box = scrollRef.current;
        if (!box) return;
        const st = dragStart.current;
        setDrag((d) => d && { ...d, dy: Math.max((d.min - d.from) * d.step, Math.min((d.max - d.from) * d.step, st.lastY - st.y + box.scrollTop - st.scroll)) });
    };
    const handleGripDown = (e: React.PointerEvent, index: number) => {
        const feed = feeds[index];
        if (!feed || feed.id === 'feed1' || e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        const row = scrollRef.current?.querySelector<HTMLElement>(`[data-feed-row="${CSS.escape(feed.id)}"]`);
        const pinned = !!feed.viewerState?.isPinned;
        let min = index, max = index;
        while (min > 0 && feeds[min - 1].id !== 'feed1' && !!feeds[min - 1].viewerState?.isPinned === pinned) min--;
        while (max < feeds.length - 1 && !!feeds[max + 1].viewerState?.isPinned === pinned) max++;
        dragStart.current = { y: e.clientY, lastY: e.clientY, scroll: scrollRef.current?.scrollTop ?? 0, frame: 0 };
        setDrag({ id: feed.id, from: index, min, max, step: (row?.offsetHeight ?? 60) + 6, dy: 0 });
        // Near the top or bottom of the list, it scrolls by itself while the finger is held there.
        const tick = () => {
            const box = scrollRef.current;
            if (box) {
                const r = box.getBoundingClientRect();
                const y = dragStart.current.lastY;
                const speed = y < r.top + 56 ? -8 : y > r.bottom - 56 ? 8 : 0;
                if (speed) { box.scrollTop += speed; updateDrag(); }
            }
            dragStart.current.frame = requestAnimationFrame(tick);
        };
        dragStart.current.frame = requestAnimationFrame(tick);
    };
    const handleGripMove = (e: React.PointerEvent) => {
        if (!drag) return;
        dragStart.current.lastY = e.clientY;
        updateDrag();
    };
    const handleGripUp = () => {
        cancelAnimationFrame(dragStart.current.frame);
        if (!drag) return;
        if (dragTarget !== drag.from) {
            const next = [...feeds];
            const [moved] = next.splice(drag.from, 1);
            next.splice(dragTarget, 0, moved);
            onFeedsChange(next);
        }
        setDrag(null);
    };
    useEffect(() => () => cancelAnimationFrame(dragStart.current.frame), []);
    const shiftOf = (i: number) => {
        if (!drag) return 0;
        if (i === drag.from) return drag.dy;
        if (drag.from < dragTarget && i > drag.from && i <= dragTarget) return -drag.step;
        if (drag.from > dragTarget && i < drag.from && i >= dragTarget) return drag.step;
        return 0;
    };

    const handleManageToggle = () => {
        if (isManageMode) {
            onFeedsChange(initialFeedsRef.current);
            setIsManageMode(false);
            setSelectedFeedIds(new Set());
        } else {
            initialFeedsRef.current = [...feeds];
            setIsManageMode(true);
        }
    };

    const handleDone = () => {
        setIsManageMode(false);
        setSelectedFeedIds(new Set());
        if (!isManageMode) { onClose(); return; }
        // As a column it can stay open for long: stored now, not when it closes.
        if (side && layoutOf(feeds) !== layoutOf(openedWithRef.current)) { onSave?.(feeds, openedWithRef.current); openedWithRef.current = feeds; }
    };

    const handleFeedClick = (feed: Feed) => {
        if (isManageMode) {
            if (feed.id !== 'feed1') toggleSelection(feed.id);
        } else {
            if (onFeedSelect) {
                onFeedSelect(feed.name!);
                closeUnlessSide();
            }
        }
    };

    const getFeedIcon = (feedName: string, defaultIcon: string) => {
        const name = feedName.toLowerCase();
        if (name.includes('discover') || name.includes('popular')) return Icons.Zap;
        if (name.includes('science') || name.includes('sky')) return Icons.Cloud;
        if (name.includes('for you') || name.includes('mixed')) return Icons.Layers;
        if (name.includes('art') || name.includes('design')) return Icons.Palette;
        if (name.includes('tech') || name.includes('code')) return Icons.Cpu;
        if (name.includes('photo')) return Icons.Camera;
        if (name.includes('garden')) return Icons.Sun;
        if (name.includes('keys')) return Icons.Keyboard;
        if (name.includes('cats') || name.includes('smile')) return Icons.Smile;
        if (name.includes('brutal')) return Icons.Box;
        if (name.includes('video') || name.includes('reel') || name.includes('media')) return Icons.Play;
        if (name.includes('news')) return Icons.Newspaper;
        if (name.includes('hot') || name.includes('trend')) return Icons.Flame;
        return Icons[defaultIcon] || Icons.Hash;
    };

    const getBulkActionState = () => {
        const selectedFeeds = feeds.filter(f => selectedFeedIds.has(f.id));
        if (selectedFeeds.length === 0) return { canPin: false, pinLabel: '' };
        const allPinned = selectedFeeds.every(f => f.viewerState?.isPinned);
        const allUnpinned = selectedFeeds.every(f => !f.viewerState?.isPinned);
        if (allPinned) return { canPin: true, pinLabel: 'Unpin' };
        if (allUnpinned) return { canPin: true, pinLabel: 'Pin' };
        return { canPin: false, pinLabel: '' };
    };

    const bulkState = getBulkActionState();

    if (!isRendered) return null;

    return (
        <div data-side-panel={side ? 'myfeeds' : undefined} className="sheet-place absolute inset-0 z-[160] flex items-end justify-center pointer-events-none">
            <div data-sheet-backdrop className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />

            <div
                ref={drawerRef}
                data-my-feeds
                data-side-sheet
                className={`sheet w-full md:max-w-md bg-[#0a0a0a]/90 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform will-change-transform flex flex-col min-h-[50vh] desk:min-h-0 max-h-[calc(100dvh-70px-var(--sat))] transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div data-sheet-grip className="sheet-grip absolute top-3 left-1/2 -translate-x-1/2 w-10 h-1 bg-white/20 rounded-full pointer-events-none z-20" />

                <div className="h-[60px] flex items-center justify-between px-6 desk:px-4 border-b border-white/5 flex-shrink-0 relative">
                    {roundButtons ? (
                        <div className="flex items-center gap-1.5">
                            <button onClick={handleManageToggle} aria-label="Manage" title="Manage" className={ROUND}><Icons.SquareCheckBig size={17} /></button>
                            <SideModeButton id="myfeeds" className="desk:w-9 desk:h-9" />
                        </div>
                    ) : <button onClick={handleManageToggle} className={`text-[11px] font-bold uppercase tracking-wide px-4 py-1.5 rounded-full shadow-lg transition-all active:scale-95 ${isManageMode ? 'bg-red-500 text-white' : 'bg-white text-black'}`}>
                        {isManageMode ? 'Cancel' : 'Manage'}
                    </button>}
                    <h3 className="text-sm font-black text-white uppercase tracking-wider absolute left-1/2 -translate-x-1/2 pointer-events-none">
                        {isManageMode && selectedFeedIds.size > 0 ? `Selected (${selectedFeedIds.size})` : 'My Feeds'}
                    </h3>
                    {roundButtons ? <button onClick={onClose} aria-label="Close" className={ROUND}><Icons.X size={17} /></button> : <button onClick={handleDone} className="text-[11px] font-bold uppercase tracking-wide px-4 py-1.5 rounded-full shadow-lg transition-all active:scale-95 bg-white text-black">
                        {isManageMode ? 'Save' : 'Done'}
                    </button>}
                </div>

                <div ref={scrollRef} className="flex-1 overflow-y-auto no-scrollbar p-3 [overflow-anchor:none]">
                    <div className={`space-y-1.5 transition-all duration-300 ${isManageMode && selectedFeedIds.size > 0 ? 'pb-[calc(96px+var(--sab))]' : 'pb-[calc(8px+var(--sab))]'}`}>
                        {/* Following: first, above Pinned; opens and shows its info, nothing else (owner 2026-12-16). */}
                        <div data-following-feed onClick={() => { if (!isManageMode) { onOpenFollowing?.(); closeUnlessSide(); } }}
                            className={`relative flex items-center gap-3 p-2.5 rounded-xl border bg-white/5 border-white/10 ${isManageMode ? 'opacity-60' : 'cursor-pointer active:scale-[0.98] transition-all'}`}>
                            {isManageMode && <div className="flex-shrink-0 w-6 flex items-center justify-center"><Icons.Lock size={12} className="text-gray-500" /></div>}
                            <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border bg-blue-500/10 text-blue-400 border-blue-500/20"><Icons.Users size={18} strokeWidth={2} /></div>
                            <div className="min-w-0 flex-1">
                                <h3 className="text-[13px] font-bold truncate leading-tight text-white">{FOLLOWING_FEED.name}</h3>
                                <p className="text-[10px] text-gray-400 truncate leading-tight mt-0.5">{FOLLOWING_FEED.description}</p>
                                <div className="mt-1 text-[9px] font-medium text-gray-600 uppercase tracking-wide">Home tab · built in</div>
                            </div>
                            <div className="flex items-center gap-1 no-drag">
                                {isManageMode
                                    ? <div className="px-2 text-gray-600 text-[8px] font-bold uppercase tracking-tight">Main Tab</div>
                                    : <button aria-label="Following info" onClick={(e) => { e.stopPropagation(); onFeedInfo?.(FOLLOWING_FEED); }} className="p-2 rounded-lg text-gray-600 hover:text-white hover:bg-white/10 transition-colors"><Icons.Info size={18} /></button>}
                            </div>
                        </div>
                        {feeds.map((feed, index) => {
                            const Icon = getFeedIcon(feed.name!, feed.icon!);
                            const isPinned = feed.viewerState?.isPinned;
                            const isSelected = selectedFeedIds.has(feed.id);
                            const isDraggingItem = draggedIndex === index;
                            const isFollowing = feed.id === 'feed1';

                            const showPinnedHeader = index === 0 && isPinned;
                            const showUnpinnedHeader = !isPinned && (index === 0 || feeds[index - 1]?.viewerState?.isPinned);

                            return (
                                <React.Fragment key={feed.id}>
                                    {showPinnedHeader && (
                                        <div className="flex items-center gap-2 pl-2 mb-1 mt-1 opacity-80">
                                            <Icons.Pin size={10} className="text-blue-400" />
                                            <div className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">PINNED</div>
                                        </div>
                                    )}
                                    {showUnpinnedHeader && (
                                        <div className="mt-3 mb-1 pl-2 opacity-60">
                                            <div className="text-[10px] font-bold text-gray-500 uppercase tracking-widest">More Feeds</div>
                                        </div>
                                    )}

                                    <div
                                        data-feed-row={feed.id}
                                        onClick={() => handleFeedClick(feed)}
                                        style={drag ? { transform: `translateY(${shiftOf(index)}px)`, transition: isDraggingItem ? 'none' : 'transform 200ms cubic-bezier(0.32, 0.72, 0, 1)' } : undefined}
                                        className={`feed-item-interactive relative flex items-center gap-3 p-2.5 rounded-xl border ${drag ? '' : 'transition-all'} ${isDraggingItem ? 'z-50 bg-[#1c1c1e] border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.6)]' : isSelected ? 'bg-blue-500/20 border-blue-500/50' : isPinned ? 'bg-white/5 border-white/10' : 'bg-black/20 border-white/5 hover:bg-white/5'} ${!isManageMode ? 'cursor-pointer active:scale-[0.98]' : (!isFollowing ? 'cursor-pointer' : '')}`}
                                    >
                                        {isManageMode && (
                                            <div className="no-drag flex-shrink-0 w-6 flex items-center justify-center">
                                                {isFollowing ? <Icons.Lock size={12} className="text-gray-500" /> : <div className={`w-5 h-5 rounded-md border flex items-center justify-center ${isSelected ? 'bg-blue-500 border-blue-500' : 'border-white/20 bg-transparent'}`}>{isSelected && <Icons.Check size={12} className="text-white" />}</div>}
                                            </div>
                                        )}

                                        <div className="flex-1 flex items-center gap-3 min-w-0">
                                            {feed.avatar ? (
                                                <img src={feed.avatar} alt="" className={`w-9 h-9 rounded-xl object-cover border flex-shrink-0 ${isPinned ? 'border-blue-500/30' : 'border-white/10'}`} />
                                            ) : (
                                                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 border transition-colors ${isPinned ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 'bg-white/5 text-gray-400 border-white/5'}`}>
                                                    <Icon size={18} strokeWidth={2} />
                                                </div>
                                            )}
                                            <div className="min-w-0 flex-1">
                                                <h3 className={`text-[13px] font-bold truncate leading-tight ${isPinned ? 'text-white' : 'text-gray-200'}`}>
                                                    {feed.name}
                                                </h3>
                                                <p className="text-[10px] text-gray-400 truncate leading-tight mt-0.5">
                                                    {feed.description}
                                                </p>

                                                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[9px] font-medium text-gray-600 uppercase tracking-wide">
                                                    <span className="text-blue-400">@{feed.creatorHandle || 'system.app'}</span>
                                                    {feed.type && feed.type !== 'Custom Feed' && (
                                                        <>
                                                            <span className="w-0.5 h-0.5 bg-gray-600 rounded-full shrink-0" />
                                                            <span className="shrink-0">{feed.type}</span>
                                                        </>
                                                    )}
                                                    {feed.subscribers && feed.subscribers !== '0' && (
                                                        <>
                                                            <span className="w-0.5 h-0.5 bg-gray-600 rounded-full shrink-0" />
                                                            <span className="shrink-0">{feed.subscribers} subs</span>
                                                        </>
                                                    )}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1 no-drag">
                                            {isManageMode ? (
                                                isFollowing ? <div className="px-2 text-gray-600 text-[8px] font-bold uppercase tracking-tight">Main Tab</div> : (
                                                    <>
                                                        <button onClick={(e) => handleIndividualPinToggle(feed.id, e)} aria-label={`${isPinned ? "Unpin" : "Pin"} ${feed.name}`} aria-pressed={!!isPinned} className={`p-1.5 rounded-lg transition-colors ${isPinned ? 'text-blue-500' : 'text-gray-600'}`}><Icons.Pin size={16} className={isPinned ? 'fill-current' : ''} /></button>
                                                        <button
                                                            type="button"
                                                            aria-label={`Move ${feed.name}`}
                                                            data-no-sheet-drag
                                                            onPointerDown={(e) => handleGripDown(e, index)}
                                                            onPointerMove={handleGripMove}
                                                            onPointerUp={handleGripUp}
                                                            onPointerCancel={handleGripUp}
                                                            onClick={(e) => e.stopPropagation()}
                                                            className="text-gray-600 p-1.5 touch-none cursor-grab"
                                                        ><Icons.GripVertical size={18} /></button>
                                                    </>
                                                )
                                            ) : <button onClick={(e) => { e.stopPropagation(); onFeedInfo?.(feed); }} className="p-2 rounded-lg text-gray-600 hover:text-white hover:bg-white/10 transition-colors"><Icons.Info size={18} /></button>}
                                        </div>
                                    </div>
                                </React.Fragment>
                            );
                        })}
                    </div>

                    {!isManageMode && (
                        <button onClick={() => { onDiscoverFeeds?.(); onClose(); }} className="w-full py-3.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/5 border-dashed text-blue-400 font-bold text-xs flex items-center justify-center gap-2 mt-4 active:scale-[0.98] transition-all">
                            <Icons.Compass size={18} /> EXPLORE MORE FEEDS
                        </button>
                    )}
                </div>

                {isManageMode && selectedFeedIds.size > 0 && (
                    <div className="absolute bottom-[calc(32px+var(--sab))] left-6 right-6 flex gap-3 z-50 animate-slide-up">
                        {bulkState.canPin && (
                            <button onClick={bulkTogglePin} className={`flex-1 py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-2xl transition-all active:scale-95 ${bulkState.pinLabel === 'Pin' ? 'bg-blue-600 text-white' : 'bg-white text-black'}`}>
                                <Icons.Pin size={18} />
                                {bulkState.pinLabel}
                            </button>
                        )}
                        <button onClick={deleteSelected} className="flex-1 py-3.5 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 shadow-2xl bg-red-500 text-white transition-all active:scale-95">
                            <Icons.Trash size={18} />
                            Delete
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ManageFeedsDrawer;
