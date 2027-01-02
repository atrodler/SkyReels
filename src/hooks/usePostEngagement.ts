import { useState, useLayoutEffect, useId } from 'react';
import { Post } from '../types';
import { useLikeMutation, useUnlikeMutation, useRepostMutation, useDeleteRepostMutation } from './useQueries';
import { useBackOverlay } from './useBackState';
import { hapticLight } from '../services/capacitor';
import { requireAccount } from '../services/signIn';

/**
 * A post's like and repost: shown at once (optimistic), undone if Bluesky refuses. Reposting asks first
 * ("Repost or Quote", a back step). Reset to the post's own values whenever another post is shown.
 */
export function usePostEngagement(activePost: Post | null | undefined, onQuoteClick?: (post: Post) => void) {
    const likeMutation = useLikeMutation();
    const unlikeMutation = useUnlikeMutation();
    const repostMutation = useRepostMutation();
    const deleteRepostMutation = useDeleteRepostMutation();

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
        if (!activePost) return;
        setLiked(activePost.isLiked);
        setLikesCount(activePost.likesCount);
        setLikeUri(activePost.likeUri);
        setReposted(activePost.isReposted!);
        setRepostsCount(activePost.sharesCount);
        setRepostUri(activePost.repostUri);
    }, [activePost?.id]);

    const like = async () => {
        if (!activePost) return;
        setLiked(true);
        setLikesCount(prev => prev + 1);
        try {
            const res = await likeMutation.mutateAsync({ uri: activePost.uri, cid: activePost.cid });
            if (res && res.uri) setLikeUri(res.uri);
        } catch {
            setLiked(false);
            setLikesCount(prev => prev - 1);
        }
    };

    const handleToggleLike = async () => {
        if (!activePost || !requireAccount('like', { post: activePost })) return;
        hapticLight();
        const isNowLiked = !liked;
        setLiked(isNowLiked);
        setLikesCount(prev => isNowLiked ? prev + 1 : prev - 1);
        try {
            if (isNowLiked) {
                const res = await likeMutation.mutateAsync({ uri: activePost.uri, cid: activePost.cid });
                if (res && res.uri) setLikeUri(res.uri);
            } else if (likeUri) {
                await unlikeMutation.mutateAsync({ postUri: activePost.uri, likeUri });
                setLikeUri(undefined);
            }
        } catch {
            setLiked(!isNowLiked);
            setLikesCount(prev => !isNowLiked ? prev + 1 : prev - 1);
        }
    };

    /** A double tap only likes (never unlikes); the heart shows either way (FeedItem). */
    const likeOnDoubleTap = () => { if (!liked && requireAccount('like', { post: activePost })) like(); };

    const handleToggleRepost = async () => {
        if (!activePost || !requireAccount('repost', { post: activePost })) return;
        if (reposted) {
            setReposted(false);
            setRepostsCount(prev => prev - 1);
            try {
                if (repostUri) {
                    await deleteRepostMutation.mutateAsync({ postUri: activePost.uri, repostUri });
                    setRepostUri(undefined);
                }
            } catch {
                setReposted(true);
                setRepostsCount(prev => prev + 1);
            }
        } else {
            setShowRepostConfirmation(true);
        }
    };

    const confirmRepost = async () => {
        if (!activePost) return;
        setShowRepostConfirmation(false);
        setReposted(true);
        setRepostsCount(prev => prev + 1);
        try {
            const res = await repostMutation.mutateAsync({ uri: activePost.uri, cid: activePost.cid });
            if (res && res.uri) setRepostUri(res.uri);
        } catch {
            setReposted(false);
            setRepostsCount(prev => prev - 1);
        }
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
