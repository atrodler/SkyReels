import React, { useEffect, useRef, useState } from 'react';
import AnimatedDropdown from '../shared/AnimatedDropdown';
import { Icons } from '../../constants';
import { OUT_OF_FOCUS_CLASS } from '../../config';
import type { Feed } from '../../types';
import { useDesktop } from '../../utils/desktop';

type FeedType = 'FOLLOWING' | 'FOR_YOU' | 'STORIES';

/**
 * The pill at the top of Home: Following (with its sort menu), the chosen feed (with the
 * pinned feeds menu) and Stories. Moved out of App.tsx as it was; App keeps the menus'
 * open state, because Escape, back and the feed switches elsewhere close them too.
 */
interface HomeFeedSelectorProps {
    /** No account (docs/specs/signed-out.md): the first feed is where Following is, no Stories, and the pinned feeds can't be changed. */
    isGuest?: boolean;
    activeFeedType: FeedType;
    onOpenStories: () => void;
    activeFeedUri: string | null;
    selectedFeedTitle: string;
    feeds: Feed[];
    /** The saved feeds are known: until then no one is said to be unpinned. */
    areFeedsLoaded: boolean;
    followingSort: 'RELEVANCE' | 'TIME';
    onFollowingSortChange: (sort: 'RELEVANCE' | 'TIME') => void;
    onSelectFeed: (type: 'FOLLOWING' | 'FOR_YOU', uri: string | null, title?: string) => void;
    lastForYouUriRef: React.MutableRefObject<string | null>;
    onTogglePinFeed: (uri: string) => Promise<void>;
    onManageFeeds: () => void;
    onFeedInfo: (feed: Feed) => void;
    onActiveIndexChange: (index: number) => void;
    feedContainerRef: React.RefObject<HTMLDivElement | null>;
    isDrawerOpen: boolean;
    showFollowingSortMenu: boolean;
    onFollowingSortMenuChange: (open: boolean) => void;
    showForYouMenu: boolean;
    onForYouMenuChange: (open: boolean) => void;
}

const ScrollingTabLabel: React.FC<{
    text: string;
    containerClass?: string;
    textClass?: string;
    fadeLeft?: boolean;
}> = ({ text, containerClass, textClass, fadeLeft = true }) => {
    const [shouldScroll, setShouldScroll] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const textRef = useRef<HTMLSpanElement>(null);
    useEffect(() => {
        setShouldScroll(false);
        const checkOverflow = () => {
            if (containerRef.current && textRef.current) {
                const isOverflowing = textRef.current.offsetWidth > containerRef.current.clientWidth;
                setShouldScroll(isOverflowing);
            }
        };
        const frame1 = requestAnimationFrame(() => {
            const frame2 = requestAnimationFrame(checkOverflow);
            return () => cancelAnimationFrame(frame2);
        });
        window.addEventListener('resize', checkOverflow);
        return () => {
            cancelAnimationFrame(frame1);
            window.removeEventListener('resize', checkOverflow);
        };
    }, [text]);
    return (
        <div ref={containerRef} className={`relative overflow-hidden flex items-center justify-center ${shouldScroll ? (fadeLeft ? 'mask-gradient-both' : 'mask-gradient-right') : ''} ${containerClass || ''}`}>
            <style>
                {`
                @keyframes marquee-tab {
                    0% { transform: translateX(0); }
                    100% { transform: translateX(-50%); }
                }
                .animate-marquee-tab { animation: marquee-tab 8s linear infinite; }
                .mask-gradient-both { mask-image: linear-gradient(to right, transparent 0%, black 15%, black 85%, transparent 100%); -webkit-mask-image: linear-gradient(to right, transparent 0%, black 15%, black 85%, transparent 100%); }
                .mask-gradient-right { mask-image: linear-gradient(to right, black 85%, transparent 100%); -webkit-mask-image: linear-gradient(to right, black 85%, transparent 100%); }
                `}
            </style>
            <div className={`flex whitespace-nowrap gap-4 ${shouldScroll ? 'animate-marquee-tab pr-4' : ''}`}>
                <span ref={textRef} className={`${textClass} whitespace-nowrap block`}>{text}</span>
                {shouldScroll && (<><span className={`${textClass} whitespace-nowrap block`}>{text}</span><span className={`${textClass} whitespace-nowrap block`}>{text}</span></>)}
            </div>
        </div>
    );
};

const HomeFeedSelector: React.FC<HomeFeedSelectorProps> = ({
    isGuest, activeFeedType, onOpenStories, activeFeedUri, selectedFeedTitle, feeds, areFeedsLoaded, followingSort, onFollowingSortChange,
    onSelectFeed, lastForYouUriRef, onTogglePinFeed, onManageFeeds, onFeedInfo,
    onActiveIndexChange, feedContainerRef, isDrawerOpen,
    showFollowingSortMenu, onFollowingSortMenuChange, showForYouMenu, onForYouMenuChange,
}) => {
    const desktop = useDesktop();
    const followingMenuRef = useRef(null);
    const forYouMenuRef = useRef<HTMLDivElement>(null);
    const forYouDropdownRef = useRef(null);

    // The feed playing is always listed, with a pin if it has none: also one that isn't saved (opened from Discover, a
    // profile, a link…). Pinning saves it too (owner 2026-12-31).
    const playingUri = activeFeedUri ?? lastForYouUriRef.current;
    const first = isGuest ? feeds[0] : undefined;
    /** The feed of the second button is the one playing. */
    const isChosenOn = activeFeedType === 'FOR_YOU' && !(isGuest && (!first || playingUri === first.uri));
    const lastChosen = useRef<{ uri: string; name: string } | null>(null);
    if (isGuest && isChosenOn && playingUri) lastChosen.current = { uri: playingUri, name: selectedFeedTitle };
    const chosen = lastChosen.current ?? { uri: feeds[1]?.uri ?? null, name: feeds[1]?.name ?? 'Catch Up' };
    const chosenTitle = isGuest ? chosen.name : selectedFeedTitle;
    const listed = (first ? feeds.slice(1) : feeds).filter((f) => f.viewerState?.isPinned || f.name === 'For You' || f.uri === playingUri);
    if (playingUri && areFeedsLoaded && playingUri !== first?.uri && !feeds.some((f) => f.uri === playingUri)) listed.push({ id: playingUri, uri: playingUri, name: selectedFeedTitle });
    /** Being pinned: a second tap would take it out again. */
    const [pinning, setPinning] = useState<string | null>(null);
    const pin = (uri: string) => {
        if (pinning) return;
        setPinning(uri);
        void onTogglePinFeed(uri).finally(() => setPinning(null));
    };

    // Handle Click Outside for Pinned Feeds Submenu
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (showForYouMenu && forYouMenuRef.current && !forYouMenuRef.current.contains(e.target as Node)) {
                onForYouMenuChange(false);
            }
        };
        if (showForYouMenu) {
            window.addEventListener('mousedown', handleClickOutside);
        }
        return () => window.removeEventListener('mousedown', handleClickOutside);
    }, [showForYouMenu]);

    // Keyboard navigation for both feed-selector dropdowns
    useEffect(() => {
        const anyOpen = showFollowingSortMenu || showForYouMenu;
        if (!anyOpen) return;

        const getActiveRef = () => {
            if (showFollowingSortMenu) return followingMenuRef;
            if (showForYouMenu) return forYouDropdownRef;
            return null;
        };

        const handleKeyDown = (e: KeyboardEvent) => {
            if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab'].includes(e.key)) return;

            const containerRef = getActiveRef();
            const container = containerRef?.current as HTMLElement | null;
            if (!container) return;

            if (e.key === 'Escape') {
                e.preventDefault();
                onFollowingSortMenuChange(false);
                onForYouMenuChange(false);
                // Return focus to the trigger button
                const triggerRef = showFollowingSortMenu ? followingMenuRef : forYouMenuRef;
                (triggerRef.current as HTMLElement | null)?.querySelector('button')?.focus();
                return;
            }

            const focusable = Array.from(container.querySelectorAll<HTMLElement>('button, [role="option"]'));
            if (!focusable.length) return;

            const current = document.activeElement as HTMLElement;
            const idx = focusable.indexOf(current);

            if (e.key === 'ArrowDown') {
                e.preventDefault();
                const next = idx < focusable.length - 1 ? focusable[idx + 1] : focusable[0];
                next.focus();
            } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                const prev = idx > 0 ? focusable[idx - 1] : focusable[focusable.length - 1];
                prev.focus();
            } else if (e.key === 'Tab') {
                // Close dropdown when tabbing out so focus doesn't get lost inside
                onFollowingSortMenuChange(false);
                onForYouMenuChange(false);
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [showFollowingSortMenu, showForYouMenu]);

    return (
    <div data-tight-text data-real-glass className={`relative z-10 h-[40px] flex items-center bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full p-1 shadow-2xl mx-auto desk:min-w-0 transition-all duration-300 gap-1 ${isDrawerOpen ? OUT_OF_FOCUS_CLASS : 'pointer-events-auto'}`}>
        {isGuest && (
            <button data-first-feed aria-pressed={!isChosenOn} onClick={() => { if (first) onSelectFeed('FOR_YOU', first.uri, first.name); onForYouMenuChange(false); }}
                className={`h-full px-3 rounded-full text-[13px] font-bold transition-all flex items-center justify-center leading-none whitespace-nowrap ${!isChosenOn ? 'bg-white text-black shadow-lg' : 'text-white/70 hover:text-white hover:bg-white/10'}`}>{first?.name ?? 'Discover'}</button>
        )}
        {!isGuest && <div className="relative h-full flex items-center" ref={followingMenuRef}>
            <button onClick={() => {
                if (activeFeedType === 'FOLLOWING') onFollowingSortMenuChange(!showFollowingSortMenu);
                else { onSelectFeed('FOLLOWING', null); onFollowingSortMenuChange(false); onForYouMenuChange(false); }
            }} aria-haspopup="listbox" aria-expanded={activeFeedType === 'FOLLOWING' && showFollowingSortMenu} className={`h-full px-3 rounded-full text-[13px] font-bold transition-all flex items-center justify-center gap-1 leading-none whitespace-nowrap ${activeFeedType === 'FOLLOWING' ? 'bg-white text-black shadow-lg' : 'text-white/70 hover:text-white hover:bg-white/10'}`}>Following {activeFeedType === 'FOLLOWING' && (<Icons.ChevronDown size={10} className={`opacity-70 ${showFollowingSortMenu ? 'rotate-180' : ''} transition-transform`} />)}</button>
            <AnimatedDropdown isOpen={showFollowingSortMenu} className="absolute top-full left-0 mt-2 z-50 origin-top-left"><div role="listbox" aria-label="Sort following feed" className="bg-[#1a1a1a]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-1.5 min-w-[140px] overflow-hidden"><button role="option" aria-selected={followingSort === 'TIME'} onClick={() => { onFollowingSortChange('TIME'); onFollowingSortMenuChange(false); if (feedContainerRef.current) feedContainerRef.current.scrollTop = 0; onActiveIndexChange(0); }} className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-bold transition-colors ${followingSort === 'TIME' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}><span>Time</span>{followingSort === 'TIME' && <Icons.Check size={14} className="text-blue-500" />}</button><button role="option" aria-selected={followingSort === 'RELEVANCE'} onClick={() => { onFollowingSortChange('RELEVANCE'); onFollowingSortMenuChange(false); if (feedContainerRef.current) feedContainerRef.current.scrollTop = 0; onActiveIndexChange(0); }} className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-bold transition-colors ${followingSort === 'RELEVANCE' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}><span>Relevance</span>{followingSort === 'RELEVANCE' && <Icons.Check size={14} className="text-blue-500" />}</button></div></AnimatedDropdown>
        </div>}
        {/* Not `relative`: its popup hangs from the whole pill, centred, always 8 px under it (owner 2026-12-28; it was `fixed`,
            so it moved when the pill went out of focus). */}
        <div className="h-full flex items-center desk:min-w-0" ref={forYouMenuRef}>
            <button onClick={() => {
                if (isChosenOn) onForYouMenuChange(!showForYouMenu);
                else if (isGuest) { if (chosen.uri) onSelectFeed('FOR_YOU', chosen.uri, chosen.name); }
                else { onSelectFeed('FOR_YOU', lastForYouUriRef.current); onForYouMenuChange(false); onFollowingSortMenuChange(false); }
            }} aria-haspopup="listbox" aria-expanded={isChosenOn && showForYouMenu} className={`h-full px-3 desk:min-w-0 rounded-full text-[13px] font-bold transition-all flex items-center justify-center gap-1 leading-none whitespace-nowrap ${isChosenOn ? 'bg-white text-black shadow-lg' : 'text-white/70 hover:text-white hover:bg-white/10'}`}>{desktop
                // Big screens have the room: the whole name, still (owner 2027-01-01). Only one that can't fit ends in "…".
                ? <span data-feed-name title={chosenTitle} className="min-w-0 max-w-[360px] truncate leading-5">{chosenTitle}</span>
                : <ScrollingTabLabel text={chosenTitle} containerClass="max-w-[100px]" textClass="text-[13px] font-bold leading-none" fadeLeft={true} />}{isChosenOn && (<Icons.ChevronDown size={10} className={`opacity-70 ${showForYouMenu ? 'rotate-180' : ''} transition-transform flex-shrink-0`} />)}</button>
            <div ref={forYouDropdownRef}><AnimatedDropdown isOpen={showForYouMenu} className="absolute top-full left-1/2 -translate-x-1/2 mt-[9px] z-[60] origin-top w-max"><div data-pinned-feeds-menu className="bg-black/95 backdrop-blur-3xl saturate-150 border border-white/20 rounded-xl shadow-[0_20px_60px_rgba(0,0,0,1)] w-max min-w-[240px] max-w-[calc(100vw-24px)] md:max-w-[424px] flex flex-col overflow-hidden relative"><div className="px-4 py-1.5 bg-black text-[8px] font-black text-zinc-400 uppercase tracking-[0.2em] text-center border-b border-white/5 select-none rounded-t-xl">Pinned Feeds</div><div role="listbox" aria-label="Pinned feeds" className="bg-transparent overflow-y-auto no-scrollbar py-0.5 relative scroll-smooth" style={{ maxHeight: 'calc(100dvh - 200px - var(--sat) - env(safe-area-inset-bottom, 0px))' }} data-pinned-feeds-list>{listed.map(feed => {
                const FeedIcon = Icons[feed.icon || 'Hash'] || Icons.Hash;
                const isSelected = feed.uri === playingUri;
                const isPinned = !!feed.viewerState?.isPinned;
                return (
                    <button key={feed.id || feed.uri} role="option" aria-selected={isSelected} onClick={() => { onSelectFeed('FOR_YOU', feed.uri, feed.name); onForYouMenuChange(false); }} className={`w-full flex items-center gap-2.5 pl-3 pr-2.5 py-2 transition-all group text-left bg-transparent border-0 ${isSelected ? 'bg-blue-500/10 border-l-[3px] border-blue-500' : 'hover:bg-white/5 border-l-[3px] border-transparent'}`}>
                        <div className={`flex-shrink-0 transition-all duration-300 ${isSelected ? 'text-blue-400 scale-110' : 'text-zinc-500 group-hover:text-white'}`}><FeedIcon size={17} strokeWidth={isSelected ? 3 : 2} /></div>
                        <div className={`flex-1 text-[13px] font-bold truncate ${isSelected ? 'text-blue-400' : 'text-zinc-300 group-hover:text-white'}`}>{feed.name}</div>
                        {!isPinned && !isGuest && (
                            <span onClick={(e) => { e.stopPropagation(); pin(feed.uri); }} role="button" tabIndex={0} aria-label={`Pin ${feed.name}`} aria-disabled={pinning === feed.uri || undefined} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); pin(feed.uri); } }} className={`p-1 transition-colors text-blue-500 hover:text-blue-400 ${pinning === feed.uri ? 'opacity-40' : ''}`} title="Pin Feed"><Icons.Pin size={15} /></span>
                        )}
                        <span onClick={(e) => { e.stopPropagation(); onFeedInfo(feed); }} role="button" tabIndex={0} aria-label={`About ${feed.name}`} onKeyDown={(e) => { if (e.key === 'Enter') { e.stopPropagation(); onFeedInfo(feed); } }} className={`p-1 transition-colors ${isSelected ? 'text-blue-700 hover:text-blue-400' : 'text-zinc-700 hover:text-zinc-500'}`}><Icons.Info size={15} /></span>
                    </button>
                );
            })}</div><button onClick={() => { onManageFeeds(); onForYouMenuChange(false); }} data-off={isGuest || undefined} className="data-off:*:opacity-40 flex items-center justify-center gap-2 py-2.5 bg-black border-t border-white/5 hover:bg-white/10 transition-all group active:bg-white/15 rounded-b-xl"><Icons.Settings size={13} className="text-zinc-500 group-hover:text-white transition-colors" /><span className="text-[9px] font-black uppercase tracking-[0.2em] text-zinc-400 group-hover:text-white transition-colors">Manage Feeds</span></button></div></AnimatedDropdown></div>
        </div>
        {!isGuest && <button onClick={() => { onOpenStories(); onFollowingSortMenuChange(false); onForYouMenuChange(false); }} aria-pressed={activeFeedType === 'STORIES'} aria-label="Stories" className={`flex-shrink-0 h-full px-3 rounded-full text-[13px] font-bold transition-all flex items-center justify-center gap-1 whitespace-nowrap ${activeFeedType === 'STORIES' ? 'bg-white shadow-lg' : 'text-white/70 hover:text-white hover:bg-white/10'}`}><Icons.Zap size={18} className={activeFeedType === 'STORIES' ? 'text-black' : ''} /></button>}
    </div>
    );
};

export default HomeFeedSelector;
