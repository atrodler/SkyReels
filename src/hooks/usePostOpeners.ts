import { Post, User } from '../types';
import type { RawPost, RawPostRecord } from '../services/mappers';
import { getPostByUri, getReplyContext } from '../services/atp';
import { markNewStep } from '../services/backNavigation';
import { isDesktop } from '../utils/desktop';
import { staysBeside } from '../utils/sideMode';
import { setOpenedList } from '../utils/openedList';
import { useStoreSetters, usePlayback } from '../store/useAppStore';

const TAB_PROFILE = 3;

/**
 * Opening one post on the Profile page's viewer: from a notification (its thread behind and, for a
 * reply, the comments in front at its level) or from a profile's Replies tab. Moved out of App.tsx
 * as it was.
 */
export function usePostOpeners({ scrollToPage, onUserClick, isProfileColumn }: {
    /** Big screens: the profile is a column at the right, which stays as it is. */
    isProfileColumn: () => boolean;
    scrollToPage: (index: number, immediate?: boolean) => void;
    onUserClick: (user: User) => void;
}) {
    const {
        setIsNotificationsOpen, setIsNotifDetailsOpen, setIsPaused, setIsUserPaused, setProfileUser,
        setProfileSelectedPost, setSelectedPost, setCommentFocus, setCommentDrawerOpen
    } = useStoreSetters();
    const { isUserPaused } = usePlayback();

    // Closing the panel together with what opens keeps it in the back history: back returns to it.
    // As a column of a big screen it stays.
    const closeNotificationsPanel = () => { if (!staysBeside('notifications')) setIsNotificationsOpen(false); setIsNotifDetailsOpen(false); if (!isUserPaused) setIsPaused(false); };

    /** A post opened on its own (profile grid, search, Library, a notification) starts playing, like a feed's
     *  post: the video autoplays instead of waiting paused for a tap (owner 2026-12-17). */
    const playOpenedPost = () => { setIsPaused(false); setIsUserPaused(false); };

    /** The comments drawer in front of the post just opened, at a reply's level. Its own back step:
     *  back closes the comments, then the post. */
    const openCommentsAt = (root: Post, path: string[]) => {
        setTimeout(() => {
            markNewStep();
            if (!isDesktop()) setIsPaused(true);
            setSelectedPost(root);
            setCommentFocus(path);
            setCommentDrawerOpen(true);
        }, 60);
    };

    const leaveProfile = () => { if (!isProfileColumn()) setProfileUser(null); };

    /** Not one of a list opened before (utils/openedList.ts). */
    const showAlone = (post: Post) => { setOpenedList(null); setProfileSelectedPost(post); };

    /** A post from a notification: the thread's first post behind (Profile page viewer) and, for a reply,
     *  its comments in front at that reply's level. Someone's card when it can't be read. */
    const openNotificationThread = async (target: string, user: User) => {
        try {
            const context = await getReplyContext(target);
            if (!context) {
                // Its thread can't be read (deleted, or blocked): the reply by itself, else who sent it.
                const alone = await getPostByUri(target).catch(() => null);
                if (!alone) { onUserClick(user); return; }
                closeNotificationsPanel();
                leaveProfile();
                showAlone(alone);
                playOpenedPost();
                scrollToPage(TAB_PROFILE, true);
                return;
            }
            closeNotificationsPanel();
            leaveProfile();
            showAlone(context.root);
            playOpenedPost();
            scrollToPage(TAB_PROFILE, true);
            if (context.path.length > 0) openCommentsAt(context.root, context.path);
        } catch { onUserClick(user); }
    };

    /** "Open post" in a notification's details: the post itself, no comments. A reply's: the post
     *  that started its thread (the one its picture shows, owner 2026-12-12). */
    const openNotificationPost = async (uri: string) => {
        try {
            const post = await getPostByUri(uri);
            if (!post) return;
            const rootUri = ((post.raw as RawPost | undefined)?.record as RawPostRecord | undefined)?.reply?.root?.uri;
            const target = rootUri && rootUri !== post.uri ? (await getPostByUri(rootUri)) ?? post : post;
            closeNotificationsPanel();
            leaveProfile();
            showAlone(target);
            playOpenedPost();
            scrollToPage(TAB_PROFILE, true);
        } catch { /* stays where it is */ }
    };

    /** Profile → Replies: a reply opens its thread like a reply notification does — the thread's post
     *  behind (the profile's post viewer, the profile stays), the comments drawer in front at the
     *  reply's level with the reply highlighted. Back: level by level → drawer → post → Replies. */
    const openProfileReply = async (reply: Post) => {
        const show = (post: Post) => { showAlone(post); playOpenedPost(); if (isProfileColumn()) scrollToPage(TAB_PROFILE, true); };
        try {
            const context = await getReplyContext(reply.uri);
            if (!context) { show(reply); return; }
            show(context.root);
            if (context.path.length > 0) openCommentsAt(context.root, context.path);
        } catch { show(reply); }
    };

    return { playOpenedPost, openNotificationThread, openNotificationPost, openProfileReply };
}
