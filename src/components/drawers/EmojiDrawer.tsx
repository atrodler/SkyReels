import { SheetGrip } from '../shared/SheetGrip';
import { useInFront } from '../../hooks/useInFront';
import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback, useRef } from 'react';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useOnWindow } from '../shared/onWindow';
import { Icons } from '../../constants';
import { accountLocal } from '../../utils/accountStorage';
import { EMOJI_CATEGORIES, EMOJI_TAGS, e } from './emojiData';
import { EMOJI_FONT, emojisNear, pictureStyle, prepareEmojis, useEmojiPictures } from './emojiPictures';
import { isDesktop } from '../../utils/desktop';

// This file comes a moment after the app has started (lazyOnOpen): on big screens the pictures too.
if (isDesktop()) setTimeout(() => { void prepareEmojis(); }, 3000);

interface EmojiDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    onSelectEmoji: (emoji: string) => void;
}

/** The fixed row of categories under the search: one icon per category. */
const CATEGORY_ICONS: Record<string, string> = {
    'Recent': 'Clock', 'Smileys & Emotion': 'Smile', 'People & Body': 'Hand', 'Animals & Nature': 'PawPrint',
    'Food & Drink': 'Apple', 'Travel & Places': 'Plane', 'Activities': 'Volleyball', 'Objects': 'Lightbulb',
    'Symbols': 'Heart', 'Flags': 'Flag',
};
const RECENT_KEY = 'skyreels_recent_emojis';
const RECENT_MAX = 18;
const readRecent = (): string[] => {
    try { const v = JSON.parse(accountLocal.getItem(RECENT_KEY) || '[]'); return Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, RECENT_MAX) : []; } catch { return []; }
};
const rememberEmoji = (char: string) => {
    const next = [char, ...readRecent().filter((c) => c !== char)].slice(0, RECENT_MAX);
    try { accountLocal.setItem(RECENT_KEY, JSON.stringify(next)); } catch { /* private mode */ }
    return next;
};
const nameOf = (char: string) => {
    for (const cat of EMOJI_CATEGORIES) { const hit = cat.emojis.find((em) => em.char === char); if (hit) return hit.name; }
    return '';
};

type Emoji = (typeof EMOJI_CATEGORIES)[number]['emojis'][number];
/** One category's emojis; drawn again only when they change, not when the lit category or anything else does. */
const EmojiGrid = React.memo(({ emojis, filled, onPick }: { emojis: Emoji[]; filled: boolean; onPick: (char: string) => void }) => {
    const drawn = useEmojiPictures(useMemo(() => emojis.map((em) => em.char), [emojis]));
    return (
    <div data-emoji-grid className="grid grid-cols-9 gap-0.5 px-2 py-1" style={{ '--rows': Math.ceil(emojis.length / 9) } as React.CSSProperties}>
        {filled ? emojis.map((emoji) => (
            <button
                key={emoji.char}
                onClick={(ev) => { ev.stopPropagation(); onPick(emoji.char); }}
                className="text-[25px] leading-none hover:scale-125 transition-transform active:scale-95 flex items-center justify-center aspect-square min-h-[44px] rounded-lg hover:bg-white/10"
                title={emoji.name}
            >
                <span data-emoji data-drawn={drawn ? '' : undefined} style={drawn ? pictureStyle(emoji.char) : undefined} className="flex items-center justify-center">{emoji.char}</span>
            </button>
        )) : null}
    </div>
    );
});
/** The drawer opens with these many categories; the rest are filled one by one once it is in place. */
/** A category's name line. */
const NAME_HEIGHT = 28;
const FILLED_FIRST = 2, FILL_AFTER_MS = 260, FILL_EVERY_MS = 40, ALL = 99;

const EmojiDrawer: React.FC<EmojiDrawerProps> = ({ isOpen, onClose, onSelectEmoji }) => {
    useInFront(isOpen);
    const onWindow = useOnWindow(isOpen, onClose);
    const glass = (backgroundColor: string, blur: string): React.CSSProperties => ({ backgroundColor, backdropFilter: blur, WebkitBackdropFilter: blur });
    const [searchTerm, setSearchTerm] = useState('');
    const [recent, setRecent] = useState<string[]>(readRecent);
    const [activeCat, setActiveCat] = useState(0);
    // The room above the emojis: where the header ends, less 1 px, measured (its height changes a little with the phone's
    // letters and screen). A fixed number left a gap where the emojis were seen passing (owner 2026-12-29).
    const [headerRoom, setHeaderRoom] = useState(110);
    const headerRef = useRef<HTMLDivElement>(null);
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);

    const drawerRef = useRef<HTMLDivElement>(null);
    const scrollContainerRef = useRef<HTMLDivElement>(null);

    const [filled, setFilled] = useState(ALL);
    useLayoutEffect(() => {
        const header = headerRef.current;
        if (!isRendered || !header) return;
        const measure = () => setHeaderRoom(header.offsetHeight - 2); // it starts 1 px higher
        measure();
        const sizes = new ResizeObserver(measure);
        sizes.observe(header);
        return () => sizes.disconnect();
    }, [isRendered]);
    useLayoutEffect(() => { if (isOpen && !isRendered) setFilled(FILLED_FIRST); }, [isOpen, isRendered]);
    useEffect(() => {
        if (!isRendered || !isOpen || filled > EMOJI_CATEGORIES.length) return;
        const timer = setTimeout(() => setFilled((n) => n + 1), filled === FILLED_FIRST ? FILL_AFTER_MS : FILL_EVERY_MS);
        return () => clearTimeout(timer);
    }, [isRendered, isOpen, filled]);
    useEffect(() => { if (isOpen) void prepareEmojis(); }, [isOpen]);
    const recentEmojis = useMemo(() => recent.map((char) => e(char, nameOf(char))), [recent]);
    const pickRef = useRef<(char: string) => void>(() => {});
    pickRef.current = (char) => { setRecent(rememberEmoji(char)); onSelectEmoji(char); };
    const onPick = useCallback((char: string) => pickRef.current(char), []);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setIsRendered(true);
            setRecent(readRecent());
            setActiveCat(0);
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => { setIsRendered(false); setSearchTerm(''); }, 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered, onClose);

    if (!isRendered) return null;

    const lower = searchTerm.toLowerCase();
    const filteredCategories = searchTerm
        ? EMOJI_CATEGORIES.map(cat => ({
            ...cat,
            emojis: cat.emojis.filter(em => {
                const haystack = [cat.name, em.name, EMOJI_TAGS[em.char] ?? ''].join(' ').toLowerCase();
                return haystack.includes(lower);
            }),
          })).filter(cat => cat.emojis.length > 0)
        : [
            ...(recent.length ? [{ name: 'Recent', emojis: recentEmojis }] : []),
            ...EMOJI_CATEGORIES,
          ];
    const sectionTops = () => {
        const box = scrollContainerRef.current;
        if (!box) return [];
        return Array.from(box.querySelectorAll<HTMLElement>('[data-emoji-category]')).map((el) => el.offsetTop);
    };
    const jumpTo = (idx: number) => {
        const box = scrollContainerRef.current;
        const top = sectionTops()[idx];
        if (!box || top === undefined) return;
        setActiveCat(idx);
        setFilled(ALL);
        box.scrollTo({ top: Math.max(0, top - headerRoom) });
    };
    const onScroll = () => {
        const box = scrollContainerRef.current;
        if (!box || searchTerm) return;
        const y = box.scrollTop + headerRoom + 2;
        const tops = sectionTops();
        let idx = 0;
        tops.forEach((t, i) => { if (t <= y) idx = i; });
        // Scrolled to the end: the last category, even if it is short.
        if (box.scrollTop + box.clientHeight >= box.scrollHeight - 2) idx = tops.length - 1;
        if (idx !== activeCat) { setActiveCat(idx); emojisNear(filteredCategories[idx]?.name ?? ''); }
    };

    return onWindow((
        <div className="sheet-place absolute inset-0 z-[300] flex flex-col justify-end items-center pointer-events-none">
            {/* Backdrop */}
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={(e) => { e.stopPropagation(); onClose(); }}
            />

            {/* Bottom Sheet */}
            <div
                ref={drawerRef}
                data-keeps-tab
                data-emoji-drawer
                className={`sheet w-full md:max-w-md bg-zinc-900 rounded-t-[35px] border-t border-white/20 shadow-[0_-10px_40px_rgba(0,0,0,0.5),inset_0_1px_0_0_rgba(255,255,255,0.15)] pointer-events-auto relative overflow-hidden transform transition-transform ease-[cubic-bezier(0.32,0.72,0,1)] will-change-transform h-[65dvh] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Solid under the header and the name below it. The drawer itself is see-through, and there a blur only paints
                    half over what it blurs: the emojis were still seen sharp through the glass (owner 2026-12-29). */}
                <div aria-hidden data-glass-floor className="absolute top-0 inset-x-0 bg-[#121212] pointer-events-none" style={{ height: headerRoom + NAME_HEIGHT }} />
                {/* ── Scroll container fills the entire drawer ──────────────────────
                    Emojis scroll from top=0, so the header overlay (below) has real
                    content behind it for backdrop-blur to blur through. pt-[76px]
                    pushes initial content below the header height.              */}
                <div
                    ref={scrollContainerRef}
                    onScroll={onScroll}
                    className="absolute inset-0 overflow-y-auto no-scrollbar pb-[calc(32px+var(--sab))]"
                    style={{ paddingTop: headerRoom, fontFamily: EMOJI_FONT }}
                >
                    {filteredCategories.length === 0 ? (
                        <div className="flex flex-col items-center justify-center pt-16 text-gray-500">
                            <Icons.Search size={28} className="mb-2 opacity-50" />
                            <p className="text-sm">No emojis found</p>
                        </div>
                    ) : (
                        filteredCategories.map((category, at) => (
                            <div key={category.name} data-emoji-category={category.name}>
                                {/* Category label — sticky just below the header overlay.
                                    backdrop-blur here blurs emojis scrolling behind the label. */}
                                <h3 className="text-[10px] font-bold text-gray-300/70 uppercase tracking-widest px-4 py-1.5 sticky top-0 z-10 border-b border-white/[0.06]"
                                    style={glass('rgba(18,18,18,0.55)', 'blur(16px)')}>
                                    {category.name}
                                </h3>
                                <EmojiGrid emojis={category.emojis} filled={!!searchTerm || at < filled} onPick={onPick} />
                            </div>
                        ))
                    )}
                </div>

                {/* ── Header overlay — floats above the scroll container ────────────
                    backdrop-blur blurs the emoji grid content directly behind it,
                    creating the iOS frosted-glass translucency effect.           */}
                <div
                    ref={headerRef}
                    data-emoji-header
                    className="absolute -top-px left-0 right-0 z-20 desk:rounded-t-[28px] border-b border-white/[0.08]"
                    style={glass('rgba(18,18,18,0.6)', 'blur(24px) saturate(180%)')}
                >
                    {/* Pull Indicator */}
                    <SheetGrip from={-1} space={26} className="cursor-grab active:cursor-grabbing" onClick={(e) => { e.stopPropagation(); onClose(); }} />
                    {/* Search */}
                    <div className="px-4 pb-3">
                        <div className="relative">
                            <Icons.Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                            <input
                                ref={inputRef}
                                type="text"
                                placeholder="Search emojis..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full bg-white/[0.07] border border-white/10 rounded-2xl py-2 pl-9 pr-8 text-white text-[14px] focus:outline-none focus:border-white/25 transition-colors placeholder:text-gray-500"
                            />
                            {searchTerm && (
                                <button onClick={() => setSearchTerm('')} aria-label="Clear search" className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors w-[44px] h-[44px] flex items-center justify-center">
                                    <Icons.X size={14} />
                                </button>
                            )}
                        </div>
                    </div>
                    {/* Categories: always on top; tap one to jump there, the lit one follows the scroll. */}
                    {!searchTerm && (
                        <div className="flex justify-between px-3" role="tablist" aria-label="Emoji categories" data-emoji-categories>
                            {filteredCategories.map((cat, i) => {
                                const Icon = Icons[CATEGORY_ICONS[cat.name] ?? 'Smile'] ?? Icons.Smile;
                                const on = i === activeCat;
                                return (
                                    <button key={cat.name} role="tab" aria-selected={on} aria-label={cat.name} title={cat.name}
                                        onClick={(e) => { e.stopPropagation(); jumpTo(i); }}
                                        className={`relative w-8 h-9 flex items-center justify-center transition-colors ${on ? 'text-white' : 'text-zinc-500'}`}>
                                        <Icon size={18} />
                                        <span className={`absolute bottom-0 inset-x-1.5 h-[2.5px] rounded-full bg-yellow-400 transition-opacity ${on ? 'opacity-100' : 'opacity-0'}`} />
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    ));
};

export default EmojiDrawer;
