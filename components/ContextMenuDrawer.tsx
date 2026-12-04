// ... imports ...
import React, { useState, useEffect, useRef } from 'react';
import { useOpeningSlide } from '../hooks/useOpeningSlide';
import { useSheetDrag } from '../hooks/useSheetDrag';
import { Icons } from '../constants';
import { Post } from '../types';
import { agent, muteUser, blockUser, reportPost, muteThread, deletePost, pinPost, updateInteractionSettings } from '../services/atp';
import { hidePost, replyAudienceFromRules, type ReplyAudience } from '../services/preferences';
import { SettingRow, REPLY_AUDIENCE_OPTIONS, type SettingItem } from './SettingsParts';
import { PLAYBACK_RATES } from '../utils/deviceSettings';
import { usePreferencesMutation } from '../hooks/usePreferences';
import { useAppStore } from '../store/useAppStore';

interface ContextMenuDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    post: Post | null;
    onPostHidden?: (postId: string) => void;
    isSaved?: boolean;
    onToggleSave?: () => void;
}

// -- Pieces of the menu ----------------------------------------------------------

/** One of the four buttons at the top. */
const QuickTile: React.FC<{ icon: any; label: string; onClick?: () => void; active?: boolean }> = ({ icon: Icon, label, onClick, active }) => (
    <button
        onClick={onClick}
        aria-pressed={active}
        className={`flex flex-col items-center justify-center gap-1.5 h-[60px] rounded-xl border active:scale-95 transition-all ${active ? 'bg-blue-500/15 border-blue-400/30' : 'bg-white/5 border-white/5 [@media(hover:hover)]:hover:bg-white/10'}`}
    >
        {Icon && <Icon size={16} filled={active} className={active ? 'text-blue-400' : 'text-white/90'} />}
        <span className={`text-[10px] font-bold leading-none ${active ? 'text-blue-300' : 'text-gray-300'}`}>{label}</span>
    </button>
);

const FeedbackButton: React.FC<{ icon: any, label: string, onClick?: () => void }> = ({ icon: Icon, label, onClick }) => (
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

type PostKind = 'video' | 'photo' | 'text';

/**
 * Playback: speed (videos) and switches that apply to every post, stored on
 * this device. Like Settings' options, a switch that is on grows and shows
 * its name; the others show only their icon.
 */
const PlaybackControls: React.FC<{ kind: PostKind; onFullScreen: () => void }> = ({ kind, onFullScreen }) => {
    const { settings, updateDeviceSettings } = useAppStore();
    const rate: number = settings.playbackRate ?? 1;
    const fitWhole = settings.videoFit === 'contain';
    const autoScroll = !!settings.autoScroll;
    const loop = settings.loopVideos !== false && !autoScroll;
    const quality: 'auto' | 'hd' | 'saver' = settings.videoQuality ?? 'auto';
    const nextQuality = { auto: 'hd', hd: 'saver', saver: 'auto' } as const;
    const qualityName = { auto: 'Auto', hd: 'HD', saver: 'Data saver' } as const;

    const switches = [
        { id: 'full', icon: Icons.Maximize, short: 'Full', label: 'Full screen', on: false, onClick: onFullScreen },
        ...(kind !== 'text' ? [{ id: 'fit', icon: Icons.Proportions || Icons.Scan, short: 'Fit', label: 'Fit: show the whole picture', on: fitWhole, onClick: () => updateDeviceSettings({ videoFit: fitWhole ? 'cover' : 'contain' }) }] : []),
        { id: 'auto', icon: Icons.ChevronsDown, short: kind === 'video' ? 'Auto' : 'Auto scroll', label: 'Auto scroll', on: autoScroll, onClick: () => updateDeviceSettings({ autoScroll: !autoScroll }) },
        ...(kind === 'video' ? [
            { id: 'loop', icon: Icons.Repeat, short: 'Loop', label: 'Loop', on: loop, onClick: () => updateDeviceSettings(loop ? { loopVideos: false } : { loopVideos: true, autoScroll: false }) },
            { id: 'quality', icon: Icons.Settings2, short: quality === 'hd' ? 'HD' : 'Saver', label: `Quality: ${qualityName[quality]}`, on: quality !== 'auto', onClick: () => updateDeviceSettings({ videoQuality: nextQuality[quality] }) },
        ] : []),
    ];

    // Photos and text have room for every name; videos show only the chosen ones.
    const showNames = switches.length <= 3;

    return (
        <div className="bg-white/5 rounded-xl border border-white/5 p-2 flex flex-col gap-1.5">
            {kind === 'video' && (
                <div className="flex items-center gap-2">
                    <Icons.Gauge size={16} className="text-gray-400 ml-1 flex-shrink-0" />
                    <div role="radiogroup" aria-label="Playback speed" className="flex-1 flex bg-black/25 border border-white/[0.06] rounded-[10px] p-[3px] gap-[2px]">
                        {PLAYBACK_RATES.map(r => (
                            <button
                                key={r} role="radio" aria-checked={r === rate} aria-label={`${r}×`}
                                onClick={() => updateDeviceSettings({ playbackRate: r })}
                                className={`flex-1 h-[28px] rounded-[7px] text-[11px] font-bold transition-colors ${r === rate ? 'bg-white text-black' : 'text-gray-400 [@media(hover:hover)]:hover:text-white'}`}
                            >{r}×</button>
                        ))}
                    </div>
                </div>
            )}
            <div className="flex gap-[3px] p-[3px] rounded-[12px] bg-black/25 border border-white/[0.06]">
                {switches.map(sw => (
                    <button
                        key={sw.id}
                        role="switch"
                        aria-checked={sw.on}
                        aria-label={sw.label}
                        title={sw.label}
                        onClick={sw.onClick}
                        style={{ flexGrow: sw.on && !showNames ? 2.2 : 1 }}
                        className={`basis-0 min-w-0 h-[34px] rounded-[9px] flex items-center justify-center overflow-hidden transition-[flex-grow,background-color,color] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${sw.on ? 'bg-white/[0.13] text-white shadow-[0_1px_2px_rgba(0,0,0,.6)]' : 'text-gray-400 [@media(hover:hover)]:hover:text-gray-200 active:bg-white/[0.08]'}`}
                    >
                        <sw.icon size={16} className={`flex-shrink-0 transition-colors duration-300 ${sw.on ? 'text-blue-400' : ''}`} />
                        <span aria-hidden="true" className={`text-[11px] font-bold whitespace-nowrap overflow-hidden transition-[max-width,opacity,margin] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${sw.on || showNames ? 'max-w-[90px] opacity-100 ml-1.5' : 'max-w-0 opacity-0 ml-0'}`}>{sw.short}</span>
                    </button>
                ))}
            </div>
        </div>
    );
};

const HANDLE_CLASS = 'text-blue-300/90 font-semibold';
const AUDIENCE_TO_GATE: Record<ReplyAudience, 'everybody' | 'followers' | 'following' | 'mentions' | 'nobody'> = {
    everybody: 'everybody', followers: 'followers', following: 'following', mentioned: 'mentions', nobody: 'nobody',
};

const ContextMenuDrawer: React.FC<ContextMenuDrawerProps> = ({ isOpen, onClose, post, onPostHidden, isSaved, onToggleSave }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    // Drag State
    const drawerRef = useRef(null);
    const scrollContainerRef = useRef(null);

    const isOwnPost = !!post && post.author.id === agent.session?.did;
    const postKind: PostKind = post?.videoUrl ? 'video' : (post?.imageUrl || post?.images?.length) ? 'photo' : 'text';
    const [expandedId, setExpandedId] = useState<string | null>(null);
    const [replyAudience, setReplyAudience] = useState<ReplyAudience>('everybody');
    useEffect(() => {
        setExpandedId(null);
        setReplyAudience(replyAudienceFromRules((post?.raw as any)?.threadgate?.record?.allow));
    }, [post?.uri]);
    const preferencesMutation = usePreferencesMutation();
    const { setIsSettingsOpen, setSettingsPage, setIsFocusLocked, setIsFullScreenHeld } = useAppStore();

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;

        if (isOpen) {
            setIsRendered(true);
            setToastMessage(null);
        } else {
            setIsAnimating(false);
            // Wait for transition (400ms) to finish before unmounting
            timeout = setTimeout(() => setIsRendered(false), 400);
        }

        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered, onClose);

    // ... (rest of drag handlers and action functions remain same) ...



    const showToast = (message: string, close = true) => {
        setToastMessage(message);
        setTimeout(() => {
            setToastMessage(null);
            if (close) onClose();
        }, 1500);
    };

    /** Full screen: the app's controls hide (focus lock) and, where the
     *  browser allows it, its bars too. Leaving one leaves both (App.tsx). */
    const handleFullScreen = () => {
        onClose();
        setIsFullScreenHeld(true);
        setIsFocusLocked(true);
        document.documentElement.requestFullscreen?.().catch(() => { /* not allowed: focus lock only */ });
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
            window.open(`https://translate.google.com/?sl=auto&tl=en&text=${encodeURIComponent(post.text)}&op=translate`, '_blank');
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

    const handleToggleSaveAction = () => {
        if (onToggleSave) {
            onToggleSave();
            showToast(isSaved ? 'Removed from saved' : 'Saved to library');
        }
    };

    const handleFeedback = (type: 'more' | 'less') => {
        if (type === 'less' && post && onPostHidden) {
            onPostHidden(post.id);
            showToast('Got it. Showing less like this.');
        } else {
            showToast('Thanks! We\'ll show more like this.');
        }
    };

    const handleMuteThreadAction = async () => {
        if (post && onPostHidden) {
            try {
                const root = (post.raw as any)?.record?.reply?.root?.uri ?? post.uri;
                if (!(await muteThread(root))) throw new Error('mute thread');
                onPostHidden(post.id);
                showToast('Thread muted');
            } catch {
                showToast('Failed to mute thread');
            }
        }
    };

    const handleMuteWords = () => {
        onClose();
        setSettingsPage('mutedWords');
        setIsSettingsOpen(true);
    };

    const handleMuteUserAction = async () => {
        if (post?.author.id) {
            try {
                const success = await muteUser(post.author.id);
                if (success) {
                    if (onPostHidden) onPostHidden(post.id);
                    showToast(`@${post.author.handle} muted`);
                } else {
                    showToast('Failed to mute user');
                }
            } catch {
                showToast('Failed to mute user');
            }
        }
    };

    const handleBlockUserAction = async () => {
        if (post?.author.id) {
            try {
                const success = await blockUser(post.author.id);
                if (success) {
                    if (onPostHidden) onPostHidden(post.id);
                    showToast(`@${post.author.handle} blocked`);
                } else {
                    showToast('Failed to block user');
                }
            } catch {
                showToast('Failed to block user');
            }
        }
    };

    const handleReportAction = async () => {
        if (post?.uri && post?.cid) {
            try {
                const success = await reportPost(post.uri, post.cid);
                if (success) {
                    if (onPostHidden) onPostHidden(post.id);
                    showToast('Report submitted');
                } else {
                    showToast('Failed to submit report');
                }
            } catch {
                showToast('Failed to submit report');
            }
        }
    };

    const handleDeleteAction = async () => {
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

    const handlePinAction = async () => {
        if (post?.uri && post.cid) {
            try {
                const success = await pinPost(post.uri, post.cid);
                if (success) {
                    showToast('Post pinned to profile');
                } else {
                    showToast('Failed to pin post');
                }
            } catch {
                showToast('Failed to pin post');
            }
        }
    };


    if (!isRendered) return null;

    return (
        <div className="absolute inset-0 z-[220] flex items-end justify-center pointer-events-none">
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
                className={`w-full max-w-md bg-[#0a0a0a]/60 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} pb-4 max-h-[calc(100dvh-70px)] flex flex-col`}
            >
                {/* Toast Notification */}
                {toastMessage && (
                    <div className="absolute top-[-60px] left-1/2 -translate-x-1/2 bg-white text-black px-4 py-2 rounded-full font-bold text-xs shadow-xl animate-heart-beat z-50 whitespace-nowrap pointer-events-none">
                        {toastMessage}
                    </div>
                )}

                {/* Handle */}
                <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-4 pointer-events-none flex-shrink-0" />

                <div
                    ref={scrollContainerRef}
                    className="px-3 pb-2 flex flex-col gap-2.5 overflow-y-auto no-scrollbar"
                >

                    {/* Quick actions */}
                    <div className="grid grid-cols-4 gap-1.5">
                        <QuickTile icon={Icons.Bookmark} label={isSaved ? 'Saved' : 'Save'} active={isSaved} onClick={handleToggleSaveAction} />
                        <QuickTile icon={Icons.Languages || Icons.Globe} label="Translate" onClick={handleTranslate} />
                        <QuickTile icon={Icons.Clipboard} label="Copy text" onClick={handleCopy} />
                        <QuickTile icon={Icons.EyeOff} label="Hide" onClick={handleHide} />
                    </div>

                    <PlaybackControls kind={postKind} onFullScreen={handleFullScreen} />

                    {isOwnPost ? (
                        <>
                            <Rows
                                expandedId={expandedId}
                                onExpand={setExpandedId}
                                items={[
                                    { id: 'pin', label: 'Pin to profile', icon: 'Pin', kind: 'action', onSelect: handlePinAction },
                                    { id: 'replies', label: 'Who can reply', icon: 'MessageSquare', kind: 'choice', options: REPLY_AUDIENCE_OPTIONS, value: replyAudience, onSelect: handleReplyAudience },
                                ]}
                            />
                            <Rows items={[{ id: 'delete', label: 'Delete post', icon: 'Trash2', kind: 'action', danger: true, onSelect: handleDeleteAction }]} />
                        </>
                    ) : (
                        <>
                            <div className="bg-white/5 rounded-xl flex border border-white/5 overflow-hidden">
                                <FeedbackButton icon={Icons.Smile} label="Show more like this" onClick={() => handleFeedback('more')} />
                                <div className="w-[1px] bg-white/10 my-2"></div>
                                <FeedbackButton icon={Icons.Frown} label="Show less like this" onClick={() => handleFeedback('less')} />
                            </div>
                            <Rows items={[
                                { id: 'muteThread', label: 'Mute this thread', icon: 'BellOff', kind: 'action', onSelect: handleMuteThreadAction },
                                { id: 'muteWords', label: 'Mute words & tags', icon: 'Filter', kind: 'action', onSelect: handleMuteWords },
                                { id: 'muteUser', label: `Mute @${post?.author.handle ?? ''}`, labelNode: <>Mute <span className={HANDLE_CLASS}>@{post?.author.handle}</span></>, icon: 'VolumeX', kind: 'action', onSelect: handleMuteUserAction },
                            ]} />
                            <Rows items={[
                                { id: 'block', label: `Block @${post?.author.handle ?? ''}`, labelNode: <>Block <span className={HANDLE_CLASS}>@{post?.author.handle}</span></>, icon: 'UserX', kind: 'action', danger: true, onSelect: handleBlockUserAction },
                                { id: 'report', label: 'Report post', icon: 'AlertTriangle', kind: 'action', danger: true, onSelect: handleReportAction },
                            ]} />
                        </>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ContextMenuDrawer;
