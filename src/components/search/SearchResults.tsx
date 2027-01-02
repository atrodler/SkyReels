import { LiveTile } from '../desktop/LiveTile';
import { askToSignIn } from '../../services/signIn';
import { useTileReveal } from '../../hooks/useTileReveal';
import { isAutomated, tickOf, type Tick } from '../../utils/verification';
import { avatarOr } from '../../utils/defaultAvatar';
import React, { useEffect, useState } from 'react';
import { followLabel } from '../../utils/followLabel';
import { Post, User } from '../../types';
import { Icons, linkifyText, type IconName } from '../../constants';
import { AuthorPaperText } from '../shared/TextPostThumbnail';
import UserHandle from '../shared/UserHandle';
import { useFollowToggle } from '../../hooks/useFollowToggle';
import { compactNumber, dayAndAgo } from '../../services/mappers';
import { searchFeeds, searchUsersTypeahead, type FeedCard } from '../../services/atp';
import {
    addSearchHistory, clearSearchHistory, getSearchHistory, onSearchHistoryChange, removeSearchHistory, type SearchHistoryEntry,
} from '../../services/searchHistory';
import { accountLocal } from '../../utils/accountStorage';

/*
 * The search page (owner 2026-12-09, docs/history/design/search/options-2.png and options-4.png "D1"):
 * before searching only the history; while typing live suggestions; the results mixed in one list of
 * separate cards (60 px, at most 3 lines), filters All · Users · Posts · Feeds + Top / Latest at the bottom.
 */

export type SearchFilter = 'ALL' | 'USERS' | 'POSTS' | 'FEEDS';
export type SearchSort = 'top' | 'latest';
/** Users and Feeds: as Bluesky finds them, or the most followed / most liked first (owner 2027-01-01). */
export type FoundSort = 'relevance' | 'top';
/** How Posts shows: cards, or the 3-column gallery grid (owner 2026-12-09, round 5 "V1"). Remembered. */
export type PostsView = 'cards' | 'grid';
const VIEW_KEY = 'SKYREELS_SEARCH_POSTS_VIEW';
export const loadPostsView = (): PostsView => { try { return accountLocal.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'cards'; } catch { return 'cards'; } };
export const savePostsView = (v: PostsView) => { try { accountLocal.setItem(VIEW_KEY, v); } catch { /* storage blocked */ } };
export type SearchResult = { kind: 'user'; user: User } | { kind: 'post'; post: Post } | { kind: 'feed'; feed: FeedCard };

// Round 7 "A" (owner 2026-12-10, docs/history/design/search/options-7.png): the Feeds tab card's frame and spacing,
// bigger titles, the app's username pill (UserHandle) for every @handle.
const card = 'flex items-center gap-3 p-2.5 rounded-xl bg-white/5 border border-white/10 cursor-pointer active:scale-[0.99] transition-transform';
const PIC = 'w-10 h-10 flex-shrink-0';
const TITLE = 'truncate text-[13.5px] font-bold leading-tight text-white';
/** The app's username pill, small (20 px). */
const Handle: React.FC<{ handle: string; did: string | undefined; tick?: Tick; isBot?: boolean }> = ({ handle, did, tick, isBot }) => <span className="flex min-w-0 max-w-full"><UserHandle handle={handle} did={did} tick={tick} isBot={isBot} size="sm" /></span>;
const row = 'flex items-center gap-3 px-3 min-h-[48px] py-1.5';
const box = 'rounded-xl bg-white/5 border border-white/10 overflow-hidden divide-y divide-white/5';
const cap = 'text-[10px] font-black text-white/35 uppercase tracking-[0.18em]';
const RowIcon: React.FC<{ name: IconName }> = ({ name }) => {
    const Icon = Icons[name];
    return <span className="w-[30px] flex justify-center text-zinc-500 flex-shrink-0"><Icon size={16} /></span>;
};

/** A small round photo; an empty grey circle when there's none. */
const Face: React.FC<{ src?: string; size: number }> = ({ src, size }) =>
    <img src={avatarOr(src)} alt="" className="rounded-full object-cover flex-shrink-0 bg-zinc-800" style={{ width: size, height: size }} />;
const pillLight = 'bg-white/[0.07] border border-white/10';
const pillDark = 'bg-black/55 backdrop-blur-md border border-white/10';
/** Who: photo + (name) + @handle, as a small pill (round 6, owner 2026-12-09). */
const AuthorPill: React.FC<{ avatar?: string; name?: string; handle: string; dark?: boolean; tiny?: boolean }> = ({ avatar, name, handle, dark, tiny }) => (
    <span className={`inline-flex items-center gap-1 max-w-full min-w-0 rounded-full pl-[2px] ${tiny ? 'h-[15px] pr-1' : 'h-[18px] pr-1.5'} ${dark ? pillDark : pillLight}`}>
        <Face src={avatar} size={tiny ? 11 : 14} />
        {name && <span className="truncate flex-shrink text-[9.5px] font-bold text-white">{name}</span>}
        <span className={`truncate ${name ? 'flex-shrink-[2] text-[8.5px] text-blue-400 font-semibold' : tiny ? 'text-[7.5px] tracking-[-0.01em] text-white/90 font-bold' : 'text-[8.5px] text-blue-400 font-bold'}`}>@{handle}</span>
    </span>
);

/** The part of `text` that matches `query`, in blue. */
const Highlight: React.FC<{ text: string; query: string }> = ({ text, query }) => {
    const q = query.trim().replace(/^[#@]/, '');
    const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (i < 0) return <>{text}</>;
    return <>{text.slice(0, i)}<span className="text-blue-300">{text.slice(i, i + q.length)}</span>{text.slice(i + q.length)}</>;
};

const useSearchHistory = () => {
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
        <div className="px-3 pt-3 pb-28 space-y-2">
            <div className="flex justify-between items-center px-1">
                <span className={cap}>Recent searches</span>
                <button onClick={clearSearchHistory} className="text-[10px] font-bold text-blue-400 py-1">Clear all</button>
            </div>
            <div className={box}>
                {history.map((e) => (
                    <div key={e.kind === 'user' ? e.did : `${e.kind}:${e.q}`} data-history-entry={e.kind} role="button"
                        onClick={() => e.kind === 'user' ? onOpenUser(e.did) : onSearch(e.q)}
                        className={`${row} cursor-pointer active:bg-white/5`}>
                        {e.kind === 'user' ? (
                            <>
                                <span className="w-[30px] flex justify-center flex-shrink-0"><Face src={e.avatar} size={34} /></span>
                                <div className="flex-1 min-w-0 flex flex-col gap-1 py-0.5">
                                    <div className="text-[14px] font-bold leading-tight truncate">{e.name || e.handle}</div>
                                    {/* No tick or robot: this is what was saved then. */}
                                    <Handle handle={e.handle} did={e.did} />
                                </div>
                            </>
                        ) : e.kind === 'tag' ? (
                            <>
                                <RowIcon name="Hash" />
                                <span className="flex-1 min-w-0 flex"><span className="inline-flex items-center h-5 max-w-full rounded-full bg-blue-500/15 text-blue-300 px-2 text-[12px] font-bold"><span className="truncate">{e.q.startsWith('#') ? e.q : `#${e.q}`}</span></span></span>
                            </>
                        ) : (
                            <>
                                <RowIcon name="History" />
                                <span className="flex-1 min-w-0 truncate text-[13px] font-semibold text-zinc-200">{e.q}</span>
                            </>
                        )}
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
    onUserClick: (user: User) => void;
    onOpenFeed: (feed: FeedCard) => void;
}> = ({ query, onSearch, onUserClick, onOpenFeed }) => {
    const history = useSearchHistory();
    const [people, setPeople] = useState<User[]>([]);
    const [feeds, setFeeds] = useState<FeedCard[]>([]);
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
                        <div key={u.id} data-suggested-user role="button" onClick={() => onUserClick(u)} className={`${row} cursor-pointer active:bg-white/5`}>
                            <RowIcon name="User" />
                            <div className="flex-1 min-w-0">
                                <div className="text-[13px] font-bold leading-tight truncate"><Highlight text={u.displayName} query={q} /></div>
                                <div className="text-[10.5px] text-zinc-500 truncate"><span className="text-blue-400">@<Highlight text={u.handle} query={q} /></span>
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
                                <div className="text-[10.5px] text-zinc-500 truncate">by <span className="text-blue-400">@{f.creatorHandle}</span></div>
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
    const { followUri, busy, toggle } = useFollowToggle(user);
    const counted = user.followers || user.following || user.postsCount;
    return (
        <div data-search-result="user" onClick={onOpen} className={card}>
            <img src={user.avatarUrl} alt="" className={`${PIC} rounded-full object-cover border border-black/40 bg-zinc-900`} />
            <div className="flex-1 min-w-0 flex flex-col gap-[3px]">
                {/* "Follows you" next to the name: beside the bigger pill there's no room (round 7). */}
                <div className="flex items-center gap-1.5 min-w-0">
                    <span className={`min-w-0 ${TITLE}`}>{user.displayName || user.handle}</span>
                    {user.viewer?.followedBy && <span data-follows-you className="flex-shrink-0 inline-flex items-center h-[18px] rounded-full px-1.5 text-[9px] font-bold text-sky-300 bg-sky-400/15">Follows you</span>}
                </div>
                <Handle handle={user.handle} did={user.id} tick={tickOf(user)} isBot={isAutomated(user.id, user)} />
                <div className="truncate text-[10px] leading-[13px] text-zinc-500">
                    {counted ? <>{num(user.postsCount, 'posts')} · {num(user.followers, 'followers')} · {num(user.following, 'following')}</> : '\u00a0'}
                </div>
            </div>
            {/* Centred on the right (owner 2026-12-09). */}
            <button onClick={toggle} disabled={busy} data-follow
                className={`h-7 rounded-full text-[11px] font-bold flex items-center flex-shrink-0 active:scale-95 ${followUri ? 'px-3.5 bg-white/10 border border-white/10 text-zinc-300' : 'px-4 bg-white text-black'}`}>
                {followLabel(!!followUri, user)}
            </button>
        </div>
    );
};

/** A feed: picture · name · description · by @creator · likes; ⓘ and Save as in the Feeds tab, centred. */
export const FeedResult: React.FC<{ feed: FeedCard; saved: boolean; onOpen: () => void; onInfo?: (f: FeedCard) => void; onToggleSave?: (uri: string) => void }> = ({ feed, saved, onOpen, onInfo, onToggleSave }) => {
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
            <div className="flex-1 min-w-0 flex flex-col gap-[3px]">
                <div className={TITLE}>{feed.name}</div>
                {feed.description && <div className="truncate text-[10.5px] leading-tight text-zinc-400">{feed.description}</div>}
                <div className="flex items-center gap-1.5 min-w-0 text-[10px] text-zinc-500">
                    <span className="flex-shrink-0">by</span>
                    {feed.creatorHandle ? <Handle handle={feed.creatorHandle} did={feed.creatorDid} tick={feed.creatorTick} isBot={feed.creatorIsBot} /> : null}
                    {feed.subscribers ? <span className="flex-shrink-0 whitespace-nowrap">· {num(Number(feed.subscribers), 'likes')}</span> : null}
                </div>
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
export type TextLinks = { onHandleClick?: (handle: string) => void; onTagClick?: (tag: string, author?: User) => void };

export const PostResult: React.FC<{ post: Post; onOpen: () => void; blurred?: boolean } & TextLinks> = ({ post, onOpen, blurred, onHandleClick, onTagClick }) => {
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
            {/* From the top, also with little text: who and when always on the first line (owner 2026-12-09). */}
            <div data-post-body className="flex-1 min-w-0 self-stretch flex flex-col justify-start gap-[3px]">
                {/* The author's name is the title, the username pill under it (round 7). */}
                <div data-post-author className="flex items-center gap-2 min-w-0">
                    <Face src={post.author.avatarUrl} size={18} />
                    <span data-post-name className={`flex-1 min-w-0 ${TITLE}`}>{post.author.displayName || post.author.handle}</span>
                    <span data-post-date className="text-[10px] text-zinc-500 font-semibold flex-shrink-0">{dayAndAgo(post.createdAt)}</span>
                </div>
                <Handle handle={post.author.handle} did={post.author.id} tick={tickOf(post.author)} isBot={isAutomated(post.author.id, post.author)} />
                <div data-post-text className="text-[11.5px] leading-[15px] text-zinc-300 line-clamp-2 break-words">{post.text ? linkifyText(post.text, onHandleClick, post.facets, onTagClick && ((tag) => onTagClick(tag, post.author))) : '\u00a0'}</div>
            </div>
        </div>
    );
};

/**
 * A post in the gallery grid (round 6 "A", owner 2026-12-09): a 3:4 tile with its kind top left (▶ video,
 * a photo, 1/n photos, text), its date top right and the author's photo + full @handle at the bottom,
 * all small and close to the edges so the picture shows.
 */
const Chip: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
    <span className={`inline-flex items-center gap-0.5 h-[15px] rounded-full px-1 text-[7.5px] font-bold text-white whitespace-nowrap ${pillDark} ${className}`}>{children}</span>
);
export const PostTile: React.FC<{ post: Post; onOpen: () => void; blurred?: boolean }> = ({ post, onOpen, blurred }) => {
    const ref = useTileReveal<HTMLDivElement>(post.uri);
    const [broken, setBroken] = useState(false);
    const pic = post.thumbUrl || post.imageUrl;
    const count = post.images?.length ?? 0;
    const showPic = !!pic && !broken;
    const kind = post.videoUrl ? 'video' : !showPic ? 'text' : count > 1 ? 'photos' : 'photo';
    return (
        <div ref={ref} data-search-tile onClick={onOpen} className="relative desk-tile aspect-[3/4] rounded-lg overflow-hidden border border-white/5 bg-zinc-900 cursor-pointer active:scale-[0.98] transition-transform">
            {showPic
                ? <img src={pic} data-tile-photo alt="" onError={() => setBroken(true)} className={`w-full h-full object-cover ${blurred ? 'blur-md scale-110' : ''}`} />
                : <AuthorPaperText text={post.text || ''} author={post.author} under />}
            {showPic && <span className="absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-black/35 to-transparent pointer-events-none" />}
            {showPic && <span className="absolute inset-x-0 bottom-0 h-7 bg-gradient-to-t from-black/45 to-transparent pointer-events-none" />}
            <LiveTile post={post} words={showPic} />
            <span data-tile-kind={kind} className="absolute top-[3px] left-[3px] flex pointer-events-none">
                <Chip>
                    {kind === 'video' ? <Icons.Play size={7} strokeWidth={3} className="fill-white" />
                        : kind === 'text' ? <Icons.TextAlignStart size={8} strokeWidth={2.5} />
                        : kind === 'photos' ? <><Icons.Copy size={8} strokeWidth={2.75} />{count}</>
                        : <Icons.Image size={8} strokeWidth={2.5} />}
                </Chip>
            </span>
            <span data-play-sign className="absolute top-[3px] right-[3px] max-w-[calc(100%-30px)] flex pointer-events-none"><Chip className="min-w-0"><span data-tile-date className="truncate">{dayAndAgo(post.createdAt)}</span></Chip></span>
            <span data-tile-author className="absolute bottom-[3px] left-[3px] right-[3px] flex pointer-events-none">
                <AuthorPill avatar={post.author.avatarUrl} handle={post.author.handle} dark tiny />
            </span>
        </div>
    );
};

/**
 * "All": the best matching person and feed first, then the posts with another person or feed every
 * three posts; what's left of them after the posts goes at the end.
 */
export const mixResults = (users: User[], posts: Post[], feeds: FeedCard[]): SearchResult[] => {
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

/**
 * The filters at the bottom, always centred, in the style of Explore's topic bar (owner 2026-12-09):
 * icons, the chosen one white with its name, which opens and closes smoothly as the choice moves.
 * On their left the order: Top / Latest in Posts, Relevance / Followers in Users, Relevance / Top (likes) in Feeds.
 * The list / grid switch on their right, in Posts only (in All the order
 * would mix people and feeds, owner 2026-12-09); swipes move between the filters too.
 */
/** In place of the posts found, without an account (docs/specs/signed-out.md). */
export const PostsNeedAccount: React.FC = () => (
    <div data-posts-need-account className="p-5 rounded-[20px] bg-white/5 border border-white/10 flex flex-col items-center text-center">
        <Icons.Search size={22} className="text-zinc-400" />
        <div className="text-[14.5px] font-extrabold mt-2.5">Posts need an account</div>
        <div className="text-[12px] text-zinc-400 mt-1 mb-3.5">Bluesky only searches posts for people signed in.</div>
        <button onClick={() => askToSignIn('search')} className="h-[38px] px-5 rounded-full bg-white text-black text-[13px] font-extrabold active:scale-95 transition-transform">Sign in</button>
    </div>
);

export const SEARCH_FILTERS = [
    { value: 'ALL', label: 'All', icon: 'Layers' },
    { value: 'USERS', label: 'Users', icon: 'Users' },
    { value: 'POSTS', label: 'Posts', icon: 'GalleryVerticalEnd' },
    { value: 'FEEDS', label: 'Feeds', icon: 'Rss' },
] as const;
const glass = 'pointer-events-auto h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.45)] flex items-center flex-shrink-0';
const EASE = 'cubic-bezier(0.32,0.72,0,1)';
const foundSortName = (filter: SearchFilter, sort: FoundSort) => (sort === 'relevance' ? 'Relevance' : filter === 'USERS' ? 'Followers' : 'Top');
export const SearchFilters: React.FC<{
    filter: SearchFilter; onFilter: (f: SearchFilter) => void; sort: SearchSort; onSort: (s: SearchSort) => void; foundSort: FoundSort; onFoundSort: (s: FoundSort) => void; view: PostsView; onView: (v: PostsView) => void;
}> = ({ filter, onFilter, sort, onSort, foundSort, onFoundSort, view, onView }) => (
    <div data-search-filters className="absolute bottom-3 inset-x-0 px-2 grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 z-30 pointer-events-none">
        <div className="flex justify-end min-w-0">
            {filter === 'POSTS' && (
                <button data-search-sort aria-label={`Order: ${sort === 'top' ? 'Top' : 'Latest'}`} onClick={() => onSort(sort === 'top' ? 'latest' : 'top')}
                    className={`${glass} px-3 gap-1 text-[12px] font-bold text-gray-200 active:scale-95`}>
                    <Icons.ArrowDownUp size={13} strokeWidth={2.25} />{sort === 'top' ? 'Top' : 'Latest'}
                </button>
            )}
            {(filter === 'USERS' || filter === 'FEEDS') && (
                // Longer words than Top / Latest: on a narrow phone they go without the arrows, so the filters stay centred.
                <button data-search-sort aria-label={`Order: ${foundSortName(filter, foundSort)}`} onClick={() => onFoundSort(foundSort === 'top' ? 'relevance' : 'top')}
                    className={`${glass} px-2 min-[430px]:px-3 gap-1 text-[11px] min-[430px]:text-[12px] font-bold text-gray-200 active:scale-95`}>
                    <Icons.ArrowDownUp size={13} strokeWidth={2.25} className="hidden min-[430px]:block" />{foundSortName(filter, foundSort)}
                </button>
            )}
        </div>
        <div role="radiogroup" aria-label="Show" className={`${glass} px-1`}>
            {SEARCH_FILTERS.map((f) => {
                const on = filter === f.value;
                const Icon = Icons[f.icon];
                return (
                    <button key={f.value} role="radio" aria-checked={on} aria-label={f.label} onClick={() => onFilter(f.value)}
                        style={{ transition: `background-color 250ms ${EASE}, color 250ms ${EASE}, padding 300ms ${EASE}` }}
                        className={`h-[32px] min-w-[34px] rounded-full flex items-center justify-center text-[12px] font-bold active:scale-95 ${on ? 'bg-white text-black px-3' : 'text-gray-300 px-[9.5px]'}`}>
                        <Icon size={on ? 13 : 15} strokeWidth={2.25} className="flex-shrink-0" />
                        {/* The name opens on the chosen filter and closes on the one left. */}
                        <span aria-hidden="true" style={{ transition: `max-width 300ms ${EASE}, opacity 200ms ${EASE}, margin 300ms ${EASE}` }}
                            className={`overflow-hidden whitespace-nowrap ${on ? 'max-w-[48px] opacity-100 ml-1.5' : 'max-w-0 opacity-0 ml-0'}`}>{f.label}</span>
                    </button>
                );
            })}
        </div>
        <div className="flex justify-start min-w-0">
            {filter === 'POSTS' && (
                // Shows the view it switches to.
                <button data-search-view aria-label={view === 'cards' ? 'Show as grid' : 'Show as list'} onClick={() => onView(view === 'cards' ? 'grid' : 'cards')}
                    className={`${glass} w-[42px] justify-center text-gray-200 active:scale-95`}>
                    {view === 'cards' ? <Icons.LayoutGrid size={16} /> : <Icons.Rows3 size={16} />}
                </button>
            )}
        </div>
    </div>
);
