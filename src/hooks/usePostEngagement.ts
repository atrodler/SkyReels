import { useState, useLayoutEffect, useId, useRef } from 'react';
import { Post } from '../types';
import { useToggleLike, useToggleRepost } from './useMarks';
import { useBackOverlay } from './useBackState';
import { hapticLight } from '../services/capacitor';
import { requireAccount } from '../services/signIn';

/**
 * A post's like and repost: shown at once (optimistic), undone if Bluesky refuses (useMarks). Reposting asks first
 * ("Repost or Quote", a back step). Reset to the post's own values whenever another post is shown.
 */
export function usePostEngagement(activePost: Post | null | undefined, onQuoteClick?: (post: Post) => void) {
    const toggleLike = useToggleLike();
    const toggleRepost = useToggleRepost();
    /** The post on screen now: an answer for the one before doesn't touch it. */
    const shown = useRef(activePost?.uri);

    const [liked, setLiked] = useState(activePost?.isLiked || false);
    const [likesCount, setLikesCount] = useState(activePost?.likesCount || 0);
    const [likeUri, setLikeUri] = useState(activePost?.likeUri);

    const [reposted, setReposted] = useState(activePost?.isReposted || false);
    const [repostsCount, setRepostsCount] = useState(activePost?.sharesCount || 0);
    const [repostUri, setRepostUri] = useState(activePost?.repostUri);

    const [showRepostConfirmation, setShowRepostConfirmation] = useState(false);
    // The same post can be mounted more than once (feed, profile, search).
    const repostBackId = `repost:${useId()}`;
    useBackOverlay(repostBackId, showRepostConfirmation, setShowRepostConfirmation, { transient: true });

    // Before the post is painted, like the rest of the post's reset (FeedItem).
    useLayoutEffect(() => {
        shown.current = activePost?.uri;
        if (!activePost) return;
        setLiked(activePost.isLiked);
        setLikesCount(activePost.likesCount);
        setLikeUri(activePost.likeUri);
        setReposted(activePost.isReposted!);
        setRepostsCount(activePost.sharesCount);
        setRepostUri(activePost.repostUri);
    }, [activePost?.id]);

    const markLike = async (on: boolean) => {
        if (!activePost) return;
        const others = likesCount - +liked;
        const show = (isOn: boolean, uri?: string) => { setLiked(isOn); setLikesCount(others + +isOn); setLikeUri(uri); };
        show(on, on ? undefined : likeUri);
        const now = await toggleLike(activePost, { on: liked, uri: likeUri }, on);
        if (shown.current === activePost.uri) show(now.on, now.uri);
    };
    const markRepost = async (on: boolean) => {
        if (!activePost) return;
        const others = repostsCount - +reposted;
        const show = (isOn: boolean, uri?: string) => { setReposted(isOn); setRepostsCount(others + +isOn); setRepostUri(uri); };
        show(on, on ? undefined : repostUri);
        const now = await toggleRepost(activePost, { on: reposted, uri: repostUri }, on);
        if (shown.current === activePost.uri) show(now.on, now.uri);
    };

    const handleToggleLike = () => {
        if (!activePost || !requireAccount('like', { post: activePost })) return;
        hapticLight();
        void markLike(!liked);
    };

    /** A double tap only likes (never unlikes); the heart shows either way (FeedItem). */
    const likeOnDoubleTap = () => { if (!liked && requireAccount('like', { post: activePost })) void markLike(true); };

    const handleToggleRepost = () => {
        if (!activePost || !requireAccount('repost', { post: activePost })) return;
        if (reposted) void markRepost(false);
        else setShowRepostConfirmation(true);
    };

    const confirmRepost = () => {
        setShowRepostConfirmation(false);
        void markRepost(true);
    };

    const handleQuote = () => {
        if (!activePost) return;
        setShowRepostConfirmation(false);
        onQuoteClick?.(activePost);
    };

    return {
        liked, likesCount, reposted, repostsCount,
        handleToggleLike, likeOnDoubleTap, handleToggleRepost, confirmRepost, handleQuote,
        showRepostConfirmation, closeRepostConfirmation: () => setShowRepostConfirmation(false),
    };
}
