import React, { useEffect, useState } from 'react';
import { Post, User } from '../types';
import { Icons, linkifyText } from '../constants';
import { TextPostThumbnail } from './TextPostThumbnail';
import { useFollowMutation, useUnfollowMutation } from '../hooks/useQueries';
import { compactNumber, dayAndAgo } from '../services/mappers';
import { searchFeeds, searchUsersTypeahead } from '../services/atp';
import {
    addSearchHistory, clearSearchHistory, getSearchHistory, onSearchHistoryChange, removeSearchHistory, type SearchHistoryEntry,
} from '../services/searchHistory';

/*
 * The search page (owner 2026-12-09, docs/design/search/options-2.png and options-4.png "D1"):
 * before searching only the history; while typing live suggestions; the results mixed in one list of
 * separate cards (60 px, at most 3 lines), filters All · Users · Posts · Feeds + Top / Latest at the bottom.
 */

export type SearchFilter = 'ALL' | 'USERS' | 'POSTS' | 'FEEDS';
export type SearchSort = 'top' | 'latest';
/** How Posts shows: cards, or the 3-column gallery grid (owner 2026-12-09, round 5 "V1"). Remembered. */
export type PostsView = 'cards' | 'grid';
const VIEW_KEY = 'SKYREELS_SEARCH_POSTS_VIEW';
export const loadPostsView = (): PostsView => { try { return localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'cards'; } catch { return 'cards'; } };
export const savePostsView = (v: PostsView) => { try { localStorage.setItem(VIEW_KEY, v); } catch { /* storage blocked */ } };
export type SearchResult = { kind: 'user'; user: User } | { kind: 'post'; post: Post } | { kind: 'feed'; feed: any };

const card = 'flex items-center gap-2.5 h-[60px] px-2 rounded-2xl bg-white/[0.04] border border-white/10 cursor-pointer active:scale-[0.99] transition-transform';
const PIC = 'w-11 h-11 flex-shrink-0';
const row = 'flex items-center gap-3 px-3 min-h-[48px] py-1.5';
const box = 'rounded-2xl bg-white/[0.04] border border-white/10 overflow-hidden divide-y divide-white/5';
const cap = 'text-[10px] font-black text-white/35 uppercase tracking-[0.18em]';
const RowIcon: React.FC<{ name: string }> = ({ name }) => {
    const Icon = Icons[name];
    return <span className="w-[30px] flex justify-center text-zinc-500 flex-shrink-0"><Icon size={16} /></span>;
};

/** The part of `text` that matches `query`, in blue. */
const Highlight: React.FC<{ text: string; query: string }> = ({ text, query }) => {
    const q = query.trim().replace(/^[#@]/, '');
    const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (i < 0) return <>{text}</>;
    return <>{text.slice(0, i)}<span className="text-blue-300">{text.slice(i, i + q.length)}</span>{text.slice(i + q.length)}</>;
};

export const useSearchHistory = () => {
    const [list, setList] = useState(getSearchHistory);
    useEffect(() => onSearchHistoryChange(() => setList(getSearchHistory())), []);
    return list;
};

/** Before searching: everything searched, newest first, each with its ×. */
export const SearchHistory: React.FC<{ onSearch: (q: string) => void; onOpenUser: (did: string) => void }> = ({ onSearch, onOpenUser }) => {
    const history = useSearchHistory();
    if (!history.length) {
        return (
            <div data-search-empty className="h-full flex flex-col items-center justify-center text-center px-10 pb-24">
                <span className="w-14 h-14 rounded-full bg-white/[0.05] border border-white/10 flex items-center justify-center text-zinc-500"><Icons.Search size={22} /></span>
                <div className="text-[14px] font-bold mt-3">Search Bluesky</div>
                <div className="text-[11.5px] text-zinc-500 mt-1 leading-snug">People, posts, #tags and feeds. What you search shows up here.</div>
            </div>
        );
    }
    return (
        <div data-search-history className="px-3 pt-3 pb-28 space-y-2">
            <div className="flex justify-between items-center px-1">
                <span className={cap}>Recent searches</span>
                <button onClick={clearSearchHistory} className="text-[10px] font-bold text-blue-400 py-1">Clear all</button>
            </div>
            <div className={box}>
                {history.map((e) => (
                    <div key={e.kind === 'user' ? e.did : `${e.kind}:${e.q}`} data-history-entry={e.kind} role="button"
                        onClick={() => e.kind === 'user' ? onOpenUser(e.did) : onSearch(e.q)}
                        className={`${row} cursor-pointer active:bg-white/5`}>
                        <RowIcon name={e.kind === 'user' ? 'User' : e.kind === 'tag' ? 'Hash' : 'History'} />
                        {e.kind === 'user' ? (
                            <>
                                <div className="flex-1 min-w-0">
                                    <div className="text-[13px] font-bold leading-tight truncate">{e.name}</div>
                                    <div className="text-[10.5px] text-zinc-500 truncate">@{e.handle}</div>
                                </div>
                                {e.avatar ? <img src={e.avatar} alt="" className="w-[34px] h-[34px] rounded-full object-cover flex-shrink-0" /> : null}
                            </>
                        ) : <span className="flex-1 min-w-0 truncate text-[13px] font-semibold text-zinc-200">{e.q}</span>}
                        <button aria-label="Remove from history" onClick={(ev) => { ev.stopPropagation(); removeSearchHistory(e); }} className="text-zinc-600 p-1 -mr-1 flex-shrink-0">
                            <Icons.X size={13} />
                        </button>
                    </div>
                ))}
            </div>
        </div>
    );
};

/** While typing: search for it, matching history and the #tag, people (typeahead), feeds. */
export const SearchSuggestions: React.FC<{
    query: string;
    onSearch: (q: string) => void;
    onOpenUser: (user: User) => void;
    onOpenFeed: (feed: any) => void;
}> = ({ query, onSearch, onOpenUser, onOpenFeed }) => {
    const history = useSearchHistory();
    const [people, setPeople] = useState<User[]>([]);
    const [feeds, setFeeds] = useState<any[]>([]);
    const q = query.trim();
    useEffect(() => {
        let live = true;
        const term = q.replace(/^[#@]/, '');
        if (!term) { setPeople([]); setFeeds([]); return; }
        const timer = setTimeout(() => {
            searchUsersTypeahead(term, 5).then((u) => { if (live) setPeople(u); });
            if (!q.startsWith('@')) searchFeeds(term, 3).then((f) => { if (live) setFeeds(f.items.slice(0, 3)); }).catch(() => {});
            else setFeeds([]);
        }, 150);
        return () => { live = false; clearTimeout(timer); };
    }, [q]);

    const lower = q.toLowerCase().replace(/^#/, '');
    const recent = history.filter((e): e is Extract<SearchHistoryEntry, { q: string }> => e.kind !== 'user' && e.q.toLowerCase().replace(/^#/, '').includes(lower) && e.q.toLowerCase() !== q.toLowerCase()).slice(0, 3);
    const tag = /^#?[^\s#@]+$/.test(q) && !q.startsWith('@') ? `#${q.replace(/^#/, '')}` : null;

    return (
        <div data-search-suggestions className="px-3 pt-2.5 pb-28 space-y-2">
            <div className={box}>
                <div role="button" onClick={() => onSearch(q)} className={`${row} cursor-pointer active:bg-white/5`}>
                    <RowIcon name="Search" /><span className="flex-1 min-w-0 truncate text-[13px] text-zinc-200">Search for “<b>{q}</b>”</span>
                </div>
                {recent.map((e) => (
                    <div key={e.q} role="button" onClick={() => onSearch(e.q)} className={`${row} cursor-pointer active:bg-white/5`}>
                        <RowIcon name={e.kind === 'tag' ? 'Hash' : 'History'} /><span className="flex-1 min-w-0 truncate text-[13px] font-semibold text-zinc-200"><Highlight text={e.q} query={q} /></span><span className="text-[10px] text-zinc-500">Recent</span>
                    </div>
                ))}
                {tag && !recent.some((e) => e.q.toLowerCase() === tag.toLowerCase()) && (
                    <div role="button" onClick={() => onSearch(tag)} className={`${row} cursor-pointer active:bg-white/5`}>
                        <RowIcon name="Hash" /><span className="flex-1 min-w-0 truncate text-[13px] text-zinc-200"><Highlight text={tag} query={q} /></span><span className="text-[10px] text-zinc-500">Tag</span>
                    </div>
                )}
            </div>
            {people.length > 0 && <div className={`${cap} px-1 pt-1`}>People</div>}
            {people.length > 0 && (
                <div className={box}>
                    {people.map((u) => (
                        <div key={u.id} data-suggested-user role="button" onClick={() => onOpenUser(u)} className={`${row} cursor-pointer active:bg-white/5`}>
                            <RowIcon name="User" />
                            <div className="flex-1 min-w-0">
                                <div className="text-[13px] font-bold leading-tight truncate"><Highlight text={u.displayName} query={q} /></div>
                                <div className="text-[10.5px] text-zinc-500 truncate">@<Highlight text={u.handle} query={q} />
                                    {u.viewer?.following ? <span className="text-zinc-400"> · You follow</span> : u.viewer?.followedBy ? <span className="text-zinc-400"> · Follows you</span> : null}</div>
                            </div>
                            <img src={u.avatarUrl} alt="" className="w-[34px] h-[34px] rounded-full object-cover flex-shrink-0" />
                        </div>
                    ))}
                </div>
            )}
            {feeds.length > 0 && <div className={`${cap} px-1 pt-1`}>Feeds</div>}
            {feeds.length > 0 && (
                <div className={box}>
                    {feeds.map((f) => (
                        <div key={f.uri} role="button" onClick={() => onOpenFeed(f)} className={`${row} cursor-pointer active:bg-white/5`}>
                            <RowIcon name="Rss" />
                            <div className="flex-1 min-w-0">
                                <div className="text-[13px] font-bold leading-tight truncate"><Highlight text={f.name || ''} query={q} /></div>
                                <div className="text-[10.5px] text-zinc-500 truncate">by @{f.creatorHandle}</div>
                            </div>
                            {f.avatar ? <img src={f.avatar} alt="" className="w-[34px] h-[34px] rounded-lg object-cover flex-shrink-0" /> : null}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

/** Remembers a person opened from the search, for the history. */
export const rememberUser = (u: User) => addSearchHistory({ kind: 'user', did: u.id, handle: u.handle, name: u.displayName, avatar: u.avatarUrl });

const num = (n: number | undefined, label: string) => <><b className="text-zinc-300 font-bold">{compactNumber(n ?? 0)}</b> {label}</>;

/** A person: photo · name (Follow on the right) · @handle + "Follows you" · posts · followers · following. */
export const UserResult: React.FC<{ user: User; onOpen: () => void }> = ({ user, onOpen }) => {
    const [followUri, setFollowUri] = useState(user.viewer?.following);
    const [busy, setBusy] = useState(false);
    const follow = useFollowMutation();
    const unfollow = useUnfollowMutation();
    useEffect(() => setFollowUri(user.viewer?.following), [user.viewer?.following]);
    const toggle = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (busy) return;
        setBusy(true);
        try {
            if (followUri) { await unfollow.mutateAsync(followUri); setFollowUri(undefined); }
            else { const res = await follow.mutateAsync(user.id); setFollowUri(res?.uri || 'pending'); }
        } catch (err) { console.error('Follow error', err); }
        finally { setBusy(false); }
    };
    const counted = user.followers || user.following || user.postsCount;
    return (
        <div data-search-result="user" onClick={onOpen} className={card}>
            <img src={user.avatarUrl} alt="" className={`${PIC} rounded-full object-cover border border-black/40 bg-zinc-900`} />
            <div className="flex-1 min-w-0 flex flex-col justify-center">
                <div className="flex items-center gap-2 h-4">
                    <span className="flex-1 min-w-0 truncate text-[12px] font-bold">{user.displayName}</span>
                    <button onClick={toggle} disabled={busy} data-follow
                        className={`h-[21px] px-3 rounded-full text-[9.5px] font-bold flex items-center flex-shrink-0 active:scale-95 ${followUri ? 'bg-white/10 border border-white/10 text-zinc-300' : 'bg-white text-black'}`}>
                        {followUri ? 'Following' : 'Follow'}
                    </button>
                </div>
                <div className="truncate text-[10.5px] leading-[14px] text-zinc-500">@{user.handle}
                    {user.viewer?.followedBy && <span data-follows-you className="ml-1 text-[8.5px] font-bold text-zinc-300 bg-white/10 rounded px-1 py-px">Follows you</span>}</div>
                <div className="truncate text-[9.5px] leading-[14px] text-zinc-500">
                    {counted ? <>{num(user.postsCount, 'posts')} · {num(user.followers, 'followers')} · {num(user.following, 'following')}</> : ' '}
                </div>
            </div>
        </div>
    );
};

/** A feed: picture · name · description · by @creator · likes; ⓘ and Save as in the Feeds tab, centred. */
export const FeedResult: React.FC<{ feed: any; saved: boolean; onOpen: () => void; onInfo?: (f: any) => void; onToggleSave?: (uri: string) => void }> = ({ feed, saved, onOpen, onInfo, onToggleSave }) => {
    const [busy, setBusy] = useState(false);
    const save = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (busy || !onToggleSave) return;
        setBusy(true);
        try { await onToggleSave(feed.uri); } finally { setBusy(false); }
    };
    return (
        <div data-search-result="feed" onClick={onOpen} className={card}>
            {feed.avatar
                ? <img src={feed.avatar} alt="" className={`${PIC} rounded-xl object-cover`} />
                : <span className={`${PIC} rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-zinc-500`}><Icons.Rss size={18} /></span>}
            <div className="flex-1 min-w-0 flex flex-col justify-center">
                <div className="truncate text-[12px] font-bold h-4 leading-4">{feed.name}</div>
                <div className="truncate text-[10.5px] leading-[14px] text-zinc-400">{feed.description || ' '}</div>
                <div className="truncate text-[9.5px] leading-[14px] text-zinc-500">by @{feed.creatorHandle}{feed.subscribers ? <> · {num(Number(feed.subscribers), 'likes')}</> : null}</div>
            </div>
            <button aria-label="Feed info" onClick={(e) => { e.stopPropagation(); onInfo?.(feed); }} className="p-2 text-zinc-500 active:scale-95 flex-shrink-0"><Icons.Info size={18} /></button>
            <button aria-label={saved ? 'Remove feed' : 'Save feed'} aria-pressed={saved} onClick={save} disabled={busy}
                className={`w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 border active:scale-95 ${saved ? 'bg-blue-600 text-white border-blue-500' : 'bg-white/5 text-gray-400 border-white/5'}`}>
                {busy ? <Icons.Loader2 size={16} className="animate-spin" /> : <Icons.Bookmark size={18} className={saved ? 'fill-white' : ''} />}
            </button>
        </div>
    );
};

/** A post: its still picture (▶ for a video, 1/n for several photos; a text icon for text only) · @handle + day · text. */
/** Taps on a post's @mentions and #tags (links open in the browser). */
export type TextLinks = { onHandle?: (handle: string) => void; onTag?: (tag: string) => void };

export const PostResult: React.FC<{ post: Post; onOpen: () => void; blurred?: boolean } & TextLinks> = ({ post, onOpen, blurred, onHandle, onTag }) => {
    const [broken, setBroken] = useState(false);
    const pic = post.thumbUrl || post.imageUrl;
    const count = post.images?.length ?? 0;
    return (
        <div data-search-result="post" onClick={onOpen} className={card}>
            {pic && !broken ? (
                <span className={`${PIC} relative rounded-lg overflow-hidden bg-zinc-900`}>
                    <img src={pic} alt="" onError={() => setBroken(true)} className={`w-full h-full object-cover ${blurred ? 'blur-md scale-110' : ''}`} />
                    {post.videoUrl && <span className="absolute inset-0 flex items-center justify-center"><span className="w-5 h-5 rounded-full bg-black/55 flex items-center justify-center"><Icons.Play size={9} className="fill-white text-white" /></span></span>}
                    {!post.videoUrl && count > 1 && <span className="absolute top-0.5 right-0.5 text-[7.5px] font-black bg-black/60 rounded px-1">1/{count}</span>}
                </span>
            ) : (
                <span data-text-only className={`${PIC} rounded-lg bg-white/[0.06] border border-white/10 flex items-center justify-center text-zinc-500`}><Icons.TextAlignStart size={18} /></span>
            )}
            <div className="flex-1 min-w-0 flex flex-col justify-center">
                <div className="flex items-center gap-2 h-4">
                    <span className="flex-1 min-w-0 truncate text-[11px] font-bold text-zinc-300">@{post.author.handle}</span>
                    <span data-post-date className="text-[9.5px] text-zinc-500 font-semibold flex-shrink-0">{dayAndAgo(post.createdAt)}</span>
                </div>
                <div className="text-[11px] leading-[14px] text-zinc-200 line-clamp-2 break-words">{post.text ? linkifyText(post.text, onHandle, post.facets, onTag) : ' '}</div>
            </div>
        </div>
    );
};

/** A post in the gallery grid: a 3:4 tile (▶ a video, 1/n several photos, the text for a text-only post). */
export const PostTile: React.FC<{ post: Post; onOpen: () => void; blurred?: boolean }> = ({ post, onOpen, blurred }) => {
    const [broken, setBroken] = useState(false);
    const pic = post.thumbUrl || post.imageUrl;
    const count = post.images?.length ?? 0;
    return (
        <div data-search-tile onClick={onOpen} className="relative aspect-[3/4] rounded-lg overflow-hidden border border-white/5 bg-zinc-900 cursor-pointer active:scale-[0.98] transition-transform">
            {pic && !broken ? (
                <>
                    <img src={pic} alt="" onError={() => setBroken(true)} className={`w-full h-full object-cover ${blurred ? 'blur-md scale-110' : ''}`} />
                    {post.videoUrl && <span className="absolute top-1.5 right-1.5 p-1 rounded bg-black/50 border border-white/10"><Icons.Play size={10} className="fill-white text-white" /></span>}
                    {!post.videoUrl && count > 1 && <span className="absolute top-1.5 right-1.5 text-[8px] font-black bg-black/60 rounded px-1 py-0.5">1/{count}</span>}
                </>
            ) : <TextPostThumbnail text={post.text || ''} className="absolute inset-0" />}
            {/* Who and when, over a shade at the bottom. */}
            <div className="absolute inset-x-0 bottom-0 pt-6 pb-1.5 px-1.5 bg-gradient-to-t from-black/85 via-black/50 to-transparent pointer-events-none">
                <div data-tile-author className="truncate text-[10px] font-bold leading-[13px]">@{post.author.handle}</div>
                <div data-tile-date className="truncate text-[9px] text-white/70 font-semibold leading-[12px]">{dayAndAgo(post.createdAt)}</div>
            </div>
        </div>
    );
};

/**
 * "All": the best matching person and feed first, then the posts with another person or feed every
 * three posts; what's left of them after the posts goes at the end.
 */
export const mixResults = (users: User[], posts: Post[], feeds: any[]): SearchResult[] => {
    const u = users.slice(0, 6).map((user) => ({ kind: 'user' as const, user }));
    const f = feeds.slice(0, 4).map((feed) => ({ kind: 'feed' as const, feed }));
    const out: SearchResult[] = [];
    if (u[0]) out.push(u.shift()!);
    if (f[0]) out.push(f.shift()!);
    const extras: SearchResult[] = [];
    while (u.length || f.length) { if (u.length) extras.push(u.shift()!); if (f.length) extras.push(f.shift()!); }
    posts.forEach((post, i) => {
        out.push({ kind: 'post', post });
        if (i % 3 === 2 && extras.length) out.push(extras.shift()!);
    });
    return [...out, ...extras];
};

/** The filters at the bottom; Top / Latest next to them when posts are shown. */
export const SearchFilters: React.FC<{
    filter: SearchFilter; onFilter: (f: SearchFilter) => void; sort: SearchSort; onSort: (s: SearchSort) => void; view: PostsView; onView: (v: PostsView) => void;
}> = ({ filter, onFilter, sort, onSort, view, onView }) => (
    <div data-search-filters className="absolute bottom-3 inset-x-0 flex justify-center gap-1.5 z-30 pointer-events-none">
        <div role="radiogroup" aria-label="Show" className="pointer-events-auto h-[40px] rounded-full bg-black/60 backdrop-blur-xl border border-white/15 flex items-center p-1 gap-0.5 shadow-2xl">
            {(['ALL', 'USERS', 'POSTS', 'FEEDS'] as const).map((f) => (
                <button key={f} role="radio" aria-checked={filter === f} onClick={() => onFilter(f)}
                    className={`h-full px-3 rounded-full flex items-center text-[11px] font-bold transition-colors ${filter === f ? 'bg-white text-black' : 'text-white/60'}`}>
                    {f === 'ALL' ? 'All' : f === 'USERS' ? 'Users' : f === 'POSTS' ? 'Posts' : 'Feeds'}
                </button>
            ))}
        </div>
        {(filter === 'ALL' || filter === 'POSTS') && (
            <button data-search-sort aria-label={`Order: ${sort === 'top' ? 'Top' : 'Latest'}`} onClick={() => onSort(sort === 'top' ? 'latest' : 'top')}
                className="pointer-events-auto h-[40px] rounded-full bg-black/60 backdrop-blur-xl border border-white/15 flex items-center px-3 gap-1 text-[11px] font-bold shadow-2xl">
                <Icons.ArrowDownUp size={12} />{sort === 'top' ? 'Top' : 'Latest'}
            </button>
        )}
        {filter === 'POSTS' && (
            // Shows the view it switches to.
            <button data-search-view aria-label={view === 'cards' ? 'Show as grid' : 'Show as list'} onClick={() => onView(view === 'cards' ? 'grid' : 'cards')}
                className="pointer-events-auto w-[40px] h-[40px] rounded-full bg-black/60 backdrop-blur-xl border border-white/15 flex items-center justify-center shadow-2xl flex-shrink-0">
                {view === 'cards' ? <Icons.LayoutGrid size={16} /> : <Icons.Rows3 size={16} />}
            </button>
        )}
    </div>
);
