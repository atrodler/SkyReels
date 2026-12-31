import { SheetGrip } from '../shared/SheetGrip';
import { useInFront } from '../../hooks/useInFront';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icons, type IconType } from '../../constants';
import { Conversation } from '../../types';
import GroupPicture from './GroupPicture';
import { useBackOverlay } from '../../hooks/useBackState';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';

/*
 * Messages list, design "final" (owner, 2026-12-05; docs/history/design/messages):
 * the Settings glass, an All / Unread / Requests segment, conversations grouped
 * by day in glass cards. Swiping a row left shows (Read) / Profile / Mute / Block / Report / Delete
 * (owner 2026-12-16: profile, block and report added; a group has Read / Group / Mute / Report / Leave, owner 2026-12-27); Block and Delete ask first in a glass sheet.
 */

export type ConversationFilter = 'all' | 'unread' | 'requests';

const ACTION_W = 54;
const ACTION_GAP = 6;
const ACTIONS_PAD = 10;
// The same room on both sides of the buttons; narrower buttons when they wouldn't fit in the row.
const actionWidth = (count: number, rowWidth: number) =>
    rowWidth > 0 ? Math.min(ACTION_W, Math.floor((rowWidth - 2 * ACTIONS_PAD - (count - 1) * ACTION_GAP) / count)) : ACTION_W;
const actionsWidth = (count: number, button: number) => count * button + (count - 1) * ACTION_GAP + 2 * ACTIONS_PAD;

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** "Today", "This week" or "Earlier", from the last message's date. */
const groupOf = (iso?: string): string => {
    if (!iso) return 'Earlier';
    const date = new Date(iso);
    if (isNaN(date.getTime())) return 'Earlier';
    const today = startOfDay(new Date());
    const day = startOfDay(date);
    if (day >= today) return 'Today';
    if (today - day < 7 * 86400000) return 'This week';
    return 'Earlier';
};

/** All / Unread / Requests, the L1 segment used in Settings and the post menu. */
/** Space kept free on each side of the centred pill: menu/bell + New message/search + a gap. */
const PILL_SIDE_ROOM = 106;

/** The number in the white (active) tab. */
const ActiveCount: React.FC<{ n: number }> = ({ n }) => (
    <span aria-hidden="true" className="min-w-[18px] h-[18px] px-1 rounded-full bg-blue-500 text-[10px] font-black text-white flex items-center justify-center">{n}</span>
);

/**
 * The inboxes as the Messages header's pill (design "H4 · A" + counts "B4",
 * owner 2026-12-05; docs/history/design/messages/header-badges.png): roomier than
 * Explore's. An inbox with something new has a blue icon and a glowing blue
 * line under it; its number shows in the white (active) tab, next to the name.
 * Centred on the screen (`[data-pill-area]`) between "New message" and search;
 * when the active name would make it touch them, the active one drops the name.
 */
export const ConversationFilterSegment: React.FC<{
    value: ConversationFilter;
    onChange: (value: ConversationFilter) => void;
    unread: number;
    requests: number;
}> = ({ value, onChange, unread, requests }) => {
    // lineShift: the "new" line sits under the icon's figure, not its box (UserPlus's person
    // is centred at x=9 of 24, the "+" makes the box wider): (9 - 12) / 24 × 18 px.
    const choices: { value: ConversationFilter; label: string; icon: IconType; count: number; lineShift?: number }[] = [
        { value: 'all', label: 'All', icon: Icons.Inbox, count: 0 },
        { value: 'unread', label: 'Unread', icon: Icons.MailOpen, count: unread },
        { value: 'requests', label: 'Requests', icon: Icons.UserPlus, count: requests, lineShift: -2.25 },
    ];
    const pillRef = useRef<HTMLDivElement>(null);
    const measureRef = useRef<HTMLSpanElement>(null);
    const measureIconRef = useRef<HTMLSpanElement>(null);
    const [areaWidth, setAreaWidth] = useState(0);
    const [namedWidth, setNamedWidth] = useState(0);
    const [iconWidth, setIconWidth] = useState(0);
    useEffect(() => {
        const area = pillRef.current?.closest('[data-pill-area]') as HTMLElement | null;
        if (!area) return;
        setAreaWidth(area.clientWidth);
        const observer = new ResizeObserver(() => setAreaWidth(area.clientWidth));
        observer.observe(area);
        return () => observer.disconnect();
    }, []);
    // The active tab with and without its name, measured from hidden copies (the real one
    // animates its width); again whenever they change size (Tailwind CDN styles and fonts arrive late).
    const measure = () => {
        setNamedWidth(measureRef.current?.offsetWidth ?? 0);
        setIconWidth(measureIconRef.current?.offsetWidth ?? 0);
    };
    useLayoutEffect(measure, [value, unread, requests]);
    useEffect(() => {
        const observer = new ResizeObserver(measure);
        for (const el of [measureRef.current, measureIconRef.current]) if (el) observer.observe(el);
        return () => observer.disconnect();
    }, []);
    // Roomy (design B4): px-1.5 + border on each side, 8 px between tabs, 40 px per other tab.
    // If even without the name it would touch the side buttons (narrow phones): 4 px and 34 px.
    const room = areaWidth - 2 * PILL_SIDE_ROOM;
    const others = choices.length - 1;
    const compact = !!areaWidth && 2 * 6 + 2 + others * (8 + 40) + namedWidth > room;
    const tight = compact && 2 * 6 + 2 + others * (8 + 40) + iconWidth > room;
    const active = choices.find(c => c.value === value)!;
    const ActiveIcon = active.icon;

    return (
        <div ref={pillRef} role="radiogroup" aria-label="Show" className={`relative h-[40px] py-1 flex items-center ${tight ? 'px-1 gap-1' : 'px-1.5 gap-2'} bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full shadow-2xl`}>
            {choices.map(choice => {
                const on = choice.value === value;
                const Icon = choice.icon;
                const named = on && !compact;
                return (
                    <button
                        key={choice.value}
                        role="radio"
                        aria-checked={on}
                        aria-label={choice.count ? `${choice.label} (${choice.count})` : choice.label}
                        onClick={() => { if (!on) onChange(choice.value); }}
                        className={`relative h-full rounded-full flex items-center justify-center whitespace-nowrap transition-all duration-300 ${on ? `bg-white text-black shadow-lg ${named ? 'px-4 gap-2' : 'px-3 min-w-[48px] gap-1'}` : `${tight ? 'w-[34px]' : 'w-[40px]'} ${choice.count ? 'text-blue-400' : 'text-white/70 [@media(hover:hover)]:hover:text-white'}`}`}
                    >
                        <Icon size={18} className="flex-shrink-0" />
                        {named && <span aria-hidden="true" className="text-[13px] font-black">{choice.label}</span>}
                        {on && choice.count > 0 && <ActiveCount n={choice.count} />}
                        {!on && choice.count > 0 && (
                            <span data-new aria-hidden="true" style={{ transform: `translateX(calc(-50% + ${choice.lineShift ?? 0}px))` }} className="absolute bottom-[3px] left-1/2 w-[12px] h-[3px] rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.95)]" />
                        )}
                    </button>
                );
            })}
            <span ref={measureRef} aria-hidden="true" className="absolute invisible pointer-events-none px-4 flex items-center gap-2 whitespace-nowrap">
                <ActiveIcon size={18} /><span className="text-[13px] font-black">{active.label}</span>{active.count > 0 && <ActiveCount n={active.count} />}
            </span>
            <span ref={measureIconRef} aria-hidden="true" className="absolute invisible pointer-events-none px-3 min-w-[48px] flex items-center justify-center gap-1 whitespace-nowrap">
                <ActiveIcon size={18} />{active.count > 0 && <ActiveCount n={active.count} />}
            </span>
        </div>
    );
};

interface RowProps {
    isCurrent?: boolean;
    convo: Conversation;
    isLast: boolean;
    isSwipeOpen: boolean;
    onSwipeOpen: (id: string | null) => void;
    onOpen: (convo: Conversation) => void;
    onMarkRead: (convo: Conversation) => void;
    onToggleMute: (convo: Conversation) => void;
    onDelete: (convo: Conversation) => void;
    onOpenProfile: (convo: Conversation) => void;
    onBlock: (convo: Conversation) => void;
    onReport: (convo: Conversation) => void;
}

/** One conversation. Drag it left (finger or mouse) to show its actions. */
const ConversationRow: React.FC<RowProps> = ({ convo, isCurrent, isLast, isSwipeOpen, onSwipeOpen, onOpen, onMarkRead, onToggleMute, onDelete, onOpenProfile, onBlock, onReport }) => {
    const unread = convo.unreadCount > 0;
    const actions = [
        ...(unread ? [{ id: 'read', label: 'Read', icon: Icons.MailOpen, className: 'text-white bg-blue-500/90 shadow-[0_0_14px_rgba(59,130,246,0.6)]', run: () => onMarkRead(convo) }] : []),
        { id: 'profile', label: convo.group ? 'Group' : 'Profile', icon: convo.group ? Icons.Users : Icons.User, className: 'text-white bg-blue-500/85', run: () => onOpenProfile(convo) },
        { id: 'mute', label: convo.muted ? 'Unmute' : 'Mute', icon: convo.muted ? Icons.Bell : Icons.BellOff, className: 'text-black bg-yellow-400/90', run: () => onToggleMute(convo) },
        ...(convo.group ? [] : [{ id: 'block', label: 'Block', icon: Icons.Ban, className: 'text-white bg-red-500/85', run: () => onBlock(convo) }]),
        ...(convo.group?.mine ? [] : [{ id: 'report', label: 'Report', icon: Icons.Flag, className: 'text-white bg-red-500/85', run: () => onReport(convo) }]),
        { id: 'delete', label: convo.group ? 'Leave' : 'Delete', icon: convo.group ? Icons.LogOut : Icons.Trash2, className: 'text-white bg-red-500/85', run: () => onDelete(convo) },
    ];
    // The row's width, so all the buttons fit in it (five or six of them on a narrow phone).
    const rowRef = useRef<HTMLDivElement>(null);
    const [rowWidth, setRowWidth] = useState(0);
    useLayoutEffect(() => {
        const el = rowRef.current;
        if (!el) return;
        setRowWidth(el.clientWidth);
        if (typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => setRowWidth(el.clientWidth));
        ro.observe(el);
        return () => ro.disconnect();
    }, []);
    const button = actionWidth(actions.length, rowWidth);
    const width = actionsWidth(actions.length, button);

    const [dragX, setDragX] = useState<number | null>(null);
    const gesture = useRef<{ id: number; x: number; y: number; t: number; base: number; horizontal: boolean | null } | null>(null);
    const moved = useRef(false);
    const offset = dragX ?? (isSwipeOpen ? -width : 0);

    const onPointerDown = (e: React.PointerEvent) => {
        if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
        gesture.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, base: isSwipeOpen ? -width : 0, horizontal: null };
        moved.current = false;
    };
    const onPointerMove = (e: React.PointerEvent) => {
        const g = gesture.current;
        if (!g || g.id !== e.pointerId) return;
        const dx = e.clientX - g.x;
        const dy = e.clientY - g.y;
        if (g.horizontal === null) {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
            g.horizontal = Math.abs(dx) > Math.abs(dy);
            if (!g.horizontal) { gesture.current = null; return; }
            moved.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        }
        // Past the buttons it resists, like a rubber band.
        let next = g.base + dx;
        if (next > 0) next = next / 4;
        if (next < -width) next = -width - (-width - next) / 4;
        setDragX(next);
    };
    const onPointerEnd = (e: React.PointerEvent) => {
        const g = gesture.current;
        gesture.current = null;
        if (!g || g.id !== e.pointerId || !g.horizontal) { setDragX(null); return; }
        const dx = e.clientX - g.x;
        const speed = dx / Math.max(1, e.timeStamp - g.t); // px per ms
        const position = g.base + dx;
        const open = speed < -0.5 ? true : speed > 0.5 ? false : position < -width / 2;
        setDragX(null);
        onSwipeOpen(open ? convo.id : null);
    };

    const handleClick = () => {
        if (moved.current) { moved.current = false; return; }
        if (isSwipeOpen) { onSwipeOpen(null); return; }
        onOpen(convo);
    };

    const p = convo.peer;
    return (
        <div ref={rowRef} data-convo-row={convo.id} className={`relative overflow-hidden ${isLast ? '' : 'border-b border-white/[0.06]'}`}>
            <div className="absolute inset-y-0 right-0 flex items-center" style={{ gap: ACTION_GAP, width, paddingRight: ACTIONS_PAD, justifyContent: 'flex-end' }} aria-hidden={!isSwipeOpen}>
                {actions.map(action => {
                    const Icon = action.icon;
                    return (
                        <button
                            key={action.id}
                            data-convo-action={action.id}
                            tabIndex={isSwipeOpen ? 0 : -1}
                            onClick={() => { onSwipeOpen(null); action.run(); }}
                            className={`h-[54px] rounded-[14px] flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-bold active:scale-95 transition-transform ${action.className}`}
                            style={{ width: button }}
                        >
                            <Icon size={17} />
                            {action.label}
                        </button>
                    );
                })}
            </div>
            <div
                role="button"
                tabIndex={0}
                data-no-tab-swipe
                aria-label={`${p.displayName || p.handle}${convo.group ? `, group of ${convo.group.memberCount}` : ''}${unread ? `, ${convo.unreadCount} unread` : ''}${convo.muted ? ', muted' : ''}`}
                onClick={handleClick}
                onKeyDown={(e) => { if (e.key === 'Enter') onOpen(convo); }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerEnd}
                onPointerCancel={onPointerEnd}
                // A mouse has no swipe: the right button shows the row's buttons.
                onContextMenu={(e) => { e.preventDefault(); if (gesture.current === null) onSwipeOpen(isSwipeOpen ? null : convo.id); }}
                aria-current={isCurrent || undefined}
                data-moved={offset !== 0 ? '' : undefined}
                className={`relative flex items-center gap-3 px-3.5 py-3 cursor-pointer select-none ${isCurrent ? 'bg-[#232325]' : 'bg-[#0f0f10] [@media(hover:hover)]:hover:bg-[#151516]'}`}
                style={{
                    touchAction: 'pan-y',
                    transform: `translateX(${offset}px)`,
                    // Slid aside, the row keeps rounded corners (owner 2026-12-07).
                    borderRadius: offset !== 0 ? 18 : 0,
                    transition: dragX === null ? 'transform 350ms cubic-bezier(0.32, 0.72, 0, 1), border-radius 200ms' : 'border-radius 200ms',
                }}
            >
                <div className="relative flex-shrink-0">
                    {convo.group ? <span className="block h-12"><GroupPicture people={convo.group.people} size={48} count={convo.group.memberCount} /></span>
                        : <img src={p.avatarUrl} alt="" draggable={false} className="w-12 h-12 rounded-full object-cover bg-gray-800 border border-white/10" />}
                    {unread && !convo.group && <span className="absolute -right-0.5 -bottom-0.5 w-[14px] h-[14px] rounded-full bg-blue-500 border-[2.5px] border-[#0f0f10] shadow-[0_0_10px_rgba(59,130,246,0.9)]" />}
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                        <span className={`text-[13.5px] font-bold truncate flex items-center gap-1.5 ${unread ? 'text-white' : 'text-gray-200'}`}>
                            <span className="truncate">{p.displayName || p.handle}</span>
                            {convo.muted && <Icons.BellOff size={13} className="text-gray-500 flex-shrink-0" aria-hidden="true" />}
                        </span>
                        <span className={`text-[10.5px] flex-shrink-0 ${unread ? 'text-blue-400 font-bold' : 'text-gray-500'}`}>{convo.lastMessageAt}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                        <span className={`text-[12px] truncate ${unread ? 'text-white font-medium' : 'text-gray-500'}`}>
                            {convo.lastMessageMine && <span className="text-gray-500 font-normal">You: </span>}
                            {convo.lastMessageBy && <span className="font-semibold">{convo.lastMessageBy}: </span>}
                            {convo.lastMessageIsPost && <Icons.Clapperboard size={12} className="inline align-[-2px] mr-1 text-gray-400" aria-hidden="true" />}
                            {convo.lastMessage || 'No messages yet'}
                        </span>
                        {unread && (
                            <span className="flex-shrink-0 min-w-[20px] h-[20px] px-1.5 rounded-full bg-blue-500 text-[11px] font-black text-white flex items-center justify-center shadow-[0_0_12px_rgba(59,130,246,0.6)]">{convo.unreadCount}</span>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

interface ListProps {
    conversations: Conversation[];
    /** The conversation open beside the list (big screens). */
    activeId?: string;
    onOpen: (convo: Conversation) => void;
    onMarkRead: (convo: Conversation) => void;
    onToggleMute: (convo: Conversation) => void;
    onDelete: (convo: Conversation) => void;
    onOpenProfile: (convo: Conversation) => void;
    onBlock: (convo: Conversation) => void;
    onReport: (convo: Conversation) => void;
}

/** Conversations grouped by day ("Today", "This week", "Earlier") in glass cards. */
export const ConversationGroups: React.FC<ListProps> = ({ conversations, activeId, onOpen, onMarkRead, onToggleMute, onDelete, onOpenProfile, onBlock, onReport }) => {
    const [swipeOpenId, setSwipeOpenId] = useState<string | null>(null);
    const groups = useMemo(() => {
        const out: { title: string; items: Conversation[] }[] = [];
        for (const convo of conversations) {
            const last = out[out.length - 1];
            // Nothing written yet, so no date: with the ones around it (a second "Earlier" at the top left its row drawn for good).
            const title = convo.lastMessageDate ? groupOf(convo.lastMessageDate) : last?.title ?? 'Today';
            if (last && last.title === title) last.items.push(convo);
            else out.push({ title, items: [convo] });
        }
        return out;
    }, [conversations]);

    return (
        <>
            {groups.map(group => (
                <section key={group.title} aria-label={group.title}>
                    <h2 className="px-1 pt-4 pb-2 text-[11px] font-black uppercase tracking-[0.14em] text-gray-500">{group.title}</h2>
                    <div className="rounded-[20px] bg-white/5 border border-white/10 overflow-hidden">
                        {group.items.map((convo, i) => (
                            <ConversationRow
                                key={convo.id}
                                convo={convo}
                                isCurrent={convo.id === activeId}
                                isLast={i === group.items.length - 1}
                                isSwipeOpen={swipeOpenId === convo.id}
                                onSwipeOpen={setSwipeOpenId}
                                onOpen={onOpen}
                                onMarkRead={onMarkRead}
                                onToggleMute={onToggleMute}
                                onDelete={onDelete}
                                onOpenProfile={onOpenProfile}
                                onBlock={onBlock}
                                onReport={onReport}
                            />
                        ))}
                    </div>
                </section>
            ))}
        </>
    );
};

/** "Delete the conversation with X?" (or "Block X?") — a glass bottom sheet over everything. */
export const DeleteConversationSheet: React.FC<{
    convo: Conversation | null;
    onCancel: () => void;
    onConfirm: (convo: Conversation) => void;
    block?: boolean;
}> = ({ convo, onCancel, onConfirm, block = false }) => {
    const isOpen = !!convo;
    useInFront(isOpen);
    const [shown, setShown] = useState<Conversation | null>(convo);
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setShown(convo);
            setIsRendered(true);
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen, convo]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, onCancel);
    useBackOverlay(block ? 'blockConversation' : 'deleteConversation', isOpen, (open) => { if (!open) onCancel(); }, { tab: 2 });

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            onCancel();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, [isOpen, onCancel]);

    if (!isRendered || !shown) return null;
    const name = shown.peer.displayName || shown.peer.handle;
    const { group } = shown;
    const invited = !!group && shown.status === 'request';
    return createPortal(
        <div className="sheet-place fixed inset-0 z-[180] flex items-end justify-center pointer-events-none">
            <div
                className={`absolute inset-0 bg-black/55 backdrop-blur-[6px] pointer-events-auto transition-opacity duration-[400ms] ease-out ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onCancel}
            />
            <div
                ref={sheetRef}
                role="dialog"
                aria-modal="true"
                aria-label={block ? 'Block' : invited ? 'Decline the invitation' : group ? 'Leave the group' : 'Delete conversation'}
                className={`sheet relative w-full md:max-w-md rounded-t-[28px] bg-[#0a0a0a]/80 backdrop-blur-3xl border-t border-white/10 px-4 pt-2 pb-[calc(20px+env(safe-area-inset-bottom))] pointer-events-auto transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <SheetGrip from={8} space={26} />
                <div className="flex flex-col items-center text-center">
                    <div className="relative">
                        {group ? <GroupPicture people={group.people} size={64} /> : <img src={shown.peer.avatarUrl} alt="" className="w-16 h-16 rounded-full object-cover bg-gray-800 border border-white/10" />}
                        <span className="absolute -right-1 -bottom-1 w-[28px] h-[28px] rounded-full bg-red-500 border-[3px] border-[#0a0a0a] text-white flex items-center justify-center">{block ? <Icons.Ban size={13} /> : group ? <Icons.LogOut size={13} /> : <Icons.Trash2 size={13} />}</span>
                    </div>
                    {block ? (
                        <>
                            <h2 className="mt-3 text-[18px] font-black text-white">Block {name}?</h2>
                            <p className="mt-1.5 text-[13px] text-gray-400 leading-snug max-w-[300px]">They can't message you or see your posts, and their request is removed. You can unblock them in Settings.</p>
                        </>
                    ) : group ? (
                        <>
                            <h2 className="mt-3 text-[18px] font-black text-white">{invited ? `Decline ${name}?` : `Leave ${name}?`}</h2>
                            <p className="mt-1.5 text-[13px] text-gray-400 leading-snug max-w-[300px]">{group.mine
                                ? "It's your group: leaving closes it for good. Nobody can write in it again and you can't come back."
                                : invited ? 'The invitation is removed. To join later, someone has to add you again.' : "You stop getting its messages. To come back, someone has to add you again."}</p>
                        </>
                    ) : (
                        <>
                            <h2 className="mt-3 text-[18px] font-black text-white">Delete the conversation with {name}?</h2>
                            <p className="mt-1.5 text-[13px] text-gray-400 leading-snug max-w-[300px]">It's removed from your list. {name} keeps it and, if they write again, it appears again.</p>
                        </>
                    )}
                </div>
                <div className="mt-5 flex flex-col gap-2">
                    <button onClick={() => onConfirm(shown)} className="h-[48px] rounded-[14px] bg-red-500 text-white text-[15px] font-bold flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(239,68,68,0.35)] active:scale-[0.98] transition-transform">
                        {block ? <><Icons.Ban size={17} /> Block</> : group ? <><Icons.LogOut size={17} /> {invited ? 'Decline' : group.mine ? 'Close and leave' : 'Leave'}</> : <><Icons.Trash2 size={17} /> Delete</>}
                    </button>
                    <button onClick={onCancel} className="h-[48px] rounded-[14px] bg-white/[0.08] border border-white/10 text-white text-[15px] font-bold flex items-center justify-center active:scale-[0.98] transition-transform">
                        Cancel
                    </button>
                </div>
            </div>
        </div>,
        document.body
    );
};

/**
 * Message requests as cards (design "final" → C3): who wrote, their message,
 * and Accept / Delete / Block. Tapping the card opens the chat to read it all. A group someone
 * added me to waits here too: Join / Decline / Report.
 */
export const RequestCards: React.FC<{
    requests: Conversation[];
    onOpen: (convo: Conversation) => void;
    onAccept: (convo: Conversation) => void;
    onDelete: (convo: Conversation) => void;
    onBlock: (convo: Conversation) => void;
    onReport: (convo: Conversation) => void;
}> = ({ requests, onOpen, onAccept, onDelete, onBlock, onReport }) => (
    <div className="pt-3">
        <p className="px-1 pb-3 text-[12px] text-gray-500 leading-snug">People you don't follow and groups you were added to. They don't know if you read a message until you accept it.</p>
        <div className="flex flex-col gap-3">
            {requests.map(convo => {
                const p = convo.peer;
                const name = p.displayName || p.handle;
                const { group } = convo;
                return (
                    <section key={convo.id} data-request={convo.id} aria-label={`Request from ${name}`} className="rounded-[20px] bg-white/5 border border-white/10 p-3.5">
                        <button onClick={() => onOpen(convo)} className="w-full text-left" aria-label={`Open the message from ${name}`}>
                            <span className="flex items-center gap-3">
                                {group ? <GroupPicture people={group.people} size={44} /> : <img src={p.avatarUrl} alt="" draggable={false} className="w-11 h-11 rounded-full object-cover bg-gray-800 border border-white/10 shrink-0" />}
                                <span className="flex-1 min-w-0 leading-tight">
                                    <span className="block text-[15px] font-bold text-white truncate">{name}</span>
                                    <span className="block text-[12px] text-gray-500 truncate">{group ? `Group · ${group.memberCount} ${group.memberCount === 1 ? 'person' : 'people'}` : `@${p.handle}${p.viewer?.followedBy ? ' · follows you' : ''}`}</span>
                                </span>
                                <span className="text-[11px] text-gray-500 shrink-0 self-start">{convo.lastMessageAt}</span>
                            </span>
                            {group?.addedBy && (
                                <span data-added-by className="mt-3 flex items-center gap-2 text-[12.5px] text-gray-300">
                                    <img src={group.addedBy.avatarUrl} alt="" className="w-[22px] h-[22px] rounded-full object-cover bg-gray-800 shrink-0" />
                                    <span className="min-w-0 truncate"><b className="text-white">{group.addedBy.displayName || group.addedBy.handle}</b> added you to this group</span>
                                </span>
                            )}
                            <span className="mt-3 block px-3.5 py-2.5 rounded-[14px] bg-white/[0.06] border border-white/[0.06] text-[14px] text-gray-100 leading-snug line-clamp-3">
                                {convo.lastMessageIsPost && <Icons.Clapperboard size={12} className="inline align-[-2px] mr-1 text-gray-400" aria-hidden="true" />}
                                {convo.lastMessageBy && <b className="font-semibold">{convo.lastMessageBy}: </b>}
                                {convo.lastMessage || 'No messages yet'}
                            </span>
                        </button>
                        <div className="mt-3 flex gap-2">
                            <button onClick={() => onAccept(convo)} className="flex-1 h-[40px] rounded-[12px] bg-white text-black text-[14px] font-bold active:scale-[0.98] transition-transform">{group ? 'Join' : 'Accept'}</button>
                            <button onClick={() => onDelete(convo)} className="flex-1 h-[40px] rounded-[12px] bg-white/[0.08] border border-white/10 text-white text-[14px] font-bold active:scale-[0.98] transition-transform">{group ? 'Decline' : 'Delete'}</button>
                            <button onClick={() => (group ? onReport(convo) : onBlock(convo))} aria-label={`${group ? 'Report' : 'Block'} ${name}`} className="w-[48px] h-[40px] rounded-[12px] bg-red-500/10 border border-red-500/25 text-red-400 flex items-center justify-center active:scale-95 transition-transform">
                                {group ? <Icons.Flag size={17} /> : <Icons.Ban size={18} />}
                            </button>
                        </div>
                    </section>
                );
            })}
        </div>
    </div>
);
