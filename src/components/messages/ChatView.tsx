import { useGiveStatusLight } from '../../utils/statusLight';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icons, type IconType } from '../../constants';
import { ChatMessage, ChatNoticeKind, Conversation, Post, User } from '../../types';
import { hapticMedium } from '../../services/capacitor';
import { LONG_PRESS_MOVE_TOLERANCE_PX } from '../../config';
import { shortName } from '../../services/chatMappers';
import GroupPicture from './GroupPicture';
import { CornerGlow, type Glow, profileGradient, useGlow, useProfileHue } from '../profile/ProfileGlow';
import { useProfileQuery } from '../../hooks/useQueries';
import { useBigScreen } from '../../utils/desktop';
import { agent, signedInUser } from '../../services/atp';

/*
 * Open chat, design "final" (owner, 2026-12-05; docs/history/design/messages). Its look since 2026-12-15 (design "M3",
 * docs/history/design/round-12-15/chat-glow.png): the other person's profile glow comes out of the top left corner and
 * mine out of the bottom right (components/profile/ProfileGlow.tsx `CornerGlow`); my messages filled with my profile's
 * colour, theirs solid dark grey with a thin ring in their profile's colour (owner: solid, not glass); shared posts as
 * mini reels; double
 * tap a message to send ❤️ (the feed's heart animation); "↓ N new" when new
 * messages arrive while reading further up; a floating glass composer.
 * A group (owner 2026-12-27, design "A", docs/history/design/messages-groups/2-chat.png): each person's name over their
 * first bubble and photo beside the last one, rings in each one's colour, and what happens in the group as notices.
 */

/** Each person's colour, set on the chat (`--chat-mine`, `--chat-theirs`); blue → violet until it is known. */
const GRADIENT = 'linear-gradient(135deg, #3b82f6, #7c3aed)';
// A 1.5 px gradient ring: the gradient fills the box, the mask keeps only its padding.
const RING_STYLE: React.CSSProperties = {
    padding: 1.5,
    background: `var(--chat-theirs, ${GRADIENT})`,
    WebkitMask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
    WebkitMaskComposite: 'xor',
    mask: 'linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0)',
    maskComposite: 'exclude',
} as React.CSSProperties;

// A message that is a single emoji shows on its own, big, without a bubble.
const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
const isSingleEmoji = (text?: string) => {
    const t = (text || '').trim();
    if (!t || t.length > 32 || !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(t)) return false;
    const parts = segmenter ? Array.from(segmenter.segment(t)) : Array.from(t);
    return parts.length === 1;
};

const GROUP_GAP_MS = 5 * 60 * 1000;
const NEAR_BOTTOM_PX = 120;
const DOUBLE_TAP_MS = 300;

const timeOf = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};
const dayKey = (iso?: string) => {
    const d = iso ? new Date(iso) : null;
    return d && !isNaN(d.getTime()) ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}` : '';
};
const dayLabel = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    const today = new Date();
    const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((start(today) - start(d)) / 86400000);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Yesterday';
    return d.toLocaleDateString(undefined, { weekday: diff < 7 ? 'long' : undefined, day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
};

type Item =
    | { kind: 'day'; key: string; label: string }
    | { kind: 'notice'; key: string; message: ChatMessage }
    | { kind: 'message'; key: string; message: ChatMessage; first: boolean; last: boolean };

/** Messages with day pills; consecutive messages from the same sender within 5 min form a group. */
const layout = (messages: ChatMessage[]): Item[] => {
    const items: Item[] = [];
    messages.forEach((m, i) => {
        const prev = messages[i - 1];
        const next = messages[i + 1];
        if (!prev || dayKey(prev.sentAtIso) !== dayKey(m.sentAtIso)) {
            items.push({ kind: 'day', key: `day-${m.id}`, label: dayLabel(m.sentAtIso) });
        }
        if (m.notice) { items.push({ kind: 'notice', key: m.id, message: m }); return; }
        const joins = (a?: ChatMessage, b?: ChatMessage) => !!a && !!b && !a.notice && !b.notice
            && a.isSelf === b.isSelf && a.sender.did === b.sender.did
            && dayKey(a.sentAtIso) === dayKey(b.sentAtIso)
            && Math.abs(new Date(b.sentAtIso || 0).getTime() - new Date(a.sentAtIso || 0).getTime()) < GROUP_GAP_MS;
        items.push({ kind: 'message', key: m.id, message: m, first: !joins(prev, m), last: !joins(m, next) });
    });
    return items;
};

const HeartBurst: React.FC = () => (
    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10" aria-hidden="true">
        <div className="animate-heart-beat">
            <svg width="84" height="84" viewBox="0 0 24 24" fill="#ef4444" stroke="none" style={{ filter: 'drop-shadow(0 0 15px rgba(239, 68, 68, 0.8)) drop-shadow(0 0 35px rgba(239, 68, 68, 0.4))' }}>
                <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
            </svg>
        </div>
    </div>
);

/** A shared post as a mini reel (9:16 cover). Owner 2026-12-21: only the kind of post at the top left (Image, Video,
 *  Carousel, Text), the big play button for a video, and the author (photo + name) at the bottom left; no caption.
 *  A text-only post shows its words, since they are the post itself. Tap opens it. */
const SharedPost: React.FC<{ post: Post; onOpen: (post: Post) => void }> = ({ post, onOpen }) => {
    const cover = post.thumbUrl || post.imageUrl || post.images?.[0];
    const photos = post.images?.length ?? 0;
    const kind = post.videoUrl ? 'Video' : photos > 1 ? 'Carousel' : cover ? 'Image' : 'Text';
    const KindIcon = kind === 'Video' ? Icons.Play : kind === 'Carousel' ? Icons.Copy : kind === 'Image' ? Icons.Image : Icons.Type;
    return (
        <button
            onClick={(e) => { e.stopPropagation(); onOpen(post); }}
            aria-label={`Shared post by ${post.author.displayName || post.author.handle}`}
            data-shared-post
            className="w-[150px] h-[230px] rounded-[18px] overflow-hidden relative border border-white/10 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.8)] bg-gradient-to-br from-gray-700 to-gray-900 text-left active:scale-[0.98] transition-transform"
        >
            {cover && <img src={cover} alt="" draggable={false} className="absolute inset-0 w-full h-full object-cover" />}
            {!cover && post.text && (
                <span className="absolute inset-x-3 top-10 bottom-12 flex items-center text-[12px] font-semibold text-white/90 leading-snug overflow-hidden"><span className="line-clamp-6">{post.text}</span></span>
            )}
            <span data-shared-kind className="absolute top-2 left-2 px-2 h-[22px] rounded-full bg-black/40 backdrop-blur text-[10px] font-bold text-white flex items-center gap-1">
                <KindIcon size={11} strokeWidth={2.5} fill={kind === 'Video' ? 'white' : 'none'} /> {kind}{kind === 'Carousel' ? ` · ${photos}` : ''}
            </span>
            {post.videoUrl && (
                <span className="absolute inset-0 flex items-center justify-center"><span className="w-12 h-12 rounded-full bg-black/35 backdrop-blur-md border border-white/20 flex items-center justify-center text-white"><Icons.Play size={22} className="ml-0.5" fill="white" /></span></span>
            )}
            <span className="absolute bottom-0 left-0 right-0 p-2.5 pt-6 bg-gradient-to-t from-black/75 to-transparent">
                <span data-shared-author className="flex items-center gap-1.5">
                    <img src={post.author.avatarUrl} alt="" className="w-[18px] h-[18px] rounded-full object-cover bg-gray-800 shrink-0" />
                    <span className="text-[11px] font-bold text-white truncate">{post.author.displayName || post.author.handle}</span>
                </span>
            </span>
        </button>
    );
};

const NOTICE_ICONS: Record<ChatNoticeKind, IconType> = {
    joined: Icons.UserPlus, left: Icons.LogOut, renamed: Icons.Pencil, closed: Icons.Lock, opened: Icons.MessageCircle, link: Icons.Link, other: Icons.Users,
};
const Notice: React.FC<{ message: ChatMessage }> = ({ message }) => {
    const Icon = NOTICE_ICONS[message.notice!];
    return (
        <div data-chat-notice={message.notice} className="flex justify-center px-6 pt-3">
            <span className="flex items-center gap-1.5 text-[11px] text-white/50 text-center"><Icon size={12} className="shrink-0" />{message.text}</span>
        </div>
    );
};

/** A person's colour, light enough to read their name on the dark chat. */
const nameColour = (hue: number) => `hsl(${hue} 85% 74%)`;

/** The message this one answers: a line in its writer's colour, their name and its words. */
const Quote: React.FC<{ reply: NonNullable<ChatMessage['replyTo']>; mine: boolean }> = ({ reply, mine }) => {
    const hue = useProfileHue(reply.user);
    const colour = mine || !reply.user ? '#fff' : nameColour(hue);
    return (
        <span data-reply-quote className={`block mb-1.5 pl-2 border-l-2 text-[11.5px] leading-[15px] ${mine ? 'text-white/80' : 'text-white/60'}`} style={{ borderColor: colour }}>
            {reply.name && <b className="block truncate" style={{ color: colour }}>{reply.name}</b>}
            <span className="line-clamp-2">{reply.text}</span>
        </span>
    );
};

interface BubbleProps {
    /** In a group: their name, photo and colour; undefined in a chat with one person. */
    onPersonClick?: (user: User) => void;
    message: ChatMessage;
    first: boolean;
    last: boolean;
    burst: boolean;
    onDoubleTap: (message: ChatMessage) => void;
    onOpenPost: (post: Post) => void;
    onLongPress: (message: ChatMessage, element: HTMLElement) => void;
    onReact: (message: ChatMessage, value: string) => void;
}

const LONG_PRESS_MS = 450;

const Bubble: React.FC<BubbleProps> = React.memo(({ message, first, last, burst, onDoubleTap, onOpenPost, onLongPress, onReact, onPersonClick }) => {
    const mine = !!message.isSelf;
    const person = onPersonClick && !mine ? message.sender.user : undefined;
    const hue = useProfileHue(person);
    const lastTap = useRef(0);
    const columnRef = useRef<HTMLDivElement>(null);
    // Long press (finger held still) opens the reactions + menu; the click that
    // follows it is ignored (it is not a tap).
    const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout> } | null>(null);
    const pressed = useRef(false);
    const cancelPress = () => { if (press.current) { clearTimeout(press.current.timer); press.current = null; } };
    const openMenu = () => {
        cancelPress();
        if (message.deleted || !columnRef.current) return;
        pressed.current = true;
        lastTap.current = 0;
        hapticMedium();
        onLongPress(message, columnRef.current);
    };
    const handlePointerDown = (e: React.PointerEvent) => {
        // Any button: a second right click on the same message opens the menu again.
        cancelPress();
        pressed.current = false;
        if (e.button !== 0) return;
        press.current = { x: e.clientX, y: e.clientY, timer: setTimeout(openMenu, LONG_PRESS_MS) };
    };
    const handlePointerMove = (e: React.PointerEvent) => {
        const p = press.current;
        if (p && Math.hypot(e.clientX - p.x, e.clientY - p.y) > LONG_PRESS_MOVE_TOLERANCE_PX) cancelPress();
    };
    useEffect(() => cancelPress, []);
    const reactions = useMemo(() => {
        const counts = new Map<string, { count: number; mine: boolean }>();
        for (const r of message.reactions ?? []) {
            const c = counts.get(r.value) ?? { count: 0, mine: false };
            counts.set(r.value, { count: c.count + 1, mine: c.mine || r.mine });
        }
        return [...counts.entries()];
    }, [message.reactions]);

    const handleTap = (e: React.MouseEvent) => {
        if (pressed.current) return; // the click after a long press
        if (message.deleted) return;
        if (e.timeStamp - lastTap.current < DOUBLE_TAP_MS) {
            lastTap.current = 0;
            onDoubleTap(message);
        } else {
            lastTap.current = e.timeStamp;
        }
    };

    const bigEmoji = !message.deleted && !message.post && !message.replyTo && isSingleEmoji(message.text);
    // Rounded bubbles; the last of a group points to its side with a small corner.
    const shape = `rounded-[20px] ${last ? (mine ? 'rounded-br-[6px]' : 'rounded-bl-[6px]') : ''}`;

    return (
        <div data-message-id={message.id} style={person ? { '--chat-theirs': profileGradient(hue) } as React.CSSProperties : undefined} className={`flex ${mine ? 'justify-end' : 'justify-start'} ${first ? 'mt-3' : 'mt-[3px]'}`}>
            <div ref={columnRef} className={`flex flex-col ${mine ? 'items-end' : 'items-start'} max-w-[78%] min-w-0 ${onPersonClick && !mine ? 'ml-9' : ''}`}>
                {person && first && <button data-sender-name onClick={() => onPersonClick!(person)} className="max-w-full px-1 mb-1 text-[11px] font-bold truncate" style={{ color: nameColour(hue) }}>{shortName(person)}</button>}
                <div className="relative">
                {person && last && (
                    <button data-sender-photo aria-label={`Open ${person.displayName || person.handle}`} onClick={() => onPersonClick!(person)} className="absolute -left-9 bottom-0 w-7 h-7 active:scale-90 transition-transform">
                        <img src={person.avatarUrl} alt="" draggable={false} className="w-7 h-7 rounded-full object-cover bg-gray-800" />
                    </button>
                )}
                <div
                    className="relative select-none [-webkit-touch-callout:none]"
                    onClickCapture={(e) => { if (pressed.current) { e.stopPropagation(); e.preventDefault(); } }}
                    onClick={handleTap}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={cancelPress}
                    onPointerCancel={cancelPress}
                    onPointerLeave={cancelPress}
                    onContextMenu={(e) => { e.preventDefault(); if (!press.current && !pressed.current) openMenu(); }}
                >
                    {message.post && <div className={message.text ? 'mb-[3px]' : ''}><SharedPost post={message.post} onOpen={onOpenPost} /></div>}
                    {bigEmoji ? (
                        <div data-big-emoji className="px-1 text-[56px] leading-[1.15] select-none">{message.text!.trim()}</div>
                    ) : (message.text || !message.post) && (
                        <div
                            data-bubble={mine ? 'mine' : 'theirs'}
                            className={`relative px-3.5 py-2 text-[13.5px] leading-snug break-words whitespace-pre-wrap text-white ${shape} ${mine ? '' : 'bg-[#262628]'} ${message.deleted ? 'italic opacity-60' : ''}`}
                            style={mine ? { background: `var(--chat-mine, ${GRADIENT})` } : undefined}
                        >
                            {/* Their thin ring in their profile's colour */}
                            {!mine && <span aria-hidden="true" className="absolute inset-0 rounded-[inherit] pointer-events-none" style={RING_STYLE} />}
                            {message.replyTo && <Quote reply={message.replyTo} mine={mine} />}
                            {message.text}
                        </div>
                    )}
                    {burst && <HeartBurst />}
                </div>
                </div>
                {reactions.length > 0 && (
                    <div className={`-mt-2 ${mine ? 'mr-2' : 'ml-2'} flex gap-1 relative`}>
                        {/* Tapping a reaction I sent takes it back; tapping theirs adds the same one. */}
                        {reactions.map(([value, r]) => (
                            <button
                                key={value}
                                data-reaction={value}
                                aria-label={r.mine ? `Remove reaction ${value}` : `React ${value}`}
                                onClick={(e) => { e.stopPropagation(); onReact(message, value); }}
                                className={`px-1.5 h-[22px] rounded-full backdrop-blur border text-[12px] flex items-center gap-0.5 text-white active:scale-90 transition-transform ${r.mine ? 'bg-blue-500/30 border-blue-400/40' : 'bg-[#111]/90 border-white/15'}`}
                            >
                                {value}{r.count > 1 && <span className="text-[11px] font-semibold">{r.count}</span>}
                            </button>
                        ))}
                    </div>
                )}
                {last && message.sentAtIso && <div className="text-[10.5px] text-white/40 px-1 mt-1">{timeOf(message.sentAtIso)}</div>}
            </div>
        </div>
    );
});

/** The lower glow has no corner to come out of: it fades in from above too. */
const LOW_GLOW_MASK = 'linear-gradient(to bottom, transparent, black 45%)';
/** The glows of a group: the two people who wrote last (the last one in the corner, the other lower and fainter). */
const GroupGlows: React.FC<{ messages: ChatMessage[]; people: User[] }> = ({ messages, people }) => {
    const writers: User[] = [];
    for (let i = messages.length - 1; i >= 0 && writers.length < 2; i--) {
        const { user } = messages[i].sender;
        if (user && !messages[i].isSelf && !writers.some((w) => w.id === user.id)) writers.push(user);
    }
    for (const p of people) if (writers.length < 2 && !writers.some((w) => w.id === p.id)) writers.push(p);
    // Until a new writer's glow is known, the one before stays: the background never blinks.
    const kept = useRef<(Glow | null | undefined)[]>([]);
    const glows = [useGlow(writers[0]), useGlow(writers[1])];
    useEffect(() => { glows.forEach((g, i) => { if (g !== undefined) kept.current[i] = g; }); });
    const [last, before] = glows.map((g, i) => (g === undefined ? kept.current[i] : g));
    return (
        <>
            {writers[0] && <CornerGlow glow={last} corner="top-left" who="peer" />}
            {writers[1] && <div className="absolute inset-x-0 top-[32%] bottom-0 pointer-events-none" style={{ WebkitMaskImage: LOW_GLOW_MASK, maskImage: LOW_GLOW_MASK }}><CornerGlow glow={before} corner="top-left" who="peer-2" opacity={0.4} /></div>}
        </>
    );
};

/** In the place of the text field when nothing can be written. */
const GroupBar: React.FC<{ text: string; children?: React.ReactNode }> = ({ text, children }) => (
    <div data-group-bar className="min-h-[48px] rounded-[24px] bg-white/[0.07] backdrop-blur-2xl border border-white/10 pl-4 pr-1.5 py-1.5 flex items-center gap-2">
        <span className="flex-1 min-w-0 text-[13px] leading-tight text-gray-300">{text}</span>{children}
    </div>
);
const BAR_BUTTON = 'h-9 px-4 rounded-full text-[13px] font-bold shrink-0 active:scale-95 transition-transform';

interface ChatViewProps {
    convo: Conversation;
    messages: ChatMessage[];
    inputText: string;
    onInputChange: (text: string) => void;
    onSend: () => void;
    sending: boolean;
    /** The message being answered, shown over the text field. */
    replyingTo: ChatMessage | null;
    onCancelReply: () => void;
    onBack: () => void;
    /** The name in the header: the person's card, or the group's drawer. */
    onPeerClick: () => void;
    /** Someone in a group. */
    onUserClick: (user: User) => void;
    /** A group I was added to and haven't joined yet. */
    onJoin: () => void;
    onDecline: () => void;
    onOpenEmoji: () => void;
    isEmojiOpen: boolean;
    onReact: (message: ChatMessage, value: string) => void;
    onOpenPost: (post: Post) => void;
    onLongPress: (message: ChatMessage, element: HTMLElement) => void;
    children?: React.ReactNode;
}

const ChatView: React.FC<ChatViewProps> = ({
    convo, messages, inputText, onInputChange, onSend, sending, replyingTo, onCancelReply, onBack, onPeerClick, onUserClick, onJoin, onDecline, onOpenEmoji, isEmojiOpen, onReact, onOpenPost, onLongPress, children,
}) => {
    const { peer, group } = convo;
    // Both profiles' glows and colours (a group's come from its people).
    const peerGlow = useGlow(group ? undefined : peer);
    useGiveStatusLight(peerGlow ? { pictures: peerGlow.pictures.slice(0, 2) } : undefined, 'messages');
    const { data: me } = useProfileQuery(agent.did ?? '');
    const myGlow = useGlow(me);
    const peerHue = useProfileHue(peer);
    const myHue = useProfileHue(me ?? signedInUser());
    const scrollRef = useRef<HTMLDivElement>(null);
    const fieldRef = useRef<HTMLTextAreaElement>(null);
    // "Reply": straight to writing.
    useEffect(() => { if (replyingTo) fieldRef.current?.focus(); }, [replyingTo]);
    const contentRef = useRef<HTMLDivElement>(null);
    // Follow the bottom while the reader is there (also when photos or fonts load late).
    const stickToBottom = useRef(true);
    const [burstId, setBurstId] = useState<string | null>(null);
    const [newCount, setNewCount] = useState(0);
    const seen = useRef<{ convoId: string; lastId: string | null; count: number }>({ convoId: '', lastId: null, count: 0 });
    const items = useMemo(() => layout(messages), [messages]);

    const isNearBottom = () => {
        const el = scrollRef.current;
        return !el || el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
    };
    const scrollToBottom = (smooth: boolean) => {
        const el = scrollRef.current;
        if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    };

    // Stay at the bottom when the chat opens and when I send; while reading
    // further up, new messages from them only raise the "↓ N new" pill
    // (the list is refreshed every few seconds: it must not jump).
    useLayoutEffect(() => {
        const last = messages[messages.length - 1];
        const s = seen.current;
        if (s.convoId !== convo.id) {
            seen.current = { convoId: convo.id, lastId: last?.id ?? null, count: messages.length };
            stickToBottom.current = true;
            setNewCount(0);
            scrollToBottom(false);
            return;
        }
        if (!last || last.id === s.lastId) {
            // Same last message, e.g. older ones arrived: keep the bottom in view.
            s.count = messages.length;
            if (stickToBottom.current) scrollToBottom(false);
            return;
        }
        const lastSeenIndex = s.lastId ? messages.findIndex(m => m.id === s.lastId) : -1;
        const added = lastSeenIndex >= 0 ? messages.slice(lastSeenIndex + 1) : messages;
        seen.current = { convoId: convo.id, lastId: last.id, count: messages.length };
        if (s.count === 0 || last.isSelf || stickToBottom.current) {
            stickToBottom.current = true;
            scrollToBottom(s.count > 0);
            setNewCount(0);
        } else {
            setNewCount(n => n + added.filter(m => !m.isSelf && !m.notice).length);
        }
    }, [messages, convo.id]);

    useEffect(() => {
        const content = contentRef.current;
        if (!content || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(() => { if (stickToBottom.current) scrollToBottom(false); });
        observer.observe(content);
        return () => observer.disconnect();
    }, []);

    const lastScrollTop = useRef(0);
    const handleScroll = () => {
        const el = scrollRef.current;
        if (!el) return;
        // Only the reader scrolling up lets go of the bottom: content growing
        // (photos loading) also leaves it "not at the bottom" for a moment.
        if (el.scrollTop < lastScrollTop.current - 2) stickToBottom.current = isNearBottom();
        else if (isNearBottom()) stickToBottom.current = true;
        lastScrollTop.current = el.scrollTop;
        if (newCount && stickToBottom.current) setNewCount(0);
    };

    const handleDoubleTap = useCallback((message: ChatMessage) => {
        setBurstId(message.id);
        setTimeout(() => setBurstId(id => (id === message.id ? null : id)), 900);
        if (!message.reactions?.some(r => r.mine && r.value === '❤️')) onReact(message, '❤️');
    }, [onReact]);

    const bigScreen = useBigScreen();
    const name = peer.displayName || peer.handle;
    return (
        <div className="w-full h-full text-white flex flex-col relative z-[200] bg-[#050507] column-clear" style={{ '--chat-mine': profileGradient(myHue), '--chat-theirs': profileGradient(peerHue) } as React.CSSProperties}>
            {/* Their glow from the top left, mine from the bottom right (design M3) */}
            {group ? <GroupGlows messages={messages} people={group.people} /> : <CornerGlow glow={peerGlow} corner="top-left" who="peer" />}
            <CornerGlow glow={myGlow} corner="bottom-right" who="me" reach={80} opacity={0.9} />

            {/* Header on the top grid (docs/specs/navigation.md → Top controls layer): the global
                menu (x=12) and bell stay visible over it; back sits next to the menu. */}
            {bigScreen
                ? <div aria-hidden="true" className="absolute top-0 left-0 right-0 h-[64px] z-[201] bg-gradient-to-b from-black/75 to-transparent pointer-events-none" />
                : <div aria-hidden="true" data-bar-glass="chat" data-bar-curve="on" className="absolute top-0 left-0 right-0 h-[52px] z-[201] pointer-events-none" />}
            <div className="absolute top-[7px] left-[60px] right-[60px] desk:left-3 desk:right-[60px] z-[202] flex items-center gap-2">
                <button aria-label="Back" onClick={onBack} className="desk:hidden h-[40px] w-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all duration-300 shadow-2xl shrink-0">
                    <Icons.ChevronLeft size={20} />
                </button>
                <button onClick={onPeerClick} className="h-[40px] flex items-center gap-2 pl-1 pr-3 rounded-full bg-black/40 backdrop-blur-2xl border border-white/10 min-w-0 active:opacity-70 transition-opacity">
                    {group ? <GroupPicture people={group.people} size={32} /> : <img src={peer.avatarUrl} className="w-8 h-8 rounded-full bg-gray-800 object-cover shrink-0" alt="" />}
                    <span className="min-w-0 leading-tight text-left">
                        <span className="block text-[13px] font-bold text-white truncate">{name}</span>
                        <span className="block text-[10px] text-gray-400 truncate">{group ? `${group.memberCount} ${group.memberCount === 1 ? 'person' : 'people'}` : `@${peer.handle}`}</span>
                    </span>
                </button>
            </div>

            {/* An empty chat: the notice in the middle of the screen (owner 2026-12-15). */}
            {messages.length === 0 && (
                <div data-chat-empty className="absolute inset-0 z-[1] flex flex-col items-center justify-center opacity-40 gap-3 pointer-events-none">
                    <Icons.MessageCircle size={36} className="text-gray-500" />
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">No messages yet</p>
                </div>
            )}

            {/* Messages */}
            <div ref={scrollRef} onScroll={handleScroll} className="relative flex-1 overflow-y-auto no-scrollbar px-3 pt-[60px] pb-[76px] [overflow-anchor:none]">
                <div ref={contentRef} className="min-h-full">
                {messages.length === 0 ? null : items.map(item => item.kind === 'day' ? (
                    <div key={item.key} className="flex justify-center pt-3">
                        <span className="px-3 h-[24px] rounded-full bg-white/5 border border-white/10 text-[11px] font-semibold text-gray-400 flex items-center">{item.label}</span>
                    </div>
                ) : item.kind === 'notice' ? <Notice key={item.key} message={item.message} /> : (
                    <Bubble
                        key={item.key}
                        message={item.message}
                        first={item.first}
                        last={item.last}
                        burst={burstId === item.message.id}
                        onDoubleTap={handleDoubleTap}
                        onOpenPost={onOpenPost}
                        onLongPress={onLongPress}
                        onReact={onReact}
                        onPersonClick={group ? onUserClick : undefined}
                    />
                ))}
                </div>
            </div>

            {newCount > 0 && (
                <button
                    onClick={() => { scrollToBottom(true); setNewCount(0); }}
                    className="absolute right-3 bottom-[76px] z-[202] h-[32px] px-3.5 rounded-full bg-[#0a0a0a]/80 backdrop-blur-2xl border border-white/10 text-[12px] font-bold text-white flex items-center gap-1.5 shadow-[0_0_18px_rgba(59,130,246,0.35)]"
                >
                    <Icons.ArrowDown size={14} /> {newCount} new
                </button>
            )}

            {/* Floating glass composer, just above the dock */}
            <div className="absolute left-0 right-0 bottom-0 px-3 pb-2 pt-2 z-[201]">
                {group && convo.status === 'request' ? (
                    <GroupBar text="Join to write in this group">
                        <button onClick={onDecline} className={`${BAR_BUTTON} bg-white/10 text-white`}>Decline</button>
                        <button onClick={onJoin} className={`${BAR_BUTTON} bg-white text-black`}>Join</button>
                    </GroupBar>
                ) : group?.closed ? (
                    <GroupBar text={group.closedByModerators ? 'The moderators closed this group' : group.ended ? 'This group is closed for good' : 'This group is closed: nobody can write'} />
                ) : (
                <div className="rounded-[24px] bg-white/[0.07] backdrop-blur-2xl border border-white/10 focus-within:border-blue-500/40 transition-colors">
                {replyingTo && (
                    <div data-replying-to className="flex items-start gap-2 pl-4 pr-1.5 pt-2.5">
                        <div className="flex-1 min-w-0"><Quote mine={false} reply={{
                            text: replyingTo.text || (replyingTo.post ? 'Shared a post' : 'Message'),
                            name: replyingTo.isSelf ? 'You' : shortName(replyingTo.sender.user ?? peer),
                            user: replyingTo.isSelf ? me ?? undefined : replyingTo.sender.user ?? peer,
                        }} /></div>
                        <button onClick={onCancelReply} aria-label="Cancel reply" className="w-9 h-8 flex items-center justify-center text-gray-400 hover:text-white shrink-0"><Icons.X size={16} /></button>
                    </div>
                )}
                <div className="flex items-end gap-1 min-h-[46px] pl-1.5 pr-1.5 py-1.5">
                    <button onClick={onOpenEmoji} aria-label="Emoji" className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors ${isEmojiOpen ? 'bg-yellow-500/20 text-yellow-300' : 'text-gray-400 hover:text-white'}`}>
                        <Icons.Smile size={19} />
                    </button>
                    <textarea
                        ref={fieldRef}
                        value={inputText}
                        onChange={(e) => onInputChange(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Escape' && replyingTo) { e.stopPropagation(); onCancelReply(); return; }
                            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); onSend(); }
                        }}
                        placeholder={group ? 'Message the group...' : 'Message...'}
                        rows={1}
                        className="flex-1 bg-transparent text-white text-[14px] max-h-32 min-h-[36px] py-2 pl-1 focus:outline-none resize-none placeholder-gray-500 no-scrollbar"
                    />
                    <button
                        onClick={onSend}
                        disabled={sending || !inputText.trim()}
                        aria-label="Send"
                        className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-all active:scale-90 ${inputText.trim() ? 'bg-blue-500 text-white shadow-[0_0_16px_rgba(59,130,246,0.55)]' : 'bg-white/[0.06] text-gray-500'}`}
                    >
                        {sending ? <Icons.Loader2 size={16} className="animate-spin" /> : <Icons.ArrowUp size={18} strokeWidth={3} />}
                    </button>
                </div>
                </div>
                )}
            </div>
            {children}
        </div>
    );
};

export default ChatView;
