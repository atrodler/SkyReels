import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icons } from '../../constants';
import { EXPLORE_TOPICS, MIX_ID, byOrder, pinLimit, type TopicChoices } from '../../services/exploreTopics';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';

/*
 * Explore's topics (owner 2026-12-07, design "V3", docs/history/design/explore/options-3.png):
 * a glass bar floating over the content right above the dock (the dock itself is
 * untouched), shaped like the tabs pill at the top: the chosen topic with its name,
 * the others only an icon, then a button to choose topics. It holds Mix and the pinned
 * topics (design "K4"); when the chosen topic's name doesn't fit, it shows only its icon.
 */

/** The screen's width, kept up to date (how many topics fit pinned). */
const useScreenWidth = () => {
    const [width, setWidth] = useState(() => window.innerWidth);
    useEffect(() => {
        const onResize = () => setWidth(window.innerWidth);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    return width;
};

const MIX = { id: MIX_ID, label: 'Mix', icon: 'Shuffle' };

export const ExploreTopicBar: React.FC<{
    topic: string;
    pinned: string[];
    order: string[];
    onChoose: (id: string) => void;
    onEdit: () => void;
    hidden?: boolean;
}> = ({ topic, pinned, order, onChoose, onEdit, hidden }) => {
    const topics = [MIX, ...byOrder(pinned, order).map(id => EXPLORE_TOPICS.find(t => t.id === id)!)];
    const width = useScreenWidth();
    const barRef = useRef<HTMLDivElement>(null);
    const [compact, setCompact] = useState(false);
    // Start with the name; drop it if the bar would have to scroll.
    useLayoutEffect(() => { setCompact(false); }, [topic, pinned, width]);
    // Measured only when what it shows changes: measuring makes the browser place the whole page at once.
    const shown = topics.map(t => t.id).join();
    useLayoutEffect(() => {
        const bar = barRef.current;
        if (!compact && bar && bar.scrollWidth > bar.clientWidth + 1) setCompact(true);
    }, [compact, topic, shown, width]);
    return (
        <div
            data-explore-topics
            data-no-tab-swipe
            className={`absolute left-0 right-0 bottom-3 z-30 flex justify-center px-3 pointer-events-none transition-[opacity,transform] duration-300 ${hidden ? 'opacity-0 translate-y-4' : 'opacity-100 translate-y-0'}`}
        >
            <div ref={barRef} role="tablist" aria-label="Explore topics" className={`max-w-full h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center gap-0 px-1 overflow-x-auto no-scrollbar shadow-[0_8px_30px_rgba(0,0,0,0.45)] ${hidden ? '' : 'pointer-events-auto'}`}>
                {topics.map(t => {
                    const Icon = Icons[t.icon] ?? Icons.Hash;
                    const on = t.id === topic;
                    const named = on && !compact;
                    return (
                        <button
                            key={t.id}
                            type="button"
                            role="tab"
                            aria-selected={on}
                            aria-label={t.label}
                            onClick={() => onChoose(t.id)}
                            className={`h-[32px] shrink-0 rounded-full flex items-center justify-center gap-1.5 text-[12px] font-bold transition-colors duration-200 active:scale-95 ${named ? 'px-3 bg-white text-black' : on ? 'w-[34px] bg-white text-black' : 'w-[34px] text-gray-300'}`}
                        >
                            <Icon size={named ? 13 : 15} strokeWidth={2.25} />{named && t.label}
                        </button>
                    );
                })}
                <span className="w-px h-5 bg-white/15 mx-0.5 shrink-0" />
                <button type="button" onClick={onEdit} aria-label="Choose topics" className="w-[34px] h-[32px] shrink-0 flex items-center justify-center text-gray-300 active:scale-95">
                    <Icons.SlidersHorizontal size={15} strokeWidth={2.25} />
                </button>
            </div>
        </div>
    );
};

const ROW = 46;
/** The drag handle's room: 20 px, 4 px closer to the icon than the row's other gaps. */
const HANDLE = 'w-5 -mr-1 shrink-0';

/**
 * Topics (design "K4", owner 2026-12-07, docs/history/design/explore/options-5.png): a list where
 * the pin puts a topic in the bar (as many as fit, `pinLimit`) and the switch puts it
 * in Mix (at least one stays). Pinned topics come first; both groups follow the list's
 * order (alphabetical until changed), which the handle on the left of every row changes
 * by dragging — always there, no edit mode (owner). Topics whose feeds are mostly text say so.
 */
export const ExploreTopicsSheet: React.FC<{
    isOpen: boolean;
    choices: TopicChoices;
    onChange: (choices: TopicChoices) => void;
    onClose: () => void;
}> = ({ isOpen, choices, onChange, onClose }) => {
    const [isRendered, setIsRendered] = useState(isOpen);
    const [isAnimating, setIsAnimating] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);
    const limit = pinLimit(useScreenWidth());
    // The row being dragged: its group, where it started and how far the finger moved.
    const [drag, setDrag] = useState<{ id: string; group: string[]; from: number; startY: number; dy: number } | null>(null);

    useEffect(() => {
        if (isOpen) { setIsRendered(true); return; }
        setIsAnimating(false);
        const timer = setTimeout(() => setIsRendered(false), 400);
        return () => clearTimeout(timer);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, onClose);
    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    if (!isRendered) return null;
    const { pinned, mix, order } = choices;
    const pinnedRows = byOrder(pinned, order);
    const otherRows = order.filter(id => !pinned.includes(id));
    const isFull = pinned.length >= limit;
    const togglePin = (id: string) => {
        if (pinned.includes(id)) onChange({ ...choices, pinned: pinned.filter(x => x !== id) });
        else if (!isFull) onChange({ ...choices, pinned: [...pinned, id] });
    };
    const toggleMix = (id: string) => {
        const next = mix.includes(id) ? mix.filter(x => x !== id) : [...mix, id];
        if (next.length) onChange({ ...choices, mix: next }); // at least one topic stays in Mix
    };

    // Only pinned topics move, among themselves.
    const target = drag ? Math.max(0, Math.min(drag.group.length - 1, drag.from + Math.round(drag.dy / ROW))) : 0;
    const startDrag = (e: React.PointerEvent, id: string) => {
        const group = pinnedRows;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        setDrag({ id, group, from: group.indexOf(id), startY: e.clientY, dy: 0 });
    };
    const moveDrag = (e: React.PointerEvent) => {
        if (!drag) return;
        const min = -drag.from * ROW, max = (drag.group.length - 1 - drag.from) * ROW;
        setDrag({ ...drag, dy: Math.max(min, Math.min(max, e.clientY - drag.startY)) });
    };
    const endDrag = () => {
        if (!drag) return;
        if (target !== drag.from) {
            const group = drag.group.filter(id => id !== drag.id);
            group.splice(target, 0, drag.id);
            // The group's new sequence fills the places it had in the order (the other group keeps its own).
            const next = [...order];
            let k = 0;
            next.forEach((id, i) => { if (drag.group.includes(id)) next[i] = group[k++]; });
            onChange({ ...choices, order: next });
        }
        setDrag(null);
    };
    const shift = (id: string) => {
        if (!drag || !drag.group.includes(id)) return 0;
        if (id === drag.id) return drag.dy;
        const i = drag.group.indexOf(id);
        if (drag.from < i && i <= target) return -ROW;
        if (target <= i && i < drag.from) return ROW;
        return 0;
    };

    const row = (id: string) => {
        const t = EXPLORE_TOPICS.find(x => x.id === id)!;
        const Icon = Icons[t.icon] ?? Icons.Hash;
        const isPinned = pinned.includes(t.id);
        const inMix = mix.includes(t.id);
        const canPin = isPinned || !isFull;
        const dragging = drag?.id === t.id;
        return (
            <div
                key={t.id}
                data-topic={t.id}
                className={`relative h-[46px] flex items-center gap-2.5 px-1 border-b border-white/5 last:border-b-0 ${dragging ? 'z-10 bg-[#1c1c1e] rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.6)]' : ''}`}
                style={{ transform: `translateY(${shift(t.id)}px)`, transition: dragging || !drag ? 'none' : 'transform 200ms cubic-bezier(0.32, 0.72, 0, 1)' }}
            >
                {/* Only pinned topics are reordered (owner); the others keep the same room so icons and names line up. */}
                {isPinned ? (
                    <button
                        type="button"
                        aria-label={`Move ${t.label}`}
                        data-no-sheet-drag
                        onPointerDown={(e) => startDrag(e, t.id)}
                        onPointerMove={moveDrag}
                        onPointerUp={endDrag}
                        onPointerCancel={endDrag}
                        className={`${HANDLE} h-[40px] flex items-center justify-center text-gray-500 cursor-grab active:cursor-grabbing`}
                        style={{ touchAction: 'none' }}
                    >
                        <Icons.GripVertical size={16} />
                    </button>
                ) : <span className={HANDLE} />}
                <span className={`w-[28px] h-[28px] rounded-lg flex items-center justify-center shrink-0 ${inMix || isPinned ? 'bg-white/10 text-white' : 'bg-white/[0.04] text-gray-500'}`}><Icon size={15} /></span>
                <span className="flex-1 min-w-0 flex items-center gap-1.5">
                    <span className={`text-[12.5px] font-bold truncate ${inMix || isPinned ? 'text-white' : 'text-gray-400'}`}>{t.label}</span>
                    {t.fewMedia && <span className="shrink-0 px-1.5 h-[16px] rounded bg-white/[0.07] text-[9px] font-bold text-gray-400 flex items-center gap-1"><Icons.ImageOff size={9} />few photos</span>}
                </span>
                <button
                    type="button"
                    aria-label={`Pin ${t.label} to the bar`}
                    aria-pressed={isPinned}
                    disabled={!canPin}
                    onClick={() => togglePin(t.id)}
                    className={`w-[52px] h-[40px] flex items-center justify-center shrink-0 active:scale-90 transition-transform ${isPinned ? 'text-amber-300' : canPin ? 'text-gray-500' : 'text-gray-700'}`}
                >
                    <Icons.Pin size={15} strokeWidth={isPinned ? 2.5 : 2} fill={isPinned ? 'currentColor' : 'none'} />
                </button>
                <button
                    type="button"
                    role="switch"
                    aria-label={`${t.label} in Mix`}
                    aria-checked={inMix}
                    onClick={() => toggleMix(t.id)}
                    className="w-[48px] h-[40px] flex items-center justify-center shrink-0"
                >
                    <span className={`relative w-[34px] h-[20px] rounded-full transition-colors ${inMix ? 'bg-blue-500' : 'bg-white/15'}`}>
                        <span className={`absolute top-[2px] w-[16px] h-[16px] rounded-full bg-white transition-[left] duration-200 ${inMix ? 'left-[16px]' : 'left-[2px]'}`} />
                    </span>
                </button>
            </div>
        );
    };

    return (
        <div className="sheet-place fixed inset-0 z-[300] flex flex-col justify-end" role="dialog" aria-label="Explore topics">
            <div className={`absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300 ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
            <div
                ref={sheetRef}
                className={`sheet relative w-full md:max-w-md mx-auto max-h-[85%] flex flex-col bg-[#0a0a0a]/75 backdrop-blur-3xl saturate-150 rounded-t-[35px] border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] px-3 pb-[calc(16px+env(safe-area-inset-bottom))] transform transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="sheet-grip w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-3 shrink-0" />
                {/* Column titles centred over their buttons: same widths as a row (+ the list's 1 px border). */}
                <div className="flex items-center gap-2.5 px-[5px] mb-1 shrink-0 text-[9.5px] font-bold uppercase tracking-wider text-gray-500">
                    <span className={HANDLE} />
                    <span className="flex-1">Topic</span>
                    <span data-pin-count className="w-[52px] shrink-0 text-center whitespace-nowrap">Bar {pinned.length}/{limit}</span>
                    <span className="w-[48px] shrink-0 text-center">Mix</span>
                </div>
                {/* Two cards (owner 2026-12-07): the pinned topics, then the rest, a little apart. */}
                {/* Rounded itself: when scrolled, the cut edges at the top and bottom stay rounded (owner 2026-12-07). */}
                <div data-topics-list className="min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-2 rounded-xl">
                    {pinnedRows.length > 0 && <div data-topics-pinned className="shrink-0 rounded-xl bg-white/5 border border-white/5">{pinnedRows.map(row)}</div>}
                    {otherRows.length > 0 && <div data-topics-others className="shrink-0 rounded-xl bg-white/5 border border-white/5">{otherRows.map(row)}</div>}
                </div>
            </div>
        </div>
    );
};

export const ALL_FEEDS_ID = 'all';
const ALL_FEEDS = { id: ALL_FEEDS_ID, label: 'All', icon: 'Sparkles' };
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
/** How far up (px) the finger must drag the island to open it, or down to close the grid. */
const ISLAND_DRAG_PX = 24;

/**
 * Feeds tab's topics (design "D3 · Island", owner 2026-12-07, docs/history/design/feeds/options-3.png):
 * a small glass capsule above the dock with the chosen topic only (owner 2026-12-08: no
 * feed count, no arrow, no shadow under it). It is not a drawer: the menu and bell stay sharp.
 * Tapping it or dragging it up slides it down behind the dock and slides up a grid of
 * every topic from behind the dock, like a drawer (owner 2026-12-07); choosing one,
 * tapping outside, dragging the grid down, Escape or back slides it away the same way.
 */
export const FeedsTopicIsland: React.FC<{
    topic: string;
    isOpen: boolean;
    onOpen: () => void;
    onClose: () => void;
    onChoose: (id: string) => void;
}> = ({ topic, isOpen, onOpen, onClose, onChoose }) => {
    const topics = [ALL_FEEDS, ...EXPLORE_TOPICS];
    const current = topics.find(t => t.id === topic) ?? ALL_FEEDS;
    const CurrentIcon = Icons[current.icon] ?? Icons.Hash;
    const dragY = useRef<number | null>(null);
    const backdropY = useRef<number | null>(null);
    const gridRef = useRef<HTMLDivElement>(null);
    // Dragging the grid down follows the finger and closes it, like every drawer. Its open / closed
    // place is a class, never an inline style: useSheetDrag clears the inline transform after a drag
    // and when the grid closes, which left it on screen, closed, with taps going to the page under
    // it (owner 2026-12-18).
    useSheetDrag(gridRef, isOpen, onClose);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        // Any touch or click outside the grid closes it at once (owner 2026-12-18): a tap
        // anywhere (the header too, not only the dimmed page) or a swipe down from anywhere.
        // The dimmed page closes on its own (below), so the lifted finger's click can't land
        // on a feed under it.
        const onDown = (e: PointerEvent) => {
            const target = e.target as Element;
            if (gridRef.current?.contains(target) || target.closest?.('[data-feeds-topics-backdrop]')) return;
            onClose();
        };
        window.addEventListener('keydown', onKey);
        window.addEventListener('pointerdown', onDown, true);
        return () => {
            window.removeEventListener('keydown', onKey);
            window.removeEventListener('pointerdown', onDown, true);
        };
    }, [isOpen, onClose]);

    // Dragging the island up opens the grid.
    const dragUp = {
        onPointerDown: (e: React.PointerEvent) => { dragY.current = e.clientY; },
        onPointerMove: (e: React.PointerEvent) => {
            if (dragY.current === null) return;
            if (dragY.current - e.clientY > ISLAND_DRAG_PX) { dragY.current = null; onOpen(); }
        },
        onPointerUp: () => { dragY.current = null; },
        onPointerCancel: () => { dragY.current = null; },
    };

    // The page ends at the dock's top edge and clips (overflow-hidden), so the island
    // and the grid slide down behind the dock and come back up from behind it.
    return (
        <div data-feeds-topics data-no-tab-swipe className="absolute inset-0 z-30 pointer-events-none overflow-hidden">
            <div
                data-feeds-topics-backdrop
                onClick={onClose}
                onPointerDown={(e) => { backdropY.current = e.clientY; }}
                onPointerMove={(e) => {
                    if (backdropY.current !== null && e.clientY - backdropY.current > ISLAND_DRAG_PX) { backdropY.current = null; onClose(); }
                }}
                onPointerUp={() => { backdropY.current = null; }}
                onPointerCancel={() => { backdropY.current = null; }}
                style={{ touchAction: 'none' }}
                className={`absolute inset-0 bg-black/30 backdrop-blur-[2px] transition-opacity duration-[400ms] ${isOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0'}`}
            />
            <div className="absolute left-0 right-0 bottom-3 flex justify-center">
                <button
                    type="button"
                    aria-label={`Topic: ${current.label}. Choose a topic`}
                    aria-expanded={isOpen}
                    data-feeds-island
                    onClick={onOpen}
                    {...dragUp}
                    // Down first when opening; back up a moment after the grid when closing.
                    // Inline transforms: Tailwind's CDN writes a class's CSS only after it first appears,
                    // which made the hidden grid start open and slide down when the page opened.
                    style={{ touchAction: 'none', transform: isOpen ? 'translateY(calc(100% + 16px))' : 'translateY(0)', transition: `transform 400ms ${EASE} ${isOpen ? '0ms' : '180ms'}` }}
                    className={`h-[40px] pl-[7px] pr-3 rounded-full bg-black/50 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.45)] flex items-center gap-2 text-[12.5px] font-bold text-white ${isOpen ? '' : 'pointer-events-auto'}`}
                >
                    <span className="w-[26px] h-[26px] rounded-full bg-white text-black flex items-center justify-center"><CurrentIcon size={13} strokeWidth={2.25} /></span>
                    {current.label}
                </button>
            </div>
            <div
                ref={gridRef}
                role="dialog"
                aria-label="Feed topics"
                aria-hidden={!isOpen}
                className={`absolute left-3 right-3 bottom-3 mx-auto max-w-[456px] rounded-[28px] bg-black/60 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.45)] p-3 transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform ${isOpen ? 'pointer-events-auto translate-y-0' : 'translate-y-[calc(100%+16px)]'}`}
            >
                <div className="desk:hidden col:hidden w-9 h-1 rounded-full bg-white/20 mx-auto mb-3" />
                <div className="grid grid-cols-4 gap-2">
                    {topics.map(t => {
                        const Icon = Icons[t.icon] ?? Icons.Hash;
                        const on = t.id === current.id;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                aria-pressed={on}
                                tabIndex={isOpen ? 0 : -1}
                                data-feeds-topic={t.id}
                                onClick={() => onChoose(t.id)}
                                className={`h-[60px] rounded-2xl flex flex-col items-center justify-center gap-1 px-1 active:scale-95 transition-colors ${on ? 'bg-white text-black' : 'bg-white/5 text-gray-200'}`}
                            >
                                <Icon size={18} strokeWidth={2} />
                                <span className="text-[10px] font-bold max-w-full truncate">{t.label}</span>
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};
