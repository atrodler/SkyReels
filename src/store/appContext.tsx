import type { PostList } from '../utils/openedList';
import React, { createContext, useContext, useRef, useMemo, ReactNode } from 'react';
import type { Feed, Post, User } from '../types';
import type { LibraryList } from '../services/atp';
import type { FollowsDrawer } from '../hooks/useFollowsDrawer';

/**
 * What App owns and the rest of the app uses, read from here instead of being passed by hand through every layer
 * (2026-12-19): a new viewer or drawer can't forget one (2026-12-16: the quoted post viewer
 * opened profiles with nothing because one prop was missing).
 *
 * Two contexts:
 * - `AppActions`: what can be done (open a profile, a tag, a post...). Its functions never change identity, so
 *   reading them never makes a component draw again (FeedItem stays memoized mid-swipe).
 * - `AppData`: App's values (saved feeds, the feed / list being looked at, the Followers drawer...). Changes often:
 *   only the drawers read it.
 */
export interface AppActions {
    /** Someone's card (UserCardModal). */
    openUser: (user: User) => void;
    /** The card of an @mention (its handle or DID); says so when it can't be opened. */
    openHandle: (actor: string) => Promise<void>;
    /** A #tag or a search: Search with it typed in. */
    openTag: (tag: string) => void;
    /** A #hashtag tapped in a text: its menu (HashtagMenu). `author` = who wrote that text. */
    openHashtag: (tag: string, author?: User) => void;
    /** Search, straight on its Posts results. */
    searchPosts: (query: string) => void;
    /** The composer in text mode, with these words already in it. */
    postWithText: (text: string) => void;
    /** Someone's full profile, on the Profile page. */
    openProfile: (user: User) => void;
    messageUser: (user: User) => void;
    openProfileMenu: (user: User) => void;
    shareProfile: (user: User) => void;
    openIdentityDetails: (user: User) => void;
    openLinks: (user: User) => void;
    openFollows: (type: 'followers' | 'following', user: User) => void;
    /** A post on the Profile page's viewer (from the Library, a comment...). */
    /** `list`: the posts it is one of, to go on through them (big screens). */
    openPost: (post: Post, list?: PostList) => void;
    openFeedInfo: (feed: Feed) => void;
    openListInfo: (list: LibraryList) => void;
    /** The feed details drawer's creator → their card. */
    openFeedCreator: (actor: string) => void;
    /** A post's ⋯ menu (ContextMenuDrawer). `fromTile`: from its thumbnail, without the playback controls. */
    openPostMenu: (post: Post, fromTile?: boolean) => void;
    hidePost: (postId: string) => void;
    toggleBookmark: (post: Post) => Promise<boolean | null>;
    isPostSaved: (post: Post) => boolean;
    /** Posts removed from Saved in the Library. */
    bookmarksRemoved: (uris: string[]) => void;
    toggleSaveFeed: (uri: string) => void;
    togglePinFeed: (uri: string) => void;
    saveFeedLayout: (feeds: Feed[], openedWith: Feed[]) => void;
    /** A feed chosen in My Feeds: it plays on Home. */
    switchFeed: (feedName: string) => void;
    /** Home's Following feed (from My Feeds). */
    openFollowing: () => void;
    /** "Explore more feeds": Discover's Feeds tab. */
    discoverFeeds: () => void;
    updateSetting: (id: string, value?: unknown) => void;
    /** After Edit Profile saved: the signed-in profile read again. */
    profileUpdated: () => void;
}

export interface AppData {
    currentUserProfile: User | null;
    feeds: Feed[];
    setFeeds: (feeds: Feed[]) => void;
    selectedFeedInfo: Feed | null;
    setSelectedFeedInfo: (feed: Feed | null) => void;
    selectedListInfo: LibraryList | null;
    setSelectedListInfo: (list: LibraryList | null) => void;
    follows: FollowsDrawer;
    libraryInitialTab: string;
    libraryOpenId: number;
}

const ActionsContext = createContext<AppActions | undefined>(undefined);
const DataContext = createContext<AppData | undefined>(undefined);

/** The same object every render, whose functions call the latest ones given. (`any` on purpose: it wraps
 *  functions of every shape and passes their arguments on untouched.) */
export function useStableActions<T extends Record<string, (...args: any[]) => any>>(latest: T): T {
    const ref = useRef(latest);
    ref.current = latest;
    return useMemo(() => {
        const out: Record<string, (...args: any[]) => any> = {};
        for (const name of Object.keys(latest)) out[name] = (...args: any[]) => ref.current[name](...args);
        return out as T;
    // The names never change; the functions behind them are read from the ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
}

export const AppContextProvider: React.FC<{ actions: AppActions; data: AppData; children: ReactNode }> = ({ actions, data, children }) => {
    const stable = useStableActions(actions as unknown as Record<string, (...args: any[]) => any>) as unknown as AppActions;
    return (
        <ActionsContext.Provider value={stable}>
            <DataContext.Provider value={data}>{children}</DataContext.Provider>
        </ActionsContext.Provider>
    );
};

export const useAppActions = (): AppActions => {
    const actions = useContext(ActionsContext);
    if (!actions) throw new Error('useAppActions must be used inside AppContextProvider');
    return actions;
};

export const useAppData = (): AppData => {
    const data = useContext(DataContext);
    if (!data) throw new Error('useAppData must be used inside AppContextProvider');
    return data;
};
