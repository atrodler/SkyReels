import { SheetGrip } from '../shared/SheetGrip';
import { NeedsAccount } from '../shared/NeedsAccount';
import { isDesktop, useDesktop } from '../../utils/desktop';
import React, { useState, useEffect, useRef } from 'react';
import { openTranslation } from '../../utils/translate';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { Icons, type IconType } from '../../constants';
import { Post } from '../../types';
import type { AppBskyFeedThreadgate } from '@atproto/api';
import { agent, muteUser, blockUser, muteThread, deletePost, setPinnedPost, updateInteractionSettings } from '../../services/atp';
import { useDeleteRepostMutation } from '../../hooks/useQueries';
import { useBackOverlay } from '../../hooks/useBackState';
import { useQueryClient } from '@tanstack/react-query';
import { KEY_AUTHOR_FEED } from '../../hooks/queryKeys';
import { hidePost, replyAudienceFromRules, type ReplyAudience } from '../../services/preferences';
import { SettingRow, REPLY_AUDIENCE_OPTIONS, type SettingItem } from '../settings/SettingsParts';
import { PLAYBACK_RATES } from '../../utils/deviceSettings';
import { notify } from '../../services/notices';
import { usePreferencesMutation, preferenceKeys } from '../../hooks/usePreferences';
import { hideAuthorNow, hideThreadNow, threadRootOf } from '../../utils/sessionHides';
import { useStoreSetters, useAccountState } from '../../store/useAppStore';
import { useAiCheck } from '../../hooks/usePostAi';
import { filesOf } from '../../services/aiMarks';
import { FeedbackFace, FACE_MS, pickFace, type Feedback } from './FeedbackFace';
import { feedTakesFeedback, feedTakesFeedbackNow, askFeedFor } from '../../services/feedFeedback';

interface ContextMenuDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    post: Post | null;
    onPostHidden?: (postId: string) => void;
    isSaved?: boolean;
    /** Resolves to whether saving / unsaving worked. */
    onToggleSave?: () => void | Promise<boolean | null>;
    /** Opened from a thumbnail (its right-button menu, "More"): the post isn't playing, so no playback controls (owner 2026-12-31). */
    withoutPlayback?: boolean;
}

// -- Pieces of the menu ----------------------------------------------------------

/** One of the four buttons at the top. */
const QuickTile: React.FC<{ icon: IconType; label: string; onClick?: () => void; active?: boolean }> = ({ icon: Icon, label, onClick, active }) => (
    <button
        onClick={onClick}
        aria-pressed={active}
        className={`flex flex-col items-center justify-center gap-1.5 h-[60px] rounded-xl border active:scale-95 transition-all ${active ? 'bg-blue-500/15 border-blue-400/30' : 'bg-white/5 border-white/5 [@media(hover:hover)]:hover:bg-white/10'}`}
    >
        {Icon && <Icon size={16} filled={active} className={active ? 'text-blue-400' : 'text-white/90'} />}
        <span className={`text-[10px] font-bold leading-none ${active ? 'text-blue-300' : 'text-gray-300'}`}>{label}</span>
    </button>
);

const FeedbackButton: React.FC<{ icon: IconType, label: string, onClick?: () => void }> = ({ icon: Icon, label, onClick }) => (
    <button
        onClick={onClick}
        className="flex-1 flex items-center justify-center gap-2 h-[40px] [@media(hover:hover)]:hover:bg-white/5 active:bg-white/10 transition-colors"
    >
        {Icon && <Icon size={16} className="text-gray-400" />}
        <span className="text-[11px] font-bold text-gray-300 whitespace-nowrap">{label}</span>
    </button>
);

const Card: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="bg-white/5 rounded-xl overflow-hidden border border-white/5">{children}</div>
);

/** A list of plain rows (same component as Settings, lighter look). */
const Rows: React.FC<{ items: SettingItem[]; expandedId?: string | null; onExpand?: (id: string | null) => void }> = ({ items, expandedId = null, onExpand = () => {} }) => (
    <Card>
        {items.map((item, idx) => (
            <SettingRow key={item.id} item={{ ...item, plain: true }} isLast={idx === items.length - 1} expanded={expandedId === item.id} onExpand={onExpand} />
        ))}
    </Card>
);


/** "Check for AI" (owner 2027-01-01, option "A"): looks through the whole original files; the answer opens in its own drawer. */
const AiCheckRow: React.FC<{ post: Post; isOpen: boolean; onDone: () => void }> = ({ post, isOpen, onDone }) => {
    const { isChecking, check } = useAiCheck(post, isOpen, onDone);
    return (
        <button
            type="button"
            data-ai-check
            aria-busy={isChecking}
            disabled={isChecking}
            onClick={check}
            className="w-full flex items-center gap-3 h-[43px] shrink-0 px-4 rounded-xl border border-violet-300/25 bg-violet-500/10 text-left [@media(hover:hover)]:hover:bg-violet-500/15 active:bg-violet-500/20 transition-colors"
        >
            <Icons.ScanSearch size={16} className="shrink-0 text-violet-200" />
            <span aria-live="polite" className={`flex-1 text-[13px] font-semibold ${isChecking ? 'text-white/70' : 'text-white'}`}>{isChecking ? 'Checking the original file…' : 'Check for AI'}</span>
            {isChecking ? <Icons.Loader2 size={15} className="shrink-0 animate-spin text-violet-300" /> : <Icons.ChevronRight size={15} className="shrink-0 text-white/40" />}
        </button>
    );
};

/** One choice of a playback segment: the chosen one shows its name (and grows
 *  when the others are icons only), like Settings' choices. */
type Choice<T> = { value: T; label: string; icon?: IconType };
function Segment<T>({ name, choices, value, onChange, className = '' }: { name: string; choices: Choice<T>[]; value: T; onChange: (value: T) => void; className?: string }) {
    return (
        <div role="radiogroup" aria-label={name} className={`flex gap-[3px] p-[3px] rounded-[12px] bg-black/25 border border-white/[0.06] ${className}`}>
            {choices.map(choice => {
                const on = choice.value === value;
                const Icon = choice.icon;
                return (
                    <button
                        key={String(choice.value)}
                        role="radio"
                        aria-checked={on}
                        aria-label={choice.label}
                        title={choice.label}
                        onClick={() => { if (!on) onChange(choice.value); }}
                        style={{ flexGrow: on && Icon ? 2.2 : 1 }}
                        className={`basis-0 min-w-0 h-[30px] rounded-[9px] flex items-center justify-center overflow-hidden transition-[flex-grow,background-color,color] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${on ? 'bg-white/[0.13] text-white shadow-[0_1px_2px_rgba(0,0,0,.6)]' : 'text-gray-400 [@media(hover:hover)]:hover:text-gray-200 active:bg-white/[0.08]'}`}
                    >
                        {Icon && <Icon size={16} className={`flex-shrink-0 transition-colors duration-300 ${on ? 'text-blue-400' : ''}`} />}
                        <span aria-hidden="true" className={`text-[11px] font-bold whitespace-nowrap overflow-hidden transition-[max-width,opacity,margin] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${!Icon || on ? 'max-w-[90px] opacity-100' : 'max-w-0 opacity-0'} ${Icon && on ? 'ml-1.5' : 'ml-0'}`}>{choice.label}</span>
                    </button>
                );
            })}
        </div>
    );
}

/** A playback category: its small name above its control. */
const Category: React.FC<{ icon: IconType; name: string; children: React.ReactNode }> = ({ icon: Icon, name, children }) => (
    <div className="min-w-0">
        <div className="flex items-center gap-1 px-1 mb-[3px] h-[13px] text-gray-500">
            <Icon size={11.5} strokeWidth={2.25} className="flex-shrink-0" />
            <span className="text-[10px] font-bold text-gray-400 whitespace-nowrap leading-none">{name}</span>
        </div>
        {children}
    </div>
);

type PostKind = 'video' | 'photo' | 'text';

/**
 * Playback, stored on this device and applied to every post (design "X3",
 * 2026-12-04): Speed and Quality (videos), "When it ends" (repeat or go to the
 * next post; photos/text: stay or move on after 6 s) and Picture (fill or fit),
 * with Full screen as its own button next to Picture.
 */
const PlaybackControls: React.FC<{ kind: PostKind; onFullScreen: () => void }> = ({ kind, onFullScreen }) => {
    const desktop = useDesktop();
    const { updateDeviceSettings } = useStoreSetters();
    const { settings } = useAccountState();
    /** Nothing beside it: a text post, or anything on a big screen (always whole: no Fill / Fit). */
    const alone = kind === 'text' || desktop;
    const fullScreen = (
        <button
            onClick={onFullScreen}
            aria-label="Full screen"
            title="Full screen"
            className={`h-[36px] flex-shrink-0 rounded-[12px] bg-black/25 border border-white/[0.06] flex items-center justify-center gap-1.5 text-gray-300 [@media(hover:hover)]:hover:text-white active:bg-white/[0.08] transition-colors ${alone ? 'w-full' : 'w-[36px]'}`}
        >
            <Icons.Maximize size={16} />
            {alone && <span className="text-[11px] font-bold">Full screen</span>}
        </button>
    );
    const whenItEnds = (
        <Category icon={kind === 'video' ? Icons.ChevronsDown : Icons.Timer} name={kind === 'video' ? 'When it ends' : 'After 6 seconds'}>
            <Segment
                name={kind === 'video' ? 'When it ends' : 'After 6 seconds'}
                value={!!settings.autoScroll}
                onChange={autoScroll => updateDeviceSettings({ autoScroll })}
                choices={[
                    kind === 'video' ? { value: false, label: 'Repeat', icon: Icons.Repeat } : { value: false, label: 'Stay', icon: Icons.Timer },
                    { value: true, label: 'Next', icon: Icons.ChevronsDown },
                ]}
            />
        </Category>
    );

    return (
        <div className="bg-white/5 rounded-xl border border-white/5 px-2.5 py-2 grid grid-cols-2 gap-x-2 gap-y-1.5">
            {kind === 'video' && <>
                <Category icon={Icons.Gauge} name="Speed">
                    <Segment
                        name="Playback speed"
                        value={settings.playbackRate ?? 1}
                        onChange={playbackRate => updateDeviceSettings({ playbackRate })}
                        choices={PLAYBACK_RATES.map(r => ({ value: r, label: `${r}×` }))}
                    />
                </Category>
                <Category icon={Icons.Sparkles} name="Quality">
                    <Segment<'auto' | 'hd' | 'saver'>
                        name="Quality"
                        value={settings.videoQuality ?? 'auto'}
                        onChange={videoQuality => updateDeviceSettings({ videoQuality })}
                        choices={[{ value: 'auto', label: 'Auto' }, { value: 'hd', label: 'HD' }, { value: 'saver', label: 'SD' }]}
                    />
                </Category>
            </>}
            {whenItEnds}
            {/* A big screen always shows photos and videos whole. */}
            {alone ? (
                <Category icon={Icons.Maximize} name="Screen">{fullScreen}</Category>
            ) : (
                <Category icon={Icons.Proportions} name="Picture">
                    <div className="flex gap-1.5">
                        <Segment
                            name="Picture"
                            className="flex-1 min-w-0"
                            value={settings.videoFit === 'contain' ? 'contain' : 'cover'}
                            onChange={videoFit => updateDeviceSettings({ videoFit: videoFit as 'cover' | 'contain' })}
                            choices={[{ value: 'cover', label: 'Fill', icon: Icons.RectangleVertical }, { value: 'contain', label: 'Fit', icon: Icons.Proportions }]}
                        />
                        {fullScreen}
                    </div>
                </Category>
            )}
        </div>
    );
};

const HANDLE_CLASS = 'text-blue-300/90 font-semibold';
const AUDIENCE_TO_GATE: Record<ReplyAudience, 'everybody' | 'followers' | 'following' | 'mentions' | 'nobody'> = {
    everybody: 'everybody', followers: 'followers', following: 'following', mentioned: 'mentions', nobody: 'nobody',
};

const ContextMenuDrawer: React.FC<ContextMenuDrawerProps> = ({ isOpen, onClose, post, onPostHidden, isSaved, onToggleSave, withoutPlayback }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    /** "Show more / less like this": only a happy or sad face, at the top. */
    const [feedbackFace, setFeedbackFace] = useState<Feedback | null>(null);
    // "Show more / less like this" only where it really reaches the feed: a feed that accepts
    // interactions served this post (never Following, a profile or search) — like Bluesky's app.
    const [takesFeedback, setTakesFeedback] = useState(false);
    useEffect(() => {
        if (!isOpen || !post) return;
        const now = feedTakesFeedbackNow(post.feedOrigin);
        setTakesFeedback(!!now);
        if (now !== undefined) return;
        let alive = true;
        feedTakesFeedback(post.feedOrigin).then((v) => { if (alive) setTakesFeedback(v); });
        return () => { alive = false; };
    }, [isOpen, post]);

    // Drag State
    const drawerRef = useRef(null);
    const scrollContainerRef = useRef(null);

    const isOwnPost = !!post && post.author.id === agent.did;
    // My repost of someone's post (e.g. opened from my profile's Reposts): it can be taken back from here.
    const isMyRepost = !isOwnPost && !!post?.repostUri && post.repostedBy?.id === agent.did;
    const deleteRepostMutation = useDeleteRepostMutation();
    // Deleting asks first (owner 2026-12-16): a small card like the composer's "Save this post as draft?".
    const [confirmDelete, setConfirmDelete] = useState<'post' | 'repost' | null>(null);
    const [shownConfirm, setShownConfirm] = useState<'post' | 'repost' | null>(null);
    const [confirmIn, setConfirmIn] = useState(false);
    useEffect(() => {
        if (confirmDelete) {
            setShownConfirm(confirmDelete);
            const f = requestAnimationFrame(() => requestAnimationFrame(() => setConfirmIn(true)));
            return () => cancelAnimationFrame(f);
        }
        setConfirmIn(false);
        const t = setTimeout(() => setShownConfirm(null), 200);
        return () => clearTimeout(t);
    }, [confirmDelete]);
    useEffect(() => { if (!isOpen) setConfirmDelete(null); }, [isOpen]);
    // Escape closes only the question (big screens), not the menu under it.
    useEffect(() => {
        if (!confirmDelete || !isDesktop()) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); setConfirmDelete(null); } };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [confirmDelete]);
    useBackOverlay('postMenuDeleteConfirm', !!confirmDelete, (open) => { if (!open) setConfirmDelete(null); }, { transient: true });
    const postKind: PostKind = post?.videoUrl ? 'video' : (post?.imageUrl || post?.images?.length) ? 'photo' : 'text';
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [replyAudience, setReplyAudience] = useState<ReplyAudience>('everybody');
    useEffect(() => {
        setExpandedId(null);
        setReplyAudience(replyAudienceFromRules((post?.raw?.threadgate?.record as AppBskyFeedThreadgate.Record | undefined)?.allow));
    }, [post?.uri]);
    const preferencesMutation = usePreferencesMutation();
    const queryClient = useQueryClient();
    const {
        setIsSettingsOpen, setSettingsPage, setIsFocusLocked, setIsFullScreenHeld, setReportTarget
    } = useStoreSetters();

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;

        if (isOpen) {
            setIsRendered(true);
            setFeedbackFace(null);
        } else {
            setIsAnimating(false);
            // Wait for transition (400ms) to finish before unmounting
            timeout = setTimeout(() => setIsRendered(false), 400);
        }

        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered, onClose);

    // The notice shows at the top right on its own (services/notices.ts), so the menu can close at once.
    const showToast = (message: string, close = true) => {
        notify(message);
        if (close) onClose();
    };

    /** Full screen: the app's controls hide (focus lock) and, where the
     *  browser allows it, its bars too. Leaving one leaves both (App.tsx). */
    /** The same full screen as holding a finger on the post (focus lock), so
     *  it looks the same: the menu slides away while the app's controls fade out. */
    const handleFullScreen = () => {
        onClose();
        setIsFullScreenHeld(true);
        setIsFocusLocked(true);
    };

    const handleReplyAudience = async (value: ReplyAudience) => {
        if (!post?.uri) return;
        const previous = replyAudience;
        setReplyAudience(value);
        const ok = await updateInteractionSettings(post.uri, AUDIENCE_TO_GATE[value]);
        if (!ok) {
            setReplyAudience(previous);
            showToast('Couldn\'t save who can reply', false);
        }
    };

    const handleTranslate = () => {
        if (post?.text) {
            openTranslation(post.text);
            onClose();
        }
    };

    const handleCopy = () => {
        if (post?.text) {
            navigator.clipboard?.writeText(post.text).catch(() => {});
            showToast('Text copied to clipboard');
        }
    };

    const handleHide = () => {
        if (post) {
            // Saved on Bluesky (Settings → Hidden Posts), so it stays hidden
            // after a reload and in the official app.
            const uri = post.uri;
            preferencesMutation.mutate({
                run: () => hidePost(uri),
                optimistic: (prefs) => ({ ...prefs, moderationPrefs: { ...prefs.moderationPrefs, hiddenPosts: [...prefs.moderationPrefs.hiddenPosts.filter(u => u !== uri), uri] } }),
            });
            showToast('Post hidden');
        } else {
            onClose();
        }
    };

    const handleToggleSaveAction = async () => {
        if (!onToggleSave) return;
        const wasSaved = isSaved;
        const ok = await onToggleSave();
        if (ok === null) return;
        if (ok === false) showToast(wasSaved ? 'Couldn\'t remove it from saved' : 'Couldn\'t save it', false);
        else showToast(wasSaved ? 'Removed from saved' : 'Saved to your library');
    };

    const handleFeedback = (type: 'more' | 'less') => {
        // The post is removed only after the face's animation: removing it closes
        // this menu at once, which cut the face off halfway.
        const hiddenId = type === 'less' && onPostHidden ? post?.id : undefined;
        if (post) askFeedFor(type, post);
        setFeedbackFace(pickFace(type));
        setTimeout(() => {
            setFeedbackFace(null);
            onClose();
            if (hiddenId) onPostHidden!(hiddenId);
        }, FACE_MS);
    };

    // The whole thread leaves every list on screen, not only this post (utils/sessionHides).
    const handleMuteThreadAction = async () => {
        if (!post) return;
        try {
            const root = threadRootOf(post);
            if (!(await muteThread(root))) throw new Error('mute thread');
            hideThreadNow(root);
            onPostHidden?.(post.id);
            showToast('Thread muted');
        } catch {
            showToast('Failed to mute thread', false);
        }
    };

    const handleMuteWords = () => {
        onClose();
        setSettingsPage('mutedWords');
        setIsSettingsOpen(true);
    };

    // Muting / blocking takes every post of that account off the lists already on screen
    // (utils/sessionHides) and refreshes Settings' lists of muted / blocked accounts.
    const handleAccountAction = async (action: 'mute' | 'block') => {
        if (!post?.author.id) return;
        const did = post.author.id;
        const ok = await (action === 'mute' ? muteUser(did) : blockUser(did)).catch(() => false);
        if (!ok) { showToast(action === 'mute' ? 'Failed to mute user' : 'Failed to block user', false); return; }
        hideAuthorNow(did);
        queryClient.invalidateQueries({ queryKey: action === 'mute' ? preferenceKeys.mutedAccounts() : preferenceKeys.blockedAccounts() });
        onPostHidden?.(post.id);
        showToast(`@${post.author.handle} ${action === 'mute' ? 'muted' : 'blocked'}`);
    };
    const handleMuteUserAction = () => handleAccountAction('mute');
    const handleBlockUserAction = () => handleAccountAction('block');

    // Opens the Report drawer (Bluesky's categories and reasons) as this menu slides away.
    const handleReportAction = () => {
        if (!post?.uri) return;
        setReportTarget({
            kind: 'post',
            subject: { kind: 'record', uri: post.uri, cid: post.cid },
            collection: 'app.bsky.feed.post',
            preview: { name: post.author.displayName || post.author.handle, avatarUrl: post.author.avatarUrl, text: post.text },
            // A reported post leaves the feed, as before.
            onReported: onPostHidden ? () => onPostHidden(post.id) : undefined,
        });
        onClose();
    };

    const deletePostNow = async () => {
        setConfirmDelete(null);
        if (post?.uri) {
            try {
                const success = await deletePost(post.uri);
                if (success) {
                    if (onPostHidden) onPostHidden(post.id);
                    showToast('Post deleted');
                } else {
                    showToast('Failed to delete post');
                }
            } catch {
                showToast('Failed to delete post');
            }
        }
    };

    const deleteRepostNow = async () => {
        setConfirmDelete(null);
        if (!post?.repostUri) return;
        try {
            await deleteRepostMutation.mutateAsync({ postUri: post.uri, repostUri: post.repostUri });
            onPostHidden?.(post.id);
            queryClient.invalidateQueries({ queryKey: [KEY_AUTHOR_FEED, agent.did] });
            showToast('Repost deleted');
        } catch {
            showToast('Failed to delete repost');
        }
    };

    // Pin / unpin on my profile: the post becomes the first of my Posts grid.
    const isPinned = !!(post?.isPinned || post?.raw?.viewer?.pinned);
    const handlePinAction = async () => {
        if (!post?.uri || !post.cid) return;
        try {
            await setPinnedPost(isPinned ? null : { uri: post.uri, cid: post.cid });
            showToast(isPinned ? 'Post unpinned' : 'Post pinned to profile');
            queryClient.invalidateQueries({ queryKey: [KEY_AUTHOR_FEED, agent.did] });
        } catch {
            showToast(isPinned ? 'Failed to unpin post' : 'Failed to pin post');
        }
    };


    if (!isRendered) return null;

    return (
        <div className="sheet-place absolute inset-0 z-[220] flex items-end justify-center pointer-events-none">
            {/* Backdrop */}
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />

            {/* Drawer */}
            <div
                ref={drawerRef}
                role="dialog"
                aria-modal="true"
                aria-label="Post options"
                className={`sheet w-full md:max-w-md bg-[#0a0a0a]/60 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} pb-[calc(16px+var(--sab))] desk:pb-[5px] max-h-[calc(100dvh-70px-var(--sat))] flex flex-col`}
            >
                {/* "Show more / less like this": a random reaction face pops up just above the menu,
                    with the like heart's animation (design "S2", owner 2026-12-05) */}
                {feedbackFace && <FeedbackFace {...feedbackFace} className="bottom-full mb-6 left-0 right-0" />}

                {/* Handle */}
                <SheetGrip space={32} />

                <div
                    ref={scrollContainerRef}
                    className="px-3 pb-2 flex flex-col gap-2.5 overflow-y-auto no-scrollbar"
                >

                    {/* Quick actions */}
                    <div className="grid grid-cols-4 gap-1.5">
                        <NeedsAccount reason="save" post={post} inRow><QuickTile icon={Icons.Bookmark} label={isSaved ? 'Saved' : 'Save'} active={isSaved} onClick={handleToggleSaveAction} /></NeedsAccount>
                        <QuickTile icon={Icons.Languages} label="Translate" onClick={handleTranslate} />
                        <QuickTile icon={Icons.Clipboard} label="Copy text" onClick={handleCopy} />
                        <NeedsAccount reason="moderate" post={post} inRow><QuickTile icon={Icons.EyeOff} label="Hide" onClick={handleHide} /></NeedsAccount>
                    </div>

                    {!withoutPlayback && <PlaybackControls kind={postKind} onFullScreen={handleFullScreen} />}

                    {isOwnPost ? (
                        <>
                            {post && filesOf(post).length > 0 && <AiCheckRow key={post.id} post={post} isOpen={isOpen} onDone={onClose} />}
                            <Rows
                                expandedId={expandedId}
                                onExpand={setExpandedId}
                                items={[
                                    { id: 'pin', label: isPinned ? 'Unpin from profile' : 'Pin to profile', icon: isPinned ? 'PinOff' : 'Pin', kind: 'action', onSelect: handlePinAction },
                                    { id: 'replies', label: 'Who can reply', icon: 'MessageSquare', kind: 'choice', options: REPLY_AUDIENCE_OPTIONS, value: replyAudience, onSelect: handleReplyAudience },
                                ]}
                            />
                            <Rows items={[{ id: 'delete', label: 'Delete post', icon: 'Trash2', kind: 'action', danger: true, onSelect: () => setConfirmDelete('post') }]} />
                        </>
                    ) : (
                        <>
                            {takesFeedback && (
                                <NeedsAccount reason="moderate" post={post}><div className="bg-white/5 rounded-xl flex border border-white/5 overflow-hidden" data-feed-feedback>
                                    <FeedbackButton icon={Icons.Smile} label="Show more like this" onClick={() => handleFeedback('more')} />
                                    <div className="w-[1px] bg-white/10 my-2"></div>
                                    <FeedbackButton icon={Icons.Frown} label="Show less like this" onClick={() => handleFeedback('less')} />
                                </div></NeedsAccount>
                            )}
                            {post && filesOf(post).length > 0 && <AiCheckRow key={post.id} post={post} isOpen={isOpen} onDone={onClose} />}
                            <NeedsAccount reason="moderate" post={post}><Rows items={[
                                { id: 'muteThread', label: 'Mute this thread', icon: 'BellOff', kind: 'action', onSelect: handleMuteThreadAction },
                                { id: 'muteWords', label: 'Mute words & tags', icon: 'Filter', kind: 'action', onSelect: handleMuteWords },
                                { id: 'muteUser', label: `Mute @${post?.author.handle ?? ''}`, labelNode: <>Mute <span className={HANDLE_CLASS}>@{post?.author.handle}</span></>, icon: 'VolumeX', kind: 'action', onSelect: handleMuteUserAction },
                            ]} /></NeedsAccount>
                            <NeedsAccount reason="moderate" post={post}><Rows items={[
                                { id: 'block', label: `Block @${post?.author.handle ?? ''}`, labelNode: <>Block <span className={HANDLE_CLASS}>@{post?.author.handle}</span></>, icon: 'UserX', kind: 'action', danger: true, onSelect: handleBlockUserAction },
                                { id: 'report', label: 'Report post', icon: 'AlertTriangle', kind: 'action', danger: true, onSelect: handleReportAction },
                            ]} /></NeedsAccount>
                            {/* My repost: last of all (owner 2026-12-16). */}
                            {isMyRepost && <Rows items={[{ id: 'deleteRepost', label: 'Delete repost', icon: 'Trash2', kind: 'action', danger: true, onSelect: () => setConfirmDelete('repost') }]} />}
                        </>
                    )}
                </div>
            </div>

            {/* "Delete this post?": a small card in the middle, the screen dimmed behind it (the composer's
                draft dialog, docs/specs/feed.md "Deleting asks first"). */}
            {shownConfirm && (
                <div className={`absolute inset-0 z-10 bg-black/60 backdrop-blur-[3px] flex items-center justify-center pointer-events-auto transition-opacity duration-200 ease-out ${confirmIn ? 'opacity-100' : 'opacity-0'}`}
                    onClick={() => setConfirmDelete(null)} data-delete-confirm={shownConfirm}>
                    <div role="alertdialog" aria-label={shownConfirm === 'repost' ? 'Delete this repost?' : 'Delete this post?'} onClick={(e) => e.stopPropagation()}
                        className={`w-[272px] max-w-[calc(100%-40px)] bg-zinc-900/90 backdrop-blur-3xl border border-red-400/25 rounded-3xl p-4 shadow-[0_20px_50px_rgba(0,0,0,0.55),0_0_30px_rgba(239,68,68,0.12)] transition-all duration-200 ease-[cubic-bezier(0.18,0.89,0.32,1.28)] ${confirmIn ? 'scale-100 opacity-100 translate-y-0' : 'scale-90 opacity-0 translate-y-2'}`}>
                        <div className="flex items-center gap-3 mb-3.5 text-left">
                            <div className="w-11 h-11 rounded-full bg-red-500/20 border border-red-500/30 flex items-center justify-center text-red-400 flex-shrink-0"><Icons.TriangleAlert size={20} /></div>
                            <div className="min-w-0">
                                <h3 className="text-[14px] font-bold text-white leading-snug">{shownConfirm === 'repost' ? 'Delete this repost?' : 'Delete this post?'}</h3>
                                <p className="text-[11.5px] text-zinc-400 leading-snug [text-wrap:balance]">{shownConfirm === 'repost' ? 'The original post stays. It just leaves your profile.' : 'It will be removed from Bluesky. This can’t be undone.'}</p>
                            </div>
                        </div>
                        <div className="flex gap-2">
                            <button onClick={() => setConfirmDelete(null)} className="flex-1 py-2.5 rounded-xl bg-white hover:bg-gray-200 text-black text-xs font-bold transition-colors">Cancel</button>
                            <button onClick={shownConfirm === 'repost' ? deleteRepostNow : deletePostNow} className="flex-1 py-2.5 rounded-xl bg-red-500/90 hover:bg-red-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"><Icons.Trash2 size={14} />Delete</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ContextMenuDrawer;
