import { useState, useCallback } from 'react';
import { Post } from '../types';
import { createBookmark, deleteBookmark } from '../services/atp';
import { logger } from '../services/logger';
import { requireAccount } from '../services/signIn';

/** Saved posts (Bluesky's own bookmarks, private, shared with the official app). */
export function useBookmarks() {
    /** Saved (bookmarked) state changed in this session, by post uri; otherwise the post's own `isBookmarked`. */
    const [bookmarkedPosts, setBookmarkedPosts] = useState<Record<string, boolean>>({});
    const isPostSaved = useCallback((p: Post) => bookmarkedPosts[p.uri] ?? !!p.isBookmarked, [bookmarkedPosts]);

    /** Saves / unsaves a post. Optimistic; returns whether it worked (the post menu says so), null without an account (it asks for one). */
    const handleToggleBookmark = async (post: Post): Promise<boolean | null> => {
        if (!requireAccount('save', { post })) return null;
        const wasSaved = isPostSaved(post);
        setBookmarkedPosts(prev => ({ ...prev, [post.uri]: !wasSaved }));
        try {
            if (wasSaved) await deleteBookmark(post.uri);
            else await createBookmark(post.uri, post.cid);
            return true;
        } catch (e) {
            logger.error('Bookmark failed', e);
            setBookmarkedPosts(prev => ({ ...prev, [post.uri]: wasSaved }));
            return false;
        }
    };

    return { isPostSaved, setBookmarkedPosts, handleToggleBookmark };
}
