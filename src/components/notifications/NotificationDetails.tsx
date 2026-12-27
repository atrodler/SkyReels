import React, { useEffect, useRef, useState } from 'react';
import { followLabel } from '../../utils/followLabel';
import { createPortal } from 'react-dom';
import { Icons } from '../../constants';
import type { Notification, User } from '../../types';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useFollowMutation, useUnfollowMutation } from '../../hooks/useQueries';
import { notifTime } from '../../services/mappers';
import { agent } from '../../services/atp';
import { KIND_ORDER, kindLabel, groupBreakdown, groupTitle, timeBucket, type NotifGroup } from '../../utils/notificationGroups';
import { KindIcon } from './kinds';
import { GroupTile } from './GroupTile';

/**
 * What one row of the notifications panel holds, each person / reply separately (owner 2026-12-11,
 * `docs/history/design/notifications/options-5.png`): by kind (replies, quotes, mentions, reposts, likes),
 * newest first inside each, the new ones on a lighter background. It scrolls; the kind's title stays
 * on top while its rows pass under it.
 */
interface Props {
    group: NotifGroup | null;
    isOpen: boolean;
    onClose: () => void;
    /** A reply / quote / mention: open it (as a single notification does). */
    onOpenItem: (n: Notification) => void;
    onUserClick: (user: User) => void;
    /** A repost's "See it": that person's profile, where the repost is. */
    onOpenProfile: (user: User) => void;
    onOpenPost: (n: Notification) => void;
}

const WITH_TEXT = new Set<Notification['type']>(['COMMENT', 'QUOTE', 'MENTION', 'POST']);

const NotificationDetails: React.FC<Props> = ({ group, isOpen, onClose, onOpenItem, onUserClick, onOpenProfile, onOpenPost }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) setIsRendered(true);
        else { setIsAnimating(false); timeout = setTimeout(() => setIsRendered(false), 400); }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, onClose);

    // My follow record per person: uri, '' while following without one yet, null when not following.
    const [follows, setFollows] = useState<Record<string, string | null>>({});
    useEffect(() => {
        if (!group) return;
        setFollows((prev) => {
            const next = { ...prev };
            group.items.forEach((n) => { if (!(n.user.id in next)) next[n.user.id] = n.user.viewer?.following ?? null; });
            return next;
        });
    }, [group]);
    const followMutation = useFollowMutation();
    const unfollowMutation = useUnfollowMutation();
    const toggleFollow = async (e: React.MouseEvent, person: User) => {
        e.stopPropagation();
        const before = follows[person.id] ?? null;
        if (before !== null) {
            setFollows((p) => ({ ...p, [person.id]: null }));
            try { if (before) await unfollowMutation.mutateAsync(before); else throw new Error('No follow record'); }
            catch { setFollows((p) => ({ ...p, [person.id]: before })); }
        } else {
            setFollows((p) => ({ ...p, [person.id]: '' }));
            try { const res = await followMutation.mutateAsync(person.id); setFollows((p) => ({ ...p, [person.id]: res?.uri ?? '' })); }
            catch { setFollows((p) => ({ ...p, [person.id]: null })); }
        }
    };

    if (!isRendered || !group) return null;
    const me = agent.did;
    // Only when the post could be read; a gone one opens the post that started its thread.
    const post = group.kind === 'post' && (group.items[0].post || group.items[0].goneRoot) ? group.items[0] : null;

    const avatar = (n: Notification, size = 30) => (
        <button
            type="button"
            aria-label={`Open ${n.user.displayName || n.user.handle}'s profile`}
            onClick={(e) => { e.stopPropagation(); onUserClick(n.user); }}
            className="shrink-0 rounded-full active:scale-95 transition-transform"
        >
            <img src={n.user.avatarUrl} alt="" className="rounded-full object-cover border border-white/10" style={{ width: size, height: size }} />
        </button>
    );
    const followButton = (n: Notification) => {
        if (n.user.id === me) return null;
        const following = (follows[n.user.id] ?? null) !== null;
        const followsMe = n.type === 'FOLLOW' || !!n.user.viewer?.followedBy;
        return (
            <button
                type="button"
                data-notif-follow
                aria-pressed={following}
                onClick={(e) => toggleFollow(e, n.user)}
                className={`h-7 px-3 rounded-full font-bold text-[10.5px] shrink-0 transition-all active:scale-95 border ${following ? 'bg-transparent text-white border-white/15' : 'bg-white text-black border-transparent'}`}
            >
                {followLabel(following, followsMe ? { viewer: { followedBy: 'yes' } } : null)}
            </button>
        );
    };
    const fresh = (n: Notification) => (!n.isRead ? 'bg-blue-500/[0.08]' : '');
    const name = (n: Notification) => <span className="font-bold text-white">{n.user.displayName || n.user.handle}</span>;
    const time = (n: Notification) => <span className="text-[10px] text-gray-500 font-normal ml-1">{notifTime(n.indexedAt)}</span>;

    // One person's likes on several posts: each post, newest first; a tap opens it (owner 2026-12-12).
    const postRow = (n: Notification) => (
        <div key={n.id} role="button" tabIndex={0} data-notif-detail={n.type} data-notif-liked-post onClick={() => onOpenItem(n)} className={`flex items-center gap-2.5 px-4 py-2 cursor-pointer active:bg-white/5 ${fresh(n)}`}>
            {n.post?.thumb
                ? <img src={n.post.thumb} alt="" className="w-10 h-10 rounded-lg object-cover border border-white/10 shrink-0" />
                : <span className="w-10 h-10 rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center text-gray-300 shrink-0"><Icons.AlignLeft size={18} /></span>}
            <div className="flex-1 min-w-0 leading-snug">
                <div className="text-[12.5px] text-white line-clamp-2 break-words">{n.post?.text?.trim() || (n.via ? 'Your repost' : 'Your post')}</div>
                <div className="text-[10px] text-gray-500">{n.via ? 'Your repost · ' : ''}{notifTime(n.indexedAt)}</div>
            </div>
            <Icons.ChevronRight size={14} className="text-gray-500 shrink-0" />
        </div>
    );
    const row = (n: Notification) => {
        if (group.kind === 'person') return postRow(n);
        if (WITH_TEXT.has(n.type)) {
            return (
                <div key={n.id} role="button" tabIndex={0} data-notif-detail={n.type} onClick={() => onOpenItem(n)} className={`flex items-start gap-2.5 px-4 py-2 cursor-pointer active:bg-white/5 ${fresh(n)}`}>
                    {avatar(n)}
                    <div className="flex-1 min-w-0 leading-snug">
                        <div className="text-[11.5px] truncate">{name(n)}{time(n)}</div>
                        <div className="text-[12.5px] text-white break-words line-clamp-4">{n.text}</div>
                        {n.own && (
                            <div className="flex items-center gap-3 mt-1 text-[10px] text-gray-500">
                                <span className="flex items-center gap-1"><Icons.MessageCircle size={11} />{n.own.replyCount}</span>
                                <span className="flex items-center gap-1"><Icons.Heart size={11} />{n.own.likeCount}</span>
                            </div>
                        )}
                    </div>
                    <Icons.ChevronRight size={14} className="text-gray-500 mt-2 shrink-0" />
                </div>
            );
        }
        return (
            <div key={n.id} role="button" tabIndex={0} data-notif-detail={n.type} onClick={() => onUserClick(n.user)} className={`flex items-center gap-2.5 px-4 min-h-[46px] py-1.5 cursor-pointer active:bg-white/5 ${fresh(n)}`}>
                {avatar(n)}
                <div className="flex-1 min-w-0 leading-tight">
                    <div className="text-[12px] truncate">{name(n)}{time(n)}</div>
                    {n.type === 'FOLLOW' && (
                        <div className="text-[10.5px] text-gray-500 truncate">@{n.user.handle}{n.user.viewer?.following ? ' · you follow each other' : ''}</div>
                    )}
                </div>
                {n.type === 'REPOST' && (
                    <button type="button" data-see-repost onClick={(e) => { e.stopPropagation(); onOpenProfile(n.user); }} className="h-7 px-2.5 rounded-full bg-white/10 border border-white/15 text-[10px] font-bold flex items-center gap-1 shrink-0 active:scale-95">
                        <Icons.Repeat2 size={12} />See it
                    </button>
                )}
                {followButton(n)}
            </div>
        );
    };

    const sections = KIND_ORDER
        .map((type) => [type, group.items.filter((n) => n.type === type)] as const)
        .filter(([, items]) => items.length > 0);

    return createPortal(
        <div className="sheet-place fixed inset-0 z-[300] flex flex-col justify-end" data-notif-details>
            <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
            <div
                ref={sheetRef}
                role="dialog"
                aria-modal="true"
                aria-label={groupTitle(group)}
                className={`sheet relative w-full md:max-w-md mx-auto max-h-[80%] flex flex-col bg-[#0a0a0a]/85 backdrop-blur-3xl saturate-150 rounded-t-[35px] border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] pb-[env(safe-area-inset-bottom)] transform transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="sheet-grip w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-2 shrink-0" />
                <div className="flex items-center gap-2.5 px-4 pb-2.5 border-b border-white/[0.06] shrink-0">
                    {/* The post's preview opens the post, like "Open post" (owner 2026-12-12). */}
                    <div
                        data-post-preview
                        onClick={post ? () => onOpenPost(post) : undefined}
                        className={`flex-1 min-w-0 flex items-center gap-2.5 ${post ? 'cursor-pointer active:opacity-70' : ''}`}
                    >
                        <GroupTile group={group} size={40} />
                        <div className="flex-1 min-w-0">
                            <div className="text-[13px] font-bold text-white truncate">{groupTitle(group)}</div>
                            <div className="text-[10.5px] text-gray-500 truncate">{groupBreakdown(group)}</div>
                        </div>
                    </div>
                    {post && (
                        <button type="button" data-open-post onClick={() => onOpenPost(post)} className="h-7 px-3 rounded-full bg-white/10 border border-white/15 text-[10.5px] font-bold shrink-0 active:scale-95">Open post</button>
                    )}
                </div>
                <div data-notif-details-list className="min-h-0 flex-1 overflow-y-auto no-scrollbar pb-3">
                    {sections.map(([type, items]) => (
                        <section key={type} data-notif-section={type}>
                            <div className="sticky top-0 z-10 flex items-center gap-1.5 px-4 pt-2.5 pb-1.5 text-[10px] font-black uppercase tracking-widest text-gray-400 bg-[#0d0d0d]">
                                <KindIcon type={type} />{kindLabel(type, items.length)}
                            </div>
                            {items.map((n, i) => {
                                // Time titles inside each kind, its rows still newest first.
                                const bucket = timeBucket(n.indexedAt);
                                const title = bucket && bucket !== (i > 0 ? timeBucket(items[i - 1].indexedAt) : '') ? (
                                    <div data-notif-time={bucket} className="px-4 pt-2 pb-1 text-[9.5px] font-black uppercase tracking-widest text-gray-500">{bucket}</div>
                                ) : null;
                                return <React.Fragment key={n.id}>{title}{row(n)}</React.Fragment>;
                            })}
                        </section>
                    ))}
                </div>
            </div>
        </div>,
        document.body,
    );
};

export default NotificationDetails;
