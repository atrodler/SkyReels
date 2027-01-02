import { askToSignIn } from '../../services/signIn';
import FeedItem from './FeedItem';
import { RefreshIndicator } from '../shared/RefreshIndicator';
import AccountOff from '../app/AccountOff';
import { useAccountOff } from '../../services/accountOff';
import { Icons } from '../../constants';
import { Post, User } from '../../types';
import { useStoreSetters } from '../../store/useAppStore';
import { FEED_VIRTUAL_WINDOW } from '../../config';
import type { HomeFeed as HomeFeedState } from '../../hooks/useHomeFeed';

/** The Home page's posts, one per screen (±2 rendered, docs/specs/feed.md), with pull to refresh,
 *  the loading / error screens and the sentinel that loads more. The state lives in useHomeFeed. */
export default function HomeFeed({ feed, isOnScreen, isCovered, onUserClick, onTagClick, onQuoteClick }: {
    feed: HomeFeedState;
    /** Home is the page on screen: only then does the post on screen play. */
    isOnScreen: boolean;
    /** Another tab of the pill (Stories) is over it: it waits where it was. */
    isCovered: boolean;
    onUserClick: (user: User) => void;
    onTagClick: (tag: string, author?: User) => void;
    onQuoteClick: (post: Post) => void;
}) {
    const { setIsPaused, setIsUserPaused } = useStoreSetters();
    const { activeFeedType, currentFeedPosts, activeFeedItemIndex, setActiveFeedItemIndex, isLoadingFeed, isFetchingMore, feedError, isPersonalFeed, emptyBecause,
        fetchNextPage, initializeRealData, feedContainerRef, infiniteSentinelRef } = feed;
    const { pull, isRefreshing, pullContentStyle, pullTarget, pullHandlers } = feed.pullToRefresh;
    const off = useAccountOff();
    if (off) return <AccountOff status={off} />;
    return (
        <div inert={isCovered} style={isCovered ? { visibility: 'hidden' } : undefined} className="post-stage relative w-full h-full">
            {/* Pull to refresh: below the feed header and its buttons. */}
            <RefreshIndicator pull={pull} isRefreshing={isRefreshing} pillFrom={52} />
            <div
                ref={feedContainerRef}
                className="w-full h-full overflow-y-scroll snap-y snap-mandatory no-scrollbar overscroll-behavior-y-contain touch-pan-y rounded-b-[20px] relative z-20 bg-black shadow-[0_-20px_60px_rgba(0,0,0,0.8)] desk:bg-transparent desk:shadow-none desk:rounded-none"
                style={{ overflowAnchor: 'none', ...pullContentStyle }}
                {...pullTarget}
                {...pullHandlers}
                onScroll={(e) => {
                    const el = e.currentTarget;
                    if (!el.clientHeight) return;
                    const newIndex = Math.round(el.scrollTop / el.clientHeight);
                    if (newIndex !== activeFeedItemIndex) {
                        setActiveFeedItemIndex(newIndex);
                        localStorage.setItem('skyreels_has_scrolled', 'true');
                        setIsPaused(false);
                        setIsUserPaused(false);
                    }
                }}
            >
                {isLoadingFeed ? <div className="w-full h-full flex items-center justify-center"><Icons.Loader2 className="animate-spin" /></div> :
                    isPersonalFeed && currentFeedPosts.length === 0 ? (
                        <div data-feed-personal className="w-full h-full flex flex-col items-center justify-center bg-black desk:bg-transparent text-center px-8">
                            <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-5">
                                <Icons.Lock size={26} className="text-zinc-400" />
                            </div>
                            <div className="text-white font-bold text-[15px]">This feed is made for each person</div>
                            <div className="mt-1.5 mb-5 text-[13px] leading-snug text-zinc-500 max-w-[280px]">It needs to know who you are to choose its posts.</div>
                            <button onClick={() => askToSignIn()} className="h-[38px] px-5 rounded-full bg-white text-black text-[13px] font-extrabold active:scale-95 transition-transform">Sign in</button>
                        </div>
                    ) : feedError && currentFeedPosts.length === 0 ? (
                        <div onClick={initializeRealData} className="w-full h-full flex flex-col items-center justify-center gap-4 cursor-pointer bg-black desk:bg-transparent active:scale-[0.98] transition-transform">
                            <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mb-2">
                                <Icons.WifiOff size={28} className="text-red-500" />
                            </div>
                            <div className="text-white font-bold text-center px-8 text-[15px] max-w-[280px]">
                                {feedError}
                            </div>
                            <button className="px-6 py-2.5 bg-white/10 hover:bg-white/20 rounded-full font-bold text-sm text-white transition-colors mt-2 uppercase tracking-wider">Try Again</button>
                        </div>
                    ) : emptyBecause ? (
                        // As Bluesky's app says it, only when the feed really answered with nothing (owner 2027-01-01).
                        <div data-feed-empty={emptyBecause} className="w-full h-full flex flex-col items-center justify-center bg-black desk:bg-transparent text-center px-8">
                            <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center mb-5">
                                <Icons.Inbox size={28} className="text-zinc-400" />
                            </div>
                            <div className="text-white font-bold text-[15px]">{emptyBecause === 'feed' ? 'This feed is empty' : 'Nothing to show here'}</div>
                            <div className="mt-1.5 text-[13px] leading-snug text-zinc-500 max-w-[280px]">{emptyBecause === 'mine' ? 'Its posts are hidden by your settings'
                                : activeFeedType === 'FOLLOWING' ? 'Follow people to see their posts here'
                                : 'You may need to follow more people or change your languages'}</div>
                        </div>
                    ) : currentFeedPosts.map((post, index) => {
                        const isVirtualVisible = Math.abs(index - activeFeedItemIndex) <= FEED_VIRTUAL_WINDOW;
                        if (!isVirtualVisible) {
                            return <div key={post.id} className="relative w-full h-full bg-black desk:bg-transparent snap-start snap-stop-always" />;
                        }
                        return (
                            <FeedItem
                                key={post.id}
                                post={post}
                                isActive={index === activeFeedItemIndex && isOnScreen}
                                isNearActive={isVirtualVisible}
                                onUserClick={onUserClick}
                                onTagClick={onTagClick}
                                onQuoteClick={onQuoteClick}
                            />
                        );
                    })}
                {/* Error indicator when fetching more */}
                {feedError && currentFeedPosts.length > 0 && (
                    <div onClick={() => fetchNextPage()} className="w-full h-full snap-start snap-stop-always flex flex-col items-center justify-center bg-black desk:bg-transparent cursor-pointer group">
                        <div className="w-14 h-14 rounded-full bg-red-500/10 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300">
                            <Icons.RefreshCw size={24} className="text-red-500" />
                        </div>
                        <div className="text-white/60 font-bold text-[14px] text-center px-8">{feedError}</div>
                        <button className="px-6 py-2.5 mt-5 bg-white/10 group-hover:bg-white/20 rounded-full font-bold text-xs text-white transition-colors uppercase tracking-widest">Retry Loading</button>
                    </div>
                )}
                {/* Loading indicator when fetching more */}
                {isFetchingMore && (
                    <div className="w-full h-24 snap-start snap-stop-always flex items-center justify-center bg-black desk:bg-transparent">
                        <Icons.Loader2 className="animate-spin text-white/50" />
                    </div>
                )}
                <div ref={infiniteSentinelRef} className="w-full h-px opacity-0 pointer-events-none" />
            </div>
        </div>
    );
}
