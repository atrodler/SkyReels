import { SheetGrip } from '../shared/SheetGrip';
import { NeedsAccount } from '../shared/NeedsAccount';
import { useInFront } from '../../hooks/useInFront';
import React, { useEffect, useRef, useState } from 'react';
import { openTranslation } from '../../utils/translate';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useBackOverlay } from '../../hooks/useBackState';
import { Icons, type IconType } from '../../constants';
import type { Comment } from '../../types';
import {
    agent, muteUser, blockUser, deletePost, setPinnedPost, createBookmark, deleteBookmark,
    setReplyHiddenForEveryone, setThreadMuted, getQuotesAllowed, setQuotesAllowed, getMyPinnedPostUri,
    type ThreadRootInfo,
} from '../../services/atp';
import { mapPostToLocal, type RawPostRecord } from '../../services/mappers';
import { hidePost } from '../../services/preferences';
import { usePreferencesMutation } from '../../hooks/usePreferences';
import { useStoreSetters } from '../../store/useAppStore';
import { KEY_AUTHOR_FEED } from '../../hooks/queryKeys';
import { notify } from '../../services/notices';
import { useBigScreen } from '../../utils/desktop';

/*
 * The ⋯ menu of a reply in the comments drawer (design round 2, owner 2026-12-08,
 * docs/history/design/comments/options-2.png): the post menu's look; every option is one Bluesky offers and
 * really works. It changes with whose reply it is:
 * - someone's reply: Save · Translate · Copy text · Share, Mute conversation, Mute words & tags,
 *   Hide reply for me, Mute / Block @handle, Report reply;
 * - someone's reply on MY post: + Hide reply for everyone (the threadgate's `hiddenReplies`);
 * - my reply: Pin to profile, Edit interaction settings (a view of the same sheet: who can reply is
 *   the first post's, only quotes can be changed — the postgate), Mute conversation, Delete (asks first).
 */

export type ReplyChange = 'hiddenForMe' | 'hiddenForEveryone' | 'shownForEveryone' | 'deleted' | 'muted' | 'blocked' | 'reported';

interface ReplyMenuProps {
    comment: Comment | null;
    root?: ThreadRootInfo;
    /** The reply is already hidden by the thread's author. */
    isHiddenForEveryone?: boolean;
    threadMuted: boolean;
    onThreadMuted: (muted: boolean) => void;
    onClose: () => void;
    onChange: (change: ReplyChange, comment: Comment) => void;
    onBookmarked: (comment: Comment, saved: boolean) => void;
}

const QuickTile: React.FC<{ icon: IconType; label: string; onClick: () => void; active?: boolean }> = ({ icon: Icon, label, onClick, active }) => (
    <button onClick={onClick} aria-pressed={active}
        className={`flex flex-col items-center justify-center gap-1.5 h-[60px] rounded-xl border active:scale-95 transition-all ${active ? 'bg-blue-500/15 border-blue-400/30' : 'bg-white/5 border-white/5 [@media(hover:hover)]:hover:bg-white/10'}`}>
        <Icon size={16} className={active ? 'text-blue-400 fill-current' : 'text-white/90'} />
        <span className={`text-[10px] font-bold leading-none ${active ? 'text-blue-300' : 'text-gray-300'}`}>{label}</span>
    </button>
);

const Row: React.FC<{ icon: IconType; label: React.ReactNode; ariaLabel?: string; sub?: string; danger?: boolean; value?: string; onClick: () => void }> = ({ icon: Icon, label, ariaLabel, sub, danger, value, onClick }) => (
    <button onClick={onClick} aria-label={ariaLabel}
        className="w-full flex items-center gap-3 px-3.5 min-h-[44px] py-1.5 border-b border-white/5 last:border-0 text-left active:bg-white/10 [@media(hover:hover)]:hover:bg-white/5 transition-colors">
        <Icon size={16} className={`flex-shrink-0 ${danger ? 'text-red-500/80' : 'text-zinc-500'}`} />
        <span className="flex-1 min-w-0">
            <span className={`block text-[12.5px] font-bold truncate ${danger ? 'text-red-500' : 'text-zinc-200'}`}>{label}</span>
            {sub && <span className="block text-[9.5px] text-zinc-500 truncate">{sub}</span>}
        </span>
        {value && <span className="text-[10.5px] font-bold text-zinc-500">{value}</span>}
        <Icons.ChevronRight size={12} className="text-white/20 flex-shrink-0" />
    </button>
);

const Card: React.FC<{ children: React.ReactNode; tone?: 'blue' | 'red' }> = ({ children, tone }) => (
    <div className={`rounded-xl overflow-hidden border ${tone === 'blue' ? 'border-blue-400/20 bg-blue-500/[0.07]' : 'bg-white/5 border-white/5'}`}>{children}</div>
);

/** Who can reply, from the first post's threadgate rules. */
const describeReplyRules = (allow?: { $type: string }[]): string => {
    if (!allow) return 'Everyone';
    if (allow.length === 0) return 'Nobody';
    const names = allow.map((r) => r.$type.endsWith('#followerRule') ? 'their followers'
        : r.$type.endsWith('#followingRule') ? 'people they follow'
        : r.$type.endsWith('#mentionRule') ? 'mentioned users'
        : r.$type.endsWith('#listRule') ? 'users in a list' : 'some users');
    const text = names.join(', ');
    return text.charAt(0).toUpperCase() + text.slice(1);
};

const HANDLE = 'text-zinc-400';

const ReplyMenu: React.FC<ReplyMenuProps> = ({ comment: commentProp, root, isHiddenForEveryone, threadMuted, onThreadMuted, onClose, onChange, onBookmarked }) => {
    const isOpen = !!commentProp;
    useInFront(isOpen);
    /** Big screens: over the whole window, not only the comments' column (its edges and the other column stayed sharp, owner 2026-12-29). */
    const big = useBigScreen();
    const [comment, setComment] = useState<Comment | null>(commentProp);
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const [view, setView] = useState<'main' | 'interaction'>('main');
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [saved, setSaved] = useState(false);
    const [pinned, setPinned] = useState<boolean | null>(null);
    const [quotes, setQuotes] = useState<boolean | null>(null);
    const drawerRef = useRef<HTMLDivElement>(null);
    const queryClient = useQueryClient();
    const preferencesMutation = usePreferencesMutation();
    const {
        setIsSettingsOpen, setSettingsPage, setReportTarget, setShareTarget, setShareDrawerOpen
    } = useStoreSetters();

    const me = agent.did;
    const isMine = !!comment && comment.author.id === me;
    const onMyPost = !!root && root.authorDid === me && !isMine;
    const handle = comment?.author.handle.replace('@', '') ?? '';

    useEffect(() => {
        let t: ReturnType<typeof setTimeout>;
        if (commentProp) {
            setComment(commentProp);
            setIsRendered(true);
            setView('main');
            setConfirmDelete(false);
            setSaved(!!commentProp.isBookmarked);
            setPinned(null);
            setQuotes(null);
            if (commentProp.author.id === agent.did && commentProp.uri) {
                getMyPinnedPostUri().then((uri) => setPinned(uri === commentProp.uri)).catch(() => setPinned(false));
            }
        } else {
            setIsAnimating(false);
            t = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(t);
    }, [commentProp]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered, () => (view === 'interaction' ? setView('main') : onClose()), view === 'interaction');
    useBackOverlay('replyInteraction', isOpen && view === 'interaction', (open: boolean) => setView(open ? 'interaction' : 'main'));
    useEffect(() => {
        if (view !== 'interaction' || !comment?.uri || quotes !== null) return;
        getQuotesAllowed(comment.uri).then(setQuotes).catch(() => setQuotes(true));
    }, [view, comment?.uri, quotes]);
    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            if (view === 'interaction') setView('main'); else onClose();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [isOpen, view, onClose]);

    if (!isRendered || !comment) return null;

    const done = (message: string, close = true) => {
        notify(message);
        if (close) onClose();
    };
    const run = async (work: () => Promise<unknown>, ok: string, fail: string, after?: () => void) => {
        try { await work(); after?.(); done(ok); } catch { done(fail, false); }
    };

    const rootUri = root?.uri ?? (comment.raw?.record as RawPostRecord | undefined)?.reply?.root?.uri ?? comment.uri!;

    const handleSave = async () => {
        if (!comment.uri || !comment.cid) return;
        const next = !saved;
        setSaved(next);
        try {
            if (next) await createBookmark(comment.uri, comment.cid); else await deleteBookmark(comment.uri);
            onBookmarked(comment, next);
            done(next ? 'Reply saved' : 'Removed from saved', false);
        } catch { setSaved(!next); done("Couldn't save it", false); }
    };
    const handleTranslate = () => {
        if (comment.text) openTranslation(comment.text);
        onClose();
    };
    const handleCopy = () => {
        navigator.clipboard?.writeText(comment.text || '').catch(() => { });
        done('Text copied to clipboard');
    };
    const handleShare = () => {
        if (!comment.raw) return;
        onClose();
        setShareTarget({ type: 'POST', data: mapPostToLocal(comment.raw) });
        setShareDrawerOpen(true);
    };
    const handleHideForEveryone = () => {
        const hide = !isHiddenForEveryone;
        run(() => setReplyHiddenForEveryone(root!.uri, comment.uri!, hide), hide ? 'Reply hidden for everyone' : 'Reply shown again',
            "Couldn't change it", () => onChange(hide ? 'hiddenForEveryone' : 'shownForEveryone', comment));
    };
    const handleMuteThread = () => {
        const mute = !threadMuted;
        run(() => setThreadMuted(rootUri, mute), mute ? 'Conversation muted' : 'Conversation unmuted', "Couldn't change it", () => onThreadMuted(mute));
    };
    const handleMuteWords = () => {
        onClose();
        setSettingsPage('mutedWords');
        setIsSettingsOpen(true);
    };
    const handleHideForMe = () => {
        const uri = comment.uri!;
        preferencesMutation.mutate({
            run: () => hidePost(uri),
            optimistic: (prefs) => ({ ...prefs, moderationPrefs: { ...prefs.moderationPrefs, hiddenPosts: [...prefs.moderationPrefs.hiddenPosts.filter((u: string) => u !== uri), uri] } }),
        });
        onChange('hiddenForMe', comment);
        done('Reply hidden');
    };
    const handleMute = () => run(async () => { if (!(await muteUser(comment.author.id))) throw new Error(); }, `@${handle} muted`, "Couldn't mute", () => onChange('muted', comment));
    const handleBlock = () => run(async () => { if (!(await blockUser(comment.author.id))) throw new Error(); }, `@${handle} blocked`, "Couldn't block", () => onChange('blocked', comment));
    const handleReport = () => {
        onClose();
        setReportTarget({
            kind: 'post', subject: { kind: 'record', uri: comment.uri!, cid: comment.cid! }, collection: 'app.bsky.feed.post',
            preview: { name: comment.author.displayName || comment.author.handle, avatarUrl: comment.author.avatarUrl, text: comment.text },
            onReported: () => onChange('reported', comment),
        });
    };
    const handlePin = () => {
        const pin = !pinned;
        run(() => setPinnedPost(pin ? { uri: comment.uri!, cid: comment.cid! } : null), pin ? 'Pinned to your profile' : 'Unpinned', "Couldn't change it", () => {
            setPinned(pin);
            queryClient.invalidateQueries({ queryKey: [KEY_AUTHOR_FEED] });
        });
    };
    const handleQuotes = async (allowed: boolean) => {
        const before = quotes;
        setQuotes(allowed);
        try { await setQuotesAllowed(comment.uri!, allowed); } catch { setQuotes(before); done("Couldn't save it", false); }
    };
    const handleDelete = () => run(async () => { if (!(await deletePost(comment.uri!))) throw new Error(); }, 'Reply deleted', "Couldn't delete it", () => onChange('deleted', comment));

    const first = comment.media?.[0];
    const preview = (
        <div className="flex items-center gap-2.5 px-1 pb-0.5">
            <img src={comment.author.avatarUrl} alt="" className="w-[22px] h-[22px] rounded-full object-cover flex-shrink-0" />
            <div className="min-w-0 flex-1">
                <div className="text-[10.5px] font-bold text-zinc-400 truncate">@{handle}</div>
                <div className="text-[11.5px] text-zinc-300 truncate">{comment.text || (first ? (first.kind === 'video' ? 'Video' : first.kind === 'gif' ? 'GIF' : 'Photo') : '')}</div>
            </div>
            {first?.thumb && <img src={first.thumb} alt="" className="w-8 h-8 rounded-md object-cover flex-shrink-0" />}
        </div>
    );

    const mainView = confirmDelete ? (
        <div className="flex flex-col gap-2.5">
            {preview}
            <div className="text-[14px] font-bold text-center pt-1">Delete this reply?</div>
            <div className="text-[11.5px] text-zinc-400 text-center -mt-1.5">It can't be undone.</div>
            <div className="flex gap-2">
                <button onClick={() => setConfirmDelete(false)} className="flex-1 h-11 rounded-xl bg-white/10 font-bold text-[13px] active:scale-95">Cancel</button>
                <button onClick={handleDelete} className="flex-1 h-11 rounded-xl bg-red-500 text-white font-bold text-[13px] active:scale-95">Delete</button>
            </div>
        </div>
    ) : (
        <div className="flex flex-col gap-2.5">
            {preview}
            <div className="grid grid-cols-4 gap-1.5">
                <NeedsAccount reason="save" inRow><QuickTile icon={Icons.Bookmark} label={saved ? 'Saved' : 'Save'} active={saved} onClick={handleSave} /></NeedsAccount>
                <QuickTile icon={Icons.Languages} label="Translate" onClick={handleTranslate} />
                <QuickTile icon={Icons.Clipboard} label="Copy text" onClick={handleCopy} />
                <QuickTile icon={Icons.Share} label="Share" onClick={handleShare} />
            </div>
            {onMyPost && (
                <Card tone="blue">
                    <Row icon={isHiddenForEveryone ? Icons.MessageSquare : Icons.MessageSquareOff}
                        label={isHiddenForEveryone ? 'Show reply for everyone' : 'Hide reply for everyone'}
                        sub={isHiddenForEveryone ? 'It leaves “Hidden replies” for everybody' : 'Your post: it moves to “Hidden replies” for all'}
                        onClick={handleHideForEveryone} />
                </Card>
            )}
            {isMine ? (
                <>
                    <Card>
                        <Row icon={pinned ? Icons.PinOff : Icons.Pin} label={pinned ? 'Unpin from profile' : 'Pin to profile'} sub={pinned ? 'It shows first on your profile' : 'It will show first on your profile'} onClick={handlePin} />
                        <Row icon={Icons.SlidersHorizontal} label="Edit interaction settings" sub="Who can quote this reply" onClick={() => setView('interaction')} />
                        <Row icon={threadMuted ? Icons.Bell : Icons.BellOff} label={threadMuted ? 'Unmute conversation' : 'Mute conversation'} sub={threadMuted ? 'Get notifications from this thread again' : 'No notifications from this thread'} onClick={handleMuteThread} />
                    </Card>
                    <Card><Row icon={Icons.Trash2} label="Delete reply" sub="Asks first" danger onClick={() => setConfirmDelete(true)} /></Card>
                </>
            ) : (
                <>
                    <NeedsAccount reason="moderate"><Card>
                        <Row icon={threadMuted ? Icons.Bell : Icons.BellOff} label={threadMuted ? 'Unmute conversation' : 'Mute conversation'} sub={threadMuted ? 'Get notifications from this thread again' : 'No notifications from this thread'} onClick={handleMuteThread} />
                        <Row icon={Icons.ListFilter} label="Mute words & tags" onClick={handleMuteWords} />
                        <Row icon={Icons.EyeOff} label="Hide reply for me" onClick={handleHideForMe} />
                    </Card></NeedsAccount>
                    <NeedsAccount reason="moderate"><Card>
                        <Row icon={Icons.VolumeX} ariaLabel={`Mute @${handle}`} label={<>Mute <span className={HANDLE}>@{handle}</span></>} onClick={handleMute} />
                        <Row icon={Icons.UserX} ariaLabel={`Block @${handle}`} label={<>Block <span className={HANDLE}>@{handle}</span></>} danger onClick={handleBlock} />
                        <Row icon={Icons.Flag} label="Report reply" danger onClick={handleReport} />
                    </Card></NeedsAccount>
                </>
            )}
        </div>
    );

    const QUOTE_CHOICES: { value: boolean; label: string; icon: IconType }[] = [{ value: true, label: 'Allow', icon: Icons.Check }, { value: false, label: "Don't allow", icon: Icons.Ban }];
    const rootIsMine = root?.authorDid === me;
    const interactionView = (
        <div className="flex flex-col gap-2.5" data-reply-interaction>
            <div className="flex items-center justify-between px-0.5 -mt-1">
                <button onClick={() => setView('main')} aria-label="Back" className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-zinc-300 active:scale-90"><Icons.ArrowLeft size={16} /></button>
                <span className="text-[13px] font-bold">Interaction settings</span>
                <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-zinc-300 active:scale-90"><Icons.X size={15} /></button>
            </div>
            {preview}
            <div className="bg-white/5 rounded-xl border border-white/5 p-3">
                <div className="flex items-center gap-2 text-[12.5px] font-bold"><Icons.MessageSquare size={15} className="text-zinc-500" />Who can reply</div>
                <div className="mt-2 flex items-start gap-2 text-[11px] text-zinc-400 leading-snug" data-reply-gate>
                    <Icons.Lock size={13} className="text-zinc-500 mt-px flex-shrink-0" />
                    {rootIsMine
                        ? <span>Chosen on your first post for the whole conversation: <b className="text-zinc-200">{describeReplyRules(root?.allow)}</b>. Change it from that post’s menu.</span>
                        : <span>Chosen by <b className="text-zinc-200">@{root?.authorHandle ?? 'the author'}</b> for the whole conversation: <b className="text-zinc-200">{describeReplyRules(root?.allow)}</b>. Only the author of the first post can change it.</span>}
                </div>
            </div>
            <div className="bg-white/5 rounded-xl border border-white/5 p-3">
                <div className="flex items-center gap-2 text-[12.5px] font-bold"><Icons.Quote size={15} className="text-zinc-500" />Quote posts</div>
                <div role="radiogroup" aria-label="Quote posts" className="mt-2.5 flex gap-[3px] p-[3px] rounded-[12px] bg-black/25 border border-white/[0.06]">
                    {QUOTE_CHOICES.map((c) => {
                        const on = quotes === c.value;
                        return (
                            <button key={String(c.value)} role="radio" aria-checked={on} aria-label={c.label} disabled={quotes === null}
                                onClick={() => { if (!on) handleQuotes(c.value); }}
                                style={{ flexGrow: on ? 2.2 : 1 }}
                                className={`basis-0 min-w-0 h-[32px] rounded-[9px] flex items-center justify-center overflow-hidden transition-[flex-grow,background-color,color] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${on ? 'bg-white/[0.13] text-white' : 'text-gray-400'}`}>
                                <c.icon size={15} className={on ? 'text-blue-400' : ''} />
                                <span aria-hidden="true" className={`text-[11px] font-bold whitespace-nowrap overflow-hidden transition-[max-width,opacity,margin] duration-300 ${on ? 'max-w-[90px] opacity-100 ml-1.5' : 'max-w-0 opacity-0'}`}>{c.label}</span>
                            </button>
                        );
                    })}
                </div>
                <div className="text-[10.5px] text-zinc-500 mt-2">
                    {quotes === null ? 'Loading…' : quotes ? 'Anyone can quote this reply.' : 'Nobody can quote this reply. Quotes already made are kept.'}
                </div>
            </div>
        </div>
    );

    const menu = (
        <div className="sheet-place absolute inset-0 z-[300] flex items-end justify-center pointer-events-none">
            <div className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
            <div
                ref={drawerRef}
                role="dialog"
                aria-modal="true"
                aria-label="Reply options"
                data-reply-menu
                className={`sheet relative w-full md:max-w-md bg-[#0a0a0a]/80 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} max-h-[calc(100dvh-70px-var(--sat))] flex flex-col`}
            >
                <SheetGrip space={28} />
                <div key={view + String(confirmDelete)} className="px-3 pb-[calc(16px+env(safe-area-inset-bottom))] overflow-y-auto no-scrollbar animate-fade-in">
                    {view === 'interaction' ? interactionView : mainView}
                </div>
            </div>
        </div>
    );
    return big ? createPortal(menu, document.body) : menu;
};

export default ReplyMenu;
