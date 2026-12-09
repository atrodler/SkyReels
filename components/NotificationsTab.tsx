
import React, { useState, useEffect, useRef, forwardRef, useImperativeHandle, useMemo } from 'react';
import { useGestures } from '../hooks/useGestures';
import { RefreshIndicator } from './RefreshIndicator';
import { Icons, MOCK_NOTIFICATIONS } from '../constants';
import UserHandle from './UserHandle';
import { getNotifications, markNotificationsSeen } from '../services/atp';
import { Notification } from '../types';
import { useModerationOpts } from '../hooks/usePreferences';
import { isNotificationFiltered } from '../utils/moderation';

interface NotificationsMenuProps {
    isOpen: boolean;
    onClose: () => void;
    onNotificationClick?: (notif: Notification) => void;
    /** The avatar opens that person's card, whatever the notification is. */
    onUserClick?: (user: Notification['user']) => void;
}

const NotificationsMenu = forwardRef<HTMLDivElement, NotificationsMenuProps>(({ isOpen, onClose, onNotificationClick, onUserClick }, ref) => {
    // Internal Gesture State (For Closing)
    const [internalDragX, setInternalDragX] = useState(0);
    const [internalDragY, setInternalDragY] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const dragStartRef = useRef<{ x: number; y: number } | null>(null);
    const dragAxisRef = useRef<'x' | 'y' | null>(null);

    // Data State
    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [loading, setLoading] = useState(false);
    const [activeFilter, setActiveFilter] = useState('All');
    const [hasLoadedOnce, setHasLoadedOnce] = useState(false);

    const menuRef = useRef(null);
    useImperativeHandle(ref, () => menuRef.current!);

    const fetchNotifs = async () => {
        // Only show loader if we don't have data yet
        if (!hasLoadedOnce) setLoading(true);
        try {
            const { notifications: newNotifs } = await getNotifications();
            if (newNotifs.length > 0) {
                setNotifications(newNotifs);
                // Mark as seen after loading
                markNotificationsSeen();
            }
        } catch (e) {
            console.error('Failed to load notifications', e);
        } finally {
            setLoading(false);
            setHasLoadedOnce(true);
        }
    };

    // Fetch Notifications when opened
    useEffect(() => {
        if (isOpen) fetchNotifs();
    }, [isOpen]);

    const listScrollRef = useRef<HTMLDivElement>(null);
    const { pullY, isRefreshing, pullTransition, pullHandlers } = useGestures(fetchNotifs, listScrollRef);

    // --- GESTURE HANDLING (Swipe Right or Down to Close) ---
    const handleTouchStart = (e: React.TouchEvent) => {
        dragStartRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
        dragAxisRef.current = null;
        setIsDragging(true);
        if (menuRef.current) {
            (menuRef.current as any).style.transition = 'none';
        }
    };

const handleTouchMove = (e: React.TouchEvent) => {
        const start = dragStartRef.current;
        if (!start) return;
        const dx = e.touches[0].clientX - start.x;
        const dy = e.touches[0].clientY - start.y;

        // Determine axis on first meaningful movement
        if (!dragAxisRef.current) {
            if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
                // Only allow horizontal drag (right swipe) to trigger panel movement
                dragAxisRef.current = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
            }
        }

        if (dragAxisRef.current === 'x' && dx > 0) {
            setInternalDragX(dx);
            setInternalDragY(0);
        }
        // y axis dragging is ignored for panel movement to allow scrolling content normally
    };

    const handleTouchEnd = () => {
        setIsDragging(false);
        dragStartRef.current = null;
        if (menuRef.current) {
            (menuRef.current as any).style.transition = '';
        }

        // Only close on significant right swipe
        if (internalDragX > 100) {
            onClose();
        } else {
            setInternalDragX(0);
            setInternalDragY(0);
        }
    };

    // A touch can end without touchend: the phone's back gesture (or anything
    // else that takes over the touch) sends touchcancel instead. Without this
    // the panel stayed "held" on screen after closing, with no X, and the next
    // back acted on whatever was underneath.
    const resetDrag = () => {
        setIsDragging(false);
        dragStartRef.current = null;
        dragAxisRef.current = null;
        setInternalDragX(0);
        setInternalDragY(0);
        if (menuRef.current) (menuRef.current as any).style.transition = '';
    };
    useEffect(() => { if (!isOpen) resetDrag(); }, [isOpen]);

    // Filter Logic
    // What the account's moderation leaves out (muted / blocked accounts, muted words...), like Bluesky.
    const moderationOpts = useModerationOpts(isOpen);
    const shownNotifications = useMemo(() => notifications.filter((n) => !isNotificationFiltered(n.raw, moderationOpts)), [notifications, moderationOpts]);
    const filteredNotifications = shownNotifications.filter(notif => {
        if (activeFilter === 'All') return true;
        if (activeFilter === 'Mentions') return notif.type === 'QUOTE';
        if (activeFilter === 'Replies') return notif.type === 'COMMENT';
        if (activeFilter === 'Likes') return notif.type === 'LIKE';
        if (activeFilter === 'Follows') return notif.type === 'FOLLOW';
        return true;
    });

    const unreadCount = shownNotifications.filter(n => !n.isRead).length;

    return (
        <div className={`absolute inset-0 z-[70] overflow-hidden ${!isOpen ? 'pointer-events-none' : 'pointer-events-auto'}`}>
            {/* Backdrop */}
            <div
                className={`absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity duration-500 will-change-[opacity] backdrop-layer ${isOpen ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />

            {/* Menu Panel - Slides from RIGHT */}
            <div
                ref={menuRef}
                className={`absolute inset-y-0 right-0 w-full max-w-[380px] bg-[#050505]/85 backdrop-blur-3xl saturate-150 border-l border-white/10 text-white flex flex-col shadow-[-10px_0_40px_rgba(0,0,0,0.5)] transform transition-all duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform ${isOpen && !isDragging ? 'translate-x-0 opacity-100' : 'translate-x-[110%] opacity-0 invisible'}`}
                style={isDragging && isOpen ? {
                    transform: `translateX(${internalDragX}px) translateY(${internalDragY}px)`,
                    opacity: internalDragY > 0 ? Math.max(0.3, 1 - internalDragY / 300) : 1,
                    visibility: 'visible'
                } : undefined}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                onTouchCancel={resetDrag}
            >
                {/* Header Row */}
                <div className="flex-shrink-0 px-4 pt-[7px] pb-2 z-20 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <h1 className="text-lg font-black tracking-tight text-white">Notifications</h1>
                        {unreadCount > 0 && (
                            <div className="bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full shadow-[0_0_10px_rgba(239,68,68,0.4)] leading-none">{unreadCount}</div>
                        )}
                    </div>

                    {/* Spacer for global fixed Notifications button */}
                    <div className="w-[40px] h-[40px] flex-shrink-0" />
                </div>

                {/* Filter Pills */}
                <div className="flex-shrink-0 px-4 pb-3 flex gap-2 overflow-x-auto no-scrollbar border-b border-white/5">
                    {['All', 'Mentions', 'Replies', 'Likes', 'Follows'].map((filter, i) => (
                        <button
                            key={filter}
                            onClick={() => setActiveFilter(filter)}
                            className={`px-3.5 py-1.5 rounded-full text-[11px] font-bold border transition-all active:scale-95 whitespace-nowrap ${activeFilter === filter ? 'bg-white text-black border-white shadow-lg' : 'bg-white/5 text-gray-400 border-white/5 hover:bg-white/10 hover:text-white'}`}
                        >
                            {filter}
                        </button>
                    ))}
                </div>

                {/* Scrollable Content */}
                <div className="flex-1 min-h-0 relative flex flex-col">
                <RefreshIndicator pullY={pullY} isRefreshing={isRefreshing} />
                <div
                    ref={listScrollRef}
                    className="flex-1 overflow-y-auto no-scrollbar pb-10"
                    style={{ transform: pullY > 0 ? `translateY(${pullY}px)` : undefined, transition: pullTransition ?? 'none' }}
                    {...pullHandlers}
                >

                    {loading && !hasLoadedOnce ? (
                        <div className="flex flex-col items-center justify-center h-40 gap-3 opacity-50">
                            <Icons.Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                            <span className="text-[10px] font-black uppercase tracking-[0.2em]">Checking...</span>
                        </div>
                    ) : (
                        <div className="flex flex-col">
                            {filteredNotifications.map((notif, idx) => (
                                <div
                                    key={notif.id + idx}
                                    onClick={() => onNotificationClick?.(notif)}
                                    className={`flex items-start px-4 py-3 hover:bg-white/5 transition-colors cursor-pointer border-b border-white/5 last:border-0 ${!notif.isRead ? 'bg-blue-500/5' : ''}`}
                                >

                                    {/* Avatar with type badge */}
                                    <button
                                        type="button"
                                        aria-label={`Open ${notif.user.displayName || notif.user.handle}'s profile`}
                                        data-notif-avatar
                                        onClick={(e) => { e.stopPropagation(); onUserClick?.(notif.user); }}
                                        className="mr-3 flex-shrink-0 relative self-center rounded-full active:scale-95 transition-transform"
                                    >
                                        <img src={notif.user.avatarUrl} className="w-11 h-11 rounded-full object-cover border border-white/10" alt="" />
                                        <div className={`absolute -bottom-0.5 -right-0.5 w-[18px] h-[18px] rounded-full flex items-center justify-center border-2 border-[#050505] ${
                                            notif.type === 'LIKE' ? 'bg-red-500' :
                                            notif.type === 'FOLLOW' ? 'bg-blue-500' :
                                            notif.type === 'COMMENT' ? 'bg-green-500' :
                                            notif.type === 'REPOST' ? 'bg-purple-500' :
                                            'bg-yellow-500'
                                        }`}>
                                            {notif.type === 'LIKE' && <Icons.Heart filled size={9} className="text-white" />}
                                            {notif.type === 'FOLLOW' && <Icons.UserPlus size={9} className="text-white" />}
                                            {notif.type === 'COMMENT' && <Icons.MessageCircle filled size={9} className="text-white" />}
                                            {notif.type === 'REPOST' && <Icons.RefreshCw size={9} className="text-white" />}
                                            {notif.type === 'QUOTE' && <Icons.Quote filled size={9} className="text-white" />}
                                        </div>
                                    </button>

                                    <div className="flex-1 min-w-0 pt-0.5">
                                        <div className="flex items-center gap-1.5 mb-0.5">
                                            <span className="text-[13px] font-bold text-white truncate"><UserHandle handle={notif.user.handle} /></span>
                                            <span className="text-gray-500 text-[10px] whitespace-nowrap ml-auto">{notif.createdAt}</span>
                                        </div>

                                        <p className="text-[12px] text-gray-300 leading-snug">
                                            {notif.type === 'LIKE' && `liked your post`}
                                            {notif.type === 'FOLLOW' && `followed you`}
                                            {notif.type === 'COMMENT' && <span className="text-gray-200">replied: <span className="text-white">"{notif.text}"</span></span>}
                                            {notif.type === 'REPOST' && `reposted your post`}
                                            {notif.type === 'QUOTE' && <span className="text-gray-200">mentioned you: <span className="text-white">"{notif.text}"</span></span>}
                                        </p>
                                    </div>

                                    {/* Post Preview (if applicable) */}
                                    {notif.postImage && (
                                        <div className="ml-3 w-10 h-10 rounded-lg overflow-hidden border border-white/10 flex-shrink-0 bg-white/5">
                                            <img src={notif.postImage} className="w-full h-full object-cover" alt="Post" />
                                        </div>
                                    )}
                                </div>
                            ))}

                            {filteredNotifications.length === 0 && (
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
                </div>
            </div>
        </div>
    );
});

export default NotificationsMenu;
