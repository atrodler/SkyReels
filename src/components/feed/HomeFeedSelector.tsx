import React, { useEffect, useRef, useState } from 'react';
import AnimatedDropdown from '../shared/AnimatedDropdown';
import { Icons } from '../../constants';
import { OUT_OF_FOCUS_CLASS } from '../../config';
import type { StoryGroup, Feed } from '../../types';

type FeedType = 'FOLLOWING' | 'FOR_YOU' | 'STORIES';

/**
 * The pill at the top of Home: Following (with its sort menu), the chosen feed (with the
 * pinned feeds menu) and Stories. Moved out of App.tsx as it was; App keeps the menus'
 * open state, because Escape, back and the feed switches elsewhere close them too.
 */
interface HomeFeedSelectorProps {
    activeFeedType: FeedType;
    onFeedTypeChange: (type: FeedType) => void;
    activeFeedUri: string | null;
    selectedFeedTitle: string;
    feeds: Feed[];
    followingSort: 'RELEVANCE' | 'TIME';
    onFollowingSortChange: (sort: 'RELEVANCE' | 'TIME') => void;
    onSelectFeed: (type: 'FOLLOWING' | 'FOR_YOU', uri: string | null, title?: string) => void;
    lastForYouUriRef: React.MutableRefObject<string | null>;
    onSelectFeedByName: (feedName: string) => void;
    onTogglePinFeed: (uri: string) => void;
    onManageFeeds: () => void;
    onFeedInfo: (feed: Feed) => void;
    storyGroups: StoryGroup[];
    activeFeedItemIndex: number;
    onActiveIndexChange: (index: number) => void;
    feedContainerRef: React.RefObject<HTMLDivElement | null>;
    isDrawerOpen: boolean;
    showFollowingSortMenu: boolean;
    onFollowingSortMenuChange: (open: boolean) => void;
    showForYouMenu: boolean;
    onForYouMenuChange: (open: boolean) => void;
    showStoriesMenu: boolean;
    onStoriesMenuChange: (open: boolean) => void;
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
    activeFeedType, onFeedTypeChange, activeFeedUri, selectedFeedTitle, feeds, followingSort, onFollowingSortChange,
    onSelectFeed, lastForYouUriRef, onSelectFeedByName, onTogglePinFeed, onManageFeeds, onFeedInfo,
    storyGroups, activeFeedItemIndex, onActiveIndexChange, feedContainerRef, isDrawerOpen,
    showFollowingSortMenu, onFollowingSortMenuChange, showForYouMenu, onForYouMenuChange, showStoriesMenu, onStoriesMenuChange,
}) => {
    const followingMenuRef = useRef(null);
    const forYouMenuRef = useRef<HTMLDivElement>(null);
    const forYouDropdownRef = useRef(null);
    const storiesMenuRef = useRef(null);
    const storiesDropdownRef = useRef(null);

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

    // Keyboard navigation for all three feed-selector dropdowns
    useEffect(() => {
        const anyOpen = showFollowingSortMenu || showForYouMenu || showStoriesMenu;
        if (!anyOpen) return;

        const getActiveRef = () => {
            if (showFollowingSortMenu) return followingMenuRef;
            if (showForYouMenu) return forYouDropdownRef;
            if (showStoriesMenu) return storiesDropdownRef;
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
                onStoriesMenuChange(false);
                // Return focus to the trigger button
                const triggerRef = showFollowingSortMenu ? followingMenuRef : showForYouMenu ? forYouMenuRef : storiesMenuRef;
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
                onStoriesMenuChange(false);
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [showFollowingSortMenu, showForYouMenu, showStoriesMenu]);

    return (
    <div data-tight-text className={`relative z-10 h-[40px] flex items-center bg-black/60 backdrop-blur-3xl border border-white/20 rounded-full p-1 shadow-2xl mx-auto transition-all duration-300 gap-1 ${isDrawerOpen ? OUT_OF_FOCUS_CLASS : 'pointer-events-auto'}`}>
        <div className="relative h-full flex items-center" ref={followingMenuRef}>
            <button onClick={() => {
                if (activeFeedType === 'FOLLOWING') onFollowingSortMenuChange(!showFollowingSortMenu);
                else { onSelectFeed('FOLLOWING', null); onFollowingSortMenuChange(false); onForYouMenuChange(false); onStoriesMenuChange(false); }
            }} aria-haspopup="listbox" aria-expanded={activeFeedType === 'FOLLOWING' && showFollowingSortMenu} className={`h-full px-3 rounded-full text-[13px] font-bold transition-all flex items-center justify-center gap-1 leading-none whitespace-nowrap ${activeFeedType === 'FOLLOWING' ? 'bg-white text-black shadow-lg' : 'text-white/70 hover:text-white hover:bg-white/10'}`}>Following {activeFeedType === 'FOLLOWING' && (<Icons.ChevronDown size={10} className={`opacity-70 ${showFollowingSortMenu ? 'rotate-180' : ''} transition-transform`} />)}</button>
            <AnimatedDropdown isOpen={showFollowingSortMenu} className="absolute top-full left-0 mt-2 z-50 origin-top-left"><div role="listbox" aria-label="Sort following feed" className="bg-[#1a1a1a]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-1.5 min-w-[140px] overflow-hidden"><button role="option" aria-selected={followingSort === 'TIME'} onClick={() => { onFollowingSortChange('TIME'); onFollowingSortMenuChange(false); if (feedContainerRef.current) feedContainerRef.current.scrollTop = 0; onActiveIndexChange(0); }} className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-bold transition-colors ${followingSort === 'TIME' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}><span>Time</span>{followingSort === 'TIME' && <Icons.Check size={14} className="text-blue-500" />}</button><button role="option" aria-selected={followingSort === 'RELEVANCE'} onClick={() => { onFollowingSortChange('RELEVANCE'); onFollowingSortMenuChange(false); if (feedContainerRef.current) feedContainerRef.current.scrollTop = 0; onActiveIndexChange(0); }} className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] font-bold transition-colors ${followingSort === 'RELEVANCE' ? 'bg-white/10 text-white' : 'text-gray-400 hover:text-white hover:bg-white/5'}`}><span>Relevance</span>{followingSort === 'RELEVANCE' && <Icons.Check size={14} className="text-blue-500" />}</button></div></AnimatedDropdown>
        </div>
        {/* Not `relative`: its popup hangs from the whole pill, centred, always 8 px under it (owner 2026-12-28; it was `fixed`,
            so it moved when the pill went out of focus). */}
        <div className="h-full flex items-center" ref={forYouMenuRef}>
            <button onClick={() => {
                if (activeFeedType === 'FOR_YOU') onForYouMenuChange(!showForYouMenu);
                else { onSelectFeed('FOR_YOU', lastForYouUriRef.current); onForYouMenuChange(false); onFollowingSortMenuChange(false); onStoriesMenuChange(false); }
            }} aria-haspopup="listbox" aria-expanded={activeFeedType === 'FOR_YOU' && showForYouMenu} className={`h-full px-3 rounded-full text-[13px] font-bold transition-all flex items-center justify-center gap-1 leading-none whitespace-nowrap ${activeFeedType === 'FOR_YOU' ? 'bg-white text-black shadow-lg' : 'text-white/70 hover:text-white hover:bg-white/10'}`}><ScrollingTabLabel text={selectedFeedTitle} containerClass="max-w-[100px]" textClass="text-[13px] font-bold leading-none" fadeLeft={true} />{activeFeedType === 'FOR_YOU' && (<Icons.ChevronDown size={10} className={`opacity-70 ${showForYouMenu ? 'rotate-180' : ''} transition-transform flex-shrink-0`} />)}</button>
            <div ref={forYouDropdownRef}><AnimatedDropdown isOpen={showForYouMenu} className="absolute top-full left-1/2 -translate-x-1/2 mt-[9px] z-[60] origin-top w-max"><div data-pinned-feeds-menu className="bg-black/95 backdrop-blur-3xl saturate-150 border border-white/20 rounded-xl shadow-[0_20px_60px_rgba(0,0,0,1)] w-max min-w-[240px] max-w-[calc(100vw-24px)] md:max-w-[424px] flex flex-col overflow-hidden relative"><div className="px-4 py-1.5 bg-black text-[8px] font-black text-zinc-400 uppercase tracking-[0.2em] text-center border-b border-white/5 select-none rounded-t-xl">Pinned Feeds</div><div role="listbox" aria-label="Pinned feeds" className="bg-transparent overflow-y-auto no-scrollbar py-0.5 relative scroll-smooth" style={{ maxHeight: 'calc(100dvh - 200px - var(--sat) - env(safe-area-inset-bottom, 0px))' }} data-pinned-feeds-list>{feeds.filter(f => f.viewerState?.isPinned || f.name === 'For You' || activeFeedUri === f.uri).map(feed => { const FeedIcon = Icons[feed.icon || 'Hash'] || Icons.Hash; const isSelected = selectedFeedTitle === feed.name; return (<button key={feed.id || feed.uri} role="option" aria-selected={isSelected} onClick={() => { onSelectFeedByName(feed.name!); onForYouMenuChange(false); }} className={`w-full flex items-center gap-3.5 px-5 py-2 transition-all group text-left bg-transparent border-0 ${isSelected ? 'bg-blue-500/10 border-l-[3px] border-blue-500' : 'hover:bg-white/5 border-l-[3px] border-transparent'}`}><div className={`flex-shrink-0 transition-all duration-300 ${isSelected ? 'text-blue-400 scale-110' : 'text-zinc-500 group-hover:text-white'}`}><FeedIcon size={17} strokeWidth={isSelected ? 3 : 2} /></div><div className={`flex-1 text-[13px] font-bold truncate ${isSelected ? 'text-blue-400' : 'text-zinc-300 group-hover:text-white'}`}>{feed.name}</div>{(!feed.viewerState?.isPinned && feed.name !== 'For You') && (<span onClick={(e) => { e.stopPropagation(); onTogglePinFeed(feed.uri); }} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onTogglePinFeed(feed.uri)} className="p-1 transition-colors text-blue-500 hover:text-blue-400" title="Pin Feed"><Icons.Pin size={15} /></span>)}<span onClick={(e) => { e.stopPropagation(); onFeedInfo(feed); }} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onFeedInfo(feed)} className={`p-1 transition-colors ${isSelected ? 'text-blue-700 hover:text-blue-400' : 'text-zinc-700 hover:text-zinc-500'}`}><Icons.Info size={15} /></span></button>); })}</div><button onClick={() => { onManageFeeds(); onForYouMenuChange(false); }} className="flex items-center justify-center gap-2 py-2.5 bg-black border-t border-white/5 hover:bg-white/10 transition-all group active:bg-white/15 rounded-b-xl"><Icons.Settings size={13} className="text-zinc-500 group-hover:text-white transition-colors" /><span className="text-[9px] font-black uppercase tracking-[0.2em] text-zinc-400 group-hover:text-white transition-colors">Manage Feeds</span></button></div></AnimatedDropdown></div>
        </div>                                                <div className="relative h-full flex items-center" ref={storiesMenuRef}>
            <button onClick={() => {
                if (activeFeedType === 'STORIES') onStoriesMenuChange(!showStoriesMenu);
                else { onFeedTypeChange('STORIES'); onStoriesMenuChange(false); onFollowingSortMenuChange(false); onForYouMenuChange(false); }
            }} aria-haspopup="listbox" aria-expanded={activeFeedType === 'STORIES' && showStoriesMenu} aria-label="Stories" className={`h-full px-3 rounded-full text-[13px] font-bold transition-all flex items-center justify-center gap-1 whitespace-nowrap ${activeFeedType === 'STORIES' ? 'bg-white shadow-lg' : 'text-white/70 hover:text-white hover:bg-white/10'}`}><Icons.Zap size={18} className={activeFeedType === 'STORIES' ? 'text-black' : ''} />{activeFeedType === 'STORIES' && (<Icons.ChevronDown size={10} className={`text-black opacity-100 ${showStoriesMenu ? 'rotate-180' : ''} transition-transform`} />)}</button>
            <div ref={storiesDropdownRef}><AnimatedDropdown isOpen={showStoriesMenu} className="absolute top-full right-0 mt-2 z-50 origin-top-right"><div className="bg-[#1a1a1a]/95 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl p-1.5 w-[220px] flex flex-col max-h-[400px]"><div className="px-3 py-2 text-[10px] font-bold text-gray-500 uppercase tracking-widest flex items-center justify-between"><span>Recent Stories</span><span className="bg-white/10 px-1.5 py-0.5 rounded text-white">{storyGroups.length || 0}</span></div><div role="listbox" aria-label="Recent stories" className="overflow-y-auto no-scrollbar flex-1 space-y-0.5">{storyGroups.map((group, idx) => { const isActive = idx === activeFeedItemIndex && activeFeedType === 'STORIES'; return (<button role="option" aria-selected={isActive} key={group.user.id} onClick={() => { onActiveIndexChange(idx); onStoriesMenuChange(false); }} className={`w-full flex items-center gap-3 px-2 py-2 rounded-xl text-left transition-all group ${isActive ? 'bg-white/10' : 'hover:bg-white/5'}`}><div className={`relative p-[1.5px] rounded-full ${isActive ? 'bg-gradient-to-tr from-yellow-400 to-red-500' : 'bg-white/20 group-hover:bg-white/40'}`}><img src={group.user.avatarUrl} className="w-8 h-8 rounded-full border-2 border-[#1a1a1a] object-cover" alt="" /></div><div className="flex-1 min-w-0"><div className={`text-[12px] font-bold truncate ${isActive ? 'text-white' : 'text-gray-300'}`}>{group.user.displayName}</div><div className="text-[10px] text-gray-500 font-medium truncate">{group.lastUpdated || '2h'}</div></div>{isActive && <div className="w-2 h-2 bg-blue-500 rounded-full shadow-[0_0_8px_rgba(59,130,246,0.8)] animate-pulse"></div>}</button>); })}</div></div></AnimatedDropdown></div>
        </div>
    </div>
    );
};

export default HomeFeedSelector;
