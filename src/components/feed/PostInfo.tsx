import { isAutomated, tickOf } from '../../utils/verification';
import React, { useState, useLayoutEffect } from 'react';
import { Post, User } from '../../types';
import { Icons, linkifyText } from '../../constants';
import { usePostSocialQuery, useReadPostsAhead } from '../../hooks/useQueries';
import { prefetchProfile } from '../../services/atp';
import { usePostAi } from '../../hooks/usePostAi';
import { useStoreSetters } from '../../store/useAppStore';
import UserHandle from '../shared/UserHandle';
import { QuoteCard, QuoteTargetCard, QuoteChip } from './QuoteCard';
import { AiPill, SocialPill, ViewsPill } from './SocialPill';
import { quotesWordsOnly } from './postLayout';

/**
 * A post's bottom left: "@x reposted", the author line (with what it quotes / reposts under the name), what is
 * quoted, the words (3 lines, a tap shows them all) and the social pill. Quotes: design Q1 (docs/specs/feed.md "Quotes").
 */
export const PostInfo: React.FC<{
    post: Post;
    isActive: boolean;
    isNearActive: boolean;
    isTextOnly: boolean;
    hidden: boolean;
    bottomOffset: number;
    /** Mine and with a number from Bluesky, and I didn't turn it off. */
    showsViews: boolean;
    onUserClick?: (user: User) => void;
    onHandleClick: (handle: string) => void;
    onTagClick: (tag: string) => void;
}> = ({ post: activePost, isActive, isNearActive, isTextOnly, hidden: shouldHideOverlay, bottomOffset, showsViews, onUserClick, onHandleClick, onTagClick }) => {
    const { setViewingQuotedPost, setIsPaused, setPeopleRequest, setViewsPost, setAiAnswer } = useStoreSetters();
    const [isExpanded, setIsExpanded] = useState(false);
    // Another post (a thread's next one): its words start folded again, before it is painted.
    useLayoutEffect(() => { setIsExpanded(false); }, [activePost.id]);

    const readPostsAhead = useReadPostsAhead();
    const social = usePostSocialQuery(activePost, (isActive || !!isNearActive) && !isTextOnly);
    const ai = usePostAi(activePost, isActive);
    const openSocial = () => {
        const s = social.data;
        if (!s) return;
        setPeopleRequest(s.kind === 'liked'
            ? { type: 'likes', user: activePost.author, postUri: activePost.uri }
            : { type: 'followers', user: activePost.author });
    };

    const isRepost = !!activePost.repostedBy;
    const isQuote = !!activePost.quotedPost;
    const reposterHandle = activePost.repostedBy?.handle;
    const quotedHandle = activePost.quotedPost?.author?.handle;

    // The quoted post's picture is the big one when the quoter added none (the mapper promoted it); with the
    // quoter's own media the card shows a small one.
    const quoted = activePost.quotedPost;
    const quoteTarget = activePost.quoteTarget;
    const quoteThumb = !!activePost.quoterHasOwnMedia && !!(quoted?.videoUrl || quoted?.imageUrl);
    const wordsOnlyQuote = quotesWordsOnly(activePost);
    // A repost of a quote: "@x reposted" goes above the name, the arrow under it says what is quoted.
    const repostAbove = isRepost && (isQuote || !!quoteTarget);
    const subLine: React.ReactNode = quoted
        ? <>{quoted.author?.avatarUrl && <img src={quoted.author.avatarUrl} alt="" className="shrink-0 w-3 h-3 rounded-full object-cover" />}<span className="text-[10px] font-bold leading-none tracking-wide truncate py-0.5 -my-0.5">Quoting @{quotedHandle ?? ''}</span></>
        : quoteTarget ? <span className="text-[10px] font-bold leading-none tracking-wide">{quoteTarget.kind === 'gone' ? 'Quoting a post' : `Sharing a ${quoteTarget.kind === 'pack' ? 'starter pack' : quoteTarget.kind}`}</span>
        : isRepost ? <span className="text-[10px] font-bold leading-none tracking-wide truncate py-0.5 -my-0.5">Reposted by @{reposterHandle}</span>
        : null;
    const openQuoted = (p: Post) => { setViewingQuotedPost(p); setIsPaused(true); };

    const socialPill = social.data
        ? <SocialPill social={social.data} interactive={!shouldHideOverlay} onOpen={openSocial} />
        : social.isPending && isActive ? <div className="h-[22px] mt-2" aria-hidden="true" /> : null;

    return (
        <div className="absolute bottom-0 right-20 desk:right-3 left-[13px] flex flex-col justify-end items-start transition-all duration-300 pointer-events-none" style={{ paddingBottom: `${16 + bottomOffset}px` }}>
            {repostAbove && (
                <div data-repost-above="" className="flex items-center gap-1 mb-1.5 ml-12 pl-0.5 max-w-[calc(100%-3rem)] text-[10px] font-bold leading-none text-white/75 drop-shadow-md">
                    <Icons.Repeat2 size={11} className="shrink-0 stroke-[2.6]" /><span className="truncate py-0.5 -my-0.5">@{reposterHandle} reposted</span>
                </div>
            )}
            {/* 18 px wider than the words: a long name reaches the action buttons before it shortens (owner 2026-12-27).
                Their card is about to open: what it shows is asked for as the finger goes down (owner 2026-12-22). */}
            <div onPointerDown={() => { prefetchProfile(activePost.author.id).catch(() => {}); readPostsAhead(activePost.author.id); }} className={`flex items-center space-x-3 mb-2 max-w-[calc(100%+18px)] desk:max-w-full ${shouldHideOverlay ? 'pointer-events-none' : 'pointer-events-auto'}`}>
                <img src={activePost.author.avatarUrl} className="shrink-0 w-9 h-9 rounded-full border border-white/20 shadow-lg object-cover bg-black cursor-pointer" alt="User" onClick={(e) => { e.stopPropagation(); onUserClick?.(activePost.author); }} />
                <div onClick={(e) => { e.stopPropagation(); onUserClick?.(activePost.author); }} className="cursor-pointer flex flex-col items-start min-w-0">
                    <UserHandle overPicture handle={activePost.author.handle} did={activePost.author.id} tick={tickOf(activePost.author)} isBot={isAutomated(activePost.author.id, activePost.author)} timestamp={activePost.createdAt} />
                    {/* As wide as the words, not as the name: 141 px = this line's start and the action buttons' room. */}
                    {subLine && (
                        <div data-post-subline="" className="flex items-center gap-1 mt-0.5 ml-1 max-w-[calc(100vw-141px)] desk:max-w-full min-w-0 text-white/80 drop-shadow-md">
                            <Icons.CornerDownRight size={10} className="shrink-0 stroke-[3]" />
                            {subLine}
                        </div>
                    )}
                </div>
            </div>

            {/* What is quoted, always above the quoter's own words. */}
            {quoted && (wordsOnlyQuote
                ? <QuoteChip testId="original" avatar={quoted.author?.avatarUrl} label="Open original post" interactive={!shouldHideOverlay} onOpen={() => openQuoted(quoted)} />
                : <QuoteCard quoted={quoted} thumb={quoteThumb} live={isActive} interactive={!shouldHideOverlay} onOpen={() => openQuoted(quoted)} />)}
            {!quoted && quoteTarget && <QuoteTargetCard target={quoteTarget} interactive={!shouldHideOverlay} />}
            {/* A reposted reply: the way to the start of its thread. */}
            {isRepost && activePost.threadRoot && (
                <QuoteChip testId="thread" icon={<Icons.Reply size={12} className="stroke-[2.4]" />} label={`Reply in @${activePost.threadRoot.author?.handle?.split('.')[0] ?? ''}'s thread`} interactive={!shouldHideOverlay} onOpen={() => openQuoted(activePost.threadRoot!)} />
            )}

            <div className={`w-full text-white pr-2 ${shouldHideOverlay ? 'pointer-events-none' : 'pointer-events-auto'}`}>
                {/* A text-only post's words are in its middle now (TextPostCard), not repeated here. */}
                {!isTextOnly && <div data-post-words={isExpanded || undefined} className={`text-[12.5px] leading-normal transition-all duration-300 font-normal drop-shadow-[0_2px_4px_rgba(0,0,0,1)] ${isExpanded ? 'desk:max-h-[45cqh] desk:overflow-y-auto no-scrollbar' : 'line-clamp-3'}`} onClick={(e) => { e.stopPropagation(); setIsExpanded(!isExpanded); }}>
                    {linkifyText(activePost.text, onHandleClick, activePost.facets, onTagClick)}
                    {activePost.tags.map(tag => <span key={tag} onClick={(e) => { e.stopPropagation(); onTagClick(tag); }} className="font-medium text-white/80 ml-1.5 cursor-pointer">#{tag}</span>)}
                </div>}
            </div>
            {/* The social pill (owner 2026-12-15, docs/history/design/round-12-15/social-pill.png) in place of "Original Sound":
                its room is kept while it loads, so the name and text never jump. */}
            {!isTextOnly && !showsViews && !ai && socialPill}
            {/* My post's views and the "AI" tag beside it; a text-only post has the views alone. They come together: none moves the others. */}
            {(showsViews || ai) && (
                <div className="flex items-center gap-1.5 max-w-full">
                    {!isTextOnly && socialPill}
                    {showsViews && (isTextOnly || !social.isPending) && <ViewsPill count={activePost.viewsCount!} interactive={!shouldHideOverlay} onOpen={() => setViewsPost(activePost)} />}
                    {ai?.sign && !social.isPending && <AiPill sign={ai.sign} interactive={!shouldHideOverlay} onOpen={() => setAiAnswer(ai)} />}
                </div>
            )}
        </div>
    );
};
