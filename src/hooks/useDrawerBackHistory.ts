import { useBackState } from './useBackState';
import { useDesktop } from '../utils/desktop';
import { useAppStore } from '../store/useAppStore';

/**
 * Back history for the drawers whose state lives in the store (comments, post menu, share,
 * identity, links, profile menu). Moved out of App.tsx as it was; App calls it at the same
 * place, so the steps keep their order.
 */
export const useDrawerBackHistory = () => {
    // Big screens: the open comments follow the post on screen, without a step for each post.
    const desktop = useDesktop();
    const {
        isCommentDrawerOpen, setCommentDrawerOpen, isContextMenuOpen, setContextMenuOpen, selectedPost, setSelectedPost,
        isShareDrawerOpen, setShareDrawerOpen, shareTarget, setShareTarget,
        isIdentityDetailsOpen, setIsIdentityDetailsOpen, identityUser, setIdentityUser,
        isLinksDrawerOpen, setIsLinksDrawerOpen, activeLinksUser, setActiveLinksUser,
        isProfileMenuOpen, setIsProfileMenuOpen, profileMenuUser, setProfileMenuUser,
    } = useAppStore();

    // These show an item, so reopening them also needs that item. When closing,
    // it is left as is: the drawer still shows it during its closing animation.
    useBackState('comments', {
        kind: 'overlay', key: isCommentDrawerOpen ? (desktop ? 'open' : selectedPost?.uri ?? 'open') : '', value: isCommentDrawerOpen ? selectedPost : null,
        restore: (post) => { if (post) setSelectedPost(post); setCommentDrawerOpen(!!post); },
    });
    // Menus are transient: an option that opens another sheet (Report, Settings...) takes the menu's step, so back doesn't reopen it.
    useBackState('contextMenu', {
        kind: 'overlay', transient: true, key: isContextMenuOpen ? (selectedPost?.uri ?? 'open') : '', value: isContextMenuOpen ? selectedPost : null,
        restore: (post) => { if (post) setSelectedPost(post); setContextMenuOpen(!!post); },
    });
    useBackState('share', {
        kind: 'overlay', key: isShareDrawerOpen ? (shareTarget?.data.id ?? 'open') : '', value: isShareDrawerOpen ? shareTarget : null,
        restore: (target) => { if (target) setShareTarget(target); setShareDrawerOpen(!!target); },
    });
    useBackState('identity', {
        kind: 'overlay', key: isIdentityDetailsOpen ? (identityUser?.id ?? 'open') : '', value: isIdentityDetailsOpen ? identityUser : null,
        restore: (user) => { if (user) setIdentityUser(user); setIsIdentityDetailsOpen(!!user); },
    });
    useBackState('links', {
        kind: 'overlay', key: isLinksDrawerOpen ? (activeLinksUser?.id ?? 'open') : '', value: isLinksDrawerOpen ? activeLinksUser : null,
        restore: (user) => { if (user) setActiveLinksUser(user); setIsLinksDrawerOpen(!!user); },
    });
    useBackState('profileMenu', {
        kind: 'overlay', transient: true, key: isProfileMenuOpen ? (profileMenuUser?.id ?? 'open') : '', value: isProfileMenuOpen ? profileMenuUser : null,
        restore: (user) => { if (user) setProfileMenuUser(user); setIsProfileMenuOpen(!!user); },
    });
};
