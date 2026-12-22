import React, { useMemo } from 'react';
import { Icons } from '../../constants';
import type { Post, User } from '../../types';
import { useAuthorFeedQuery, useLikedByFollowsQuery } from '../../hooks/useQueries';
import { useModerationOpts } from '../../hooks/usePreferences';
import { moderateLocalPost } from '../../utils/moderation';
import { compactNumber, mapProfileToUser, type RawProfile } from '../../services/mappers';
import { useStoreSetters } from '../../store/useAppStore';
import { firstName } from '../feed/SocialPill';
import { useProfileAccent } from './ProfileGlow';
import { joinedFact, lastPostFact, ownRecentPosts, postsPerWeekFact, topPost, type Fact } from '../../utils/profileFacts';

/**
 * The box at the bottom of the profile card (owner 2026-12-22, docs/history/design/profile-card/options-5.png), in
 * place of the PDS / DID one. First row: what ties me to this person, the first that applies — people I follow who
 * follow them → their posts I liked → people I follow who liked their top recent post → that post. Someone I
 * already follow: my likes go first. Below, three facts: joined, posts per week, last post.
 * Everything comes from the profile and the page of posts the card already loads; only the third case asks
 * Bluesky for something (that post's first 100 likes).
 */

const Names: React.FC<{ people: User[]; count: number; tail?: string }> = ({ people, count, tail = '' }) => {
    const [a, b] = people.map(firstName);
    const more = count - (b ? 2 : 1);
    const bold = (name: string) => <b className="font-bold text-white">{name}</b>;
    if (more <= 0) return b ? <>{bold(a)} and {bold(b)}</> : bold(a);
    return <>{bold(a)}{b && <>, {bold(b)}</>} and {more} more{tail}</>;
};

const Faces: React.FC<{ people: User[] }> = ({ people }) => (
    <span className="flex -space-x-2 flex-shrink-0">
        {people.slice(0, 3).map((u) => <img key={u.id} src={u.avatarUrl} alt="" className="w-7 h-7 rounded-full object-cover bg-zinc-800 border-2 border-[#121212]" />)}
    </span>
);

const Tile: React.FC<{ className: string; children: React.ReactNode }> = ({ className, children }) => (
    <span className={`w-8 h-8 rounded-[10px] flex items-center justify-center flex-shrink-0 ${className}`}>{children}</span>
);

const RowText: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
    <span className="flex-1 min-w-0 block text-left">
        <span className="block text-[9px] leading-[13px] uppercase font-bold tracking-wide text-gray-500">{label}</span>
        <span className="block text-[12px] leading-[17px] text-zinc-400 truncate">{children}</span>
    </span>
);

const Thumb: React.FC<{ post: Post; accent: string; onOpen: (post: Post) => void }> = ({ post, accent, onOpen }) => {
    const pic = post.thumbUrl || post.imageUrl;
    return (
        <button
            type="button"
            data-card-post={post.uri}
            aria-label="Open post"
            onClick={() => onOpen(post)}
            className="relative w-9 h-9 rounded-[9px] overflow-hidden flex-shrink-0 border border-white/10 bg-zinc-900 active:scale-95 transition-transform"
        >
            {pic ? <img src={pic} alt="" className="w-full h-full object-cover" /> : (
                // A text post: the grid's paper with its quote mark alone (its words don't fit in 36 px).
                <span data-text-tile className="absolute inset-0 flex items-center justify-center" style={{ background: 'linear-gradient(160deg, #fbf8f1, #ece6d9)' }}>
                    <Icons.Quote size={16} strokeWidth={0} style={{ color: accent, fill: accent }} />
                </span>
            )}
            {post.videoUrl && <span className="absolute inset-0 flex items-center justify-center"><Icons.Play size={13} className="text-white fill-white drop-shadow-md" /></span>}
        </button>
    );
};

const FactCell: React.FC<{ fact?: Fact; label: string; name: string }> = ({ fact, label, name }) => (
    <div data-card-fact={name} data-warn={fact?.warn || undefined} className="flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5 px-1">
        <span className={`max-w-full text-[12.5px] leading-[17px] font-bold truncate ${fact?.warn ? 'text-amber-300' : fact ? 'text-white' : 'text-zinc-600'}`}>{fact?.value ?? '–'}</span>
        <span className="text-[8px] leading-none uppercase font-bold tracking-wide text-gray-500">{label}</span>
    </div>
);

const ROW = 'w-full h-[56px] px-3 flex items-center gap-3';

const ProfileCardFacts: React.FC<{
    user: User;
    isMe: boolean;
    onOpenFollowers: () => void;
    onOpenPost: (post: Post) => void;
    className?: string;
}> = ({ user, isMe, onOpenFollowers, onOpenPost, className = '' }) => {
    const { setPeopleRequest } = useStoreSetters();
    const opts = useModerationOpts();
    const accent = useProfileAccent(user);
    // The same query as the glow and the profile's grid.
    const { data, isPending } = useAuthorFeedQuery(user.id, 'posts_no_replies');
    const page = data?.pages?.[0];
    const own = useMemo(() => ownRecentPosts((page?.posts ?? []) as Post[]), [page]);
    // Posts that can be shown as a picture: nothing hidden or behind a warning (as in the glow).
    const shown = useMemo(() => own.filter((p) => {
        if (!opts) return !p.labels?.length;
        const m = moderateLocalPost(p, opts, { onProfile: true });
        return !m.filter && !m.warning;
    }), [own, opts]);

    // As they were when the card opened: following them from the card doesn't swap the row under the finger.
    const following = !!user.viewer?.following;
    const known = user.viewer?.knownFollowers;
    const followedBy = !isMe && known && known.count > 0 && known.followers?.length ? known : null;
    const liked = isMe ? [] : shown.filter((p) => p.isLiked);
    const top = topPost(shown);

    const kind = followedBy && !following ? 'followed' : liked.length ? 'liked' : isPending ? 'wait' : followedBy ? 'followed' : top ? 'top' : 'none';
    const likers = useLikedByFollowsQuery(top?.uri, kind === 'top');

    const joined = joinedFact(user.createdAt);
    const perWeek = postsPerWeekFact(own, !!page?.cursor);
    const lastPost = lastPostFact(own);
    // Nothing posted (or it couldn't be read): only when they joined.
    const hasPostFacts = isPending || !!lastPost;

    let row: React.ReactNode = null;
    if (kind === 'followed') {
        const people = followedBy!.followers.map((f) => mapProfileToUser(f as RawProfile));
        row = (
            <button type="button" data-card-row="followed" onClick={onOpenFollowers} className={`${ROW} active:bg-white/5 transition-colors`}>
                <Faces people={people} />
                <RowText label="Followed by"><Names people={people} count={followedBy!.count} tail=" you follow" /></RowText>
                <Icons.ChevronRight size={14} className="text-gray-600 flex-shrink-0" />
            </button>
        );
    } else if (kind === 'liked') {
        row = (
            <div data-card-row="liked" className={ROW}>
                <Tile className="bg-rose-500/15 text-rose-400"><Icons.Heart size={15} className="fill-current" /></Tile>
                <RowText label="You liked"><b className="font-bold text-white">{liked.length}</b> of their latest {own.length}</RowText>
                <span className="flex gap-1 flex-shrink-0">{liked.slice(0, 3).map((p) => <Thumb key={p.uri} post={p} accent={accent} onOpen={onOpenPost} />)}</span>
            </div>
        );
    } else if (kind === 'wait') {
        // The row keeps its place while what it says is on its way.
        row = (
            <div data-card-row="wait" aria-hidden className={ROW}>
                <span className="w-8 h-8 rounded-[10px] bg-white/5 flex-shrink-0" />
                <span className="flex-1 flex flex-col gap-1.5"><span className="h-2 w-16 rounded bg-white/5" /><span className="h-2.5 w-32 rounded bg-white/5" /></span>
            </div>
        );
    } else if (kind === 'top' && top) {
        // The post shows as soon as it is known; if people I follow turn out to have liked it, their faces and
        // names fade in over its numbers (the picture stays).
        const people = likers.data ?? [];
        const liked = people.length > 0;
        row = (
            <div data-card-row={liked ? 'liked-by' : 'top'} className={ROW}>
                <button
                    key={liked ? 'liked-by' : 'top'}
                    type="button"
                    onClick={() => liked ? setPeopleRequest({ type: 'likes', user, postUri: top.uri }) : onOpenPost(top)}
                    className={`flex-1 min-w-0 h-full flex items-center gap-3 active:opacity-70 transition-opacity ${liked ? 'animate-soft-in' : ''}`}
                >
                    {liked ? <>
                        <Faces people={people} />
                        <RowText label="Post liked by"><Names people={people} count={people.length} /></RowText>
                    </> : <>
                        <Tile className="bg-white/5 text-amber-300"><Icons.TrendingUp size={15} /></Tile>
                        <RowText label="Top recent post">
                            <b className="font-bold text-white">{compactNumber(top.likesCount)}</b> {top.likesCount === 1 ? 'like' : 'likes'}
                            {top.commentsCount > 0 && <> · <b className="font-bold text-white">{compactNumber(top.commentsCount)}</b> {top.commentsCount === 1 ? 'reply' : 'replies'}</>}
                        </RowText>
                    </>}
                </button>
                <Thumb post={top} accent={accent} onOpen={onOpenPost} />
            </div>
        );
    }

    if (!row && !joined && !hasPostFacts) return null;
    return (
        <div data-card-facts className={`bg-white/[0.03] rounded-2xl border border-white/[0.08] divide-y divide-white/[0.08] overflow-hidden ${className}`}>
            {row}
            {(joined || hasPostFacts) && (
                <div className="h-12 flex items-stretch divide-x divide-white/[0.08]">
                    <FactCell name="joined" fact={joined} label="Joined" />
                    {hasPostFacts && <FactCell name="per-week" fact={perWeek} label="Posts / week" />}
                    {hasPostFacts && <FactCell name="last-post" fact={lastPost} label="Last post" />}
                </div>
            )}
        </div>
    );
};

export default ProfileCardFacts;
