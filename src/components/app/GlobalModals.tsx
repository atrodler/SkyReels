import type { SharedFeed } from '../../utils/share';
import PostGlow from '../desktop/PostGlow';
import { useDesktop } from '../../utils/desktop';
import React, { Suspense, useEffect } from 'react';
import FeedItem from '../feed/FeedItem';
import { useStoreSetters, useUIState, usePlayback, useAccountState } from '../../store/useAppStore';
import { useAppActions, useAppData } from '../../store/appContext';
import UserCardModal from '../profile/UserCardModal';
import ContextMenuDrawer from '../feed/ContextMenuDrawer';
import LibraryDrawer from '../drawers/LibraryDrawer';
import ListInfoDrawer from '../feeds/ListInfoDrawer';
import { Post, User } from '../../types';
import { getProfile } from '../../services/atp';
import { notify } from '../../services/notices';
import { getFeedInfo } from '../../services/atp';
import { lazyOnOpen, preloadLazyDrawers } from '../../utils/lazyOnOpen';

// Closed at start: their code is downloaded when the app is idle (see lazyOnOpen).
const FeedInfoModal = lazyOnOpen(() => import('../feeds/FeedInfoModal'));
const ProfileContextMenu = lazyOnOpen(() => import('../profile/ProfileContextMenu'));
const EditProfileDrawer = lazyOnOpen(() => import('../profile/EditProfileDrawer'));
const IdentityDetailsDrawer = lazyOnOpen(() => import('../profile/IdentityDetailsDrawer'));
const LinksDrawer = lazyOnOpen(() => import('../profile/LinksDrawer'));
const ManageFeedsDrawer = lazyOnOpen(() => import('../feeds/ManageFeedsDrawer'));
const SettingsDrawer = lazyOnOpen(() => import('../settings/SettingsDrawer'));
const CreatePostModal = lazyOnOpen(() => import('../composer/CreatePostModal'));
const CommentDrawer = lazyOnOpen(() => import('../comments/CommentDrawer'));
const ShareDrawer = lazyOnOpen(() => import('../drawers/ShareDrawer'));
const FollowsDrawer = lazyOnOpen(() => import('../profile/FollowsDrawer'));

/** Every drawer and modal of the app, drawn once. Each reads what it needs from the store and from App's
 *  context (store/appContext.tsx), so nothing is passed by hand. */
const GlobalModals: React.FC = () => {
   const {
       setViewingUser, setIsPaused, setContextMenuOpen, setIsProfileMenuOpen, setIsEditProfileOpen,
       setIsIdentityDetailsOpen, setIsLinksDrawerOpen, setIsManageFeedsOpen, setIsSettingsOpen,
       setIsLibraryDrawerOpen, setCreateModalOpen, setQuotePost, setCommentDrawerOpen, setShareDrawerOpen,
       setShareTarget, setComposerText
   } = useStoreSetters();
   const {
       viewingUser, isContextMenuOpen, selectedPost, isProfileMenuOpen, profileMenuUser, isEditProfileOpen,
       isIdentityDetailsOpen, identityUser, isLinksDrawerOpen, activeLinksUser, isManageFeedsOpen,
       isSettingsOpen, isLibraryDrawerOpen, isCreateModalOpen, quotePost, composerText, isCommentDrawerOpen,
       isShareDrawerOpen, shareTarget, profileUser
   } = useUIState();
   const { isUserPaused } = usePlayback();
   const { settings } = useAccountState();
   const actions = useAppActions();
   const {
      currentUserProfile, feeds, setFeeds, selectedFeedInfo, setSelectedFeedInfo, selectedListInfo, setSelectedListInfo,
      follows, libraryInitialTab, libraryOpenId,
   } = useAppData();
   const handleUserClick = actions.openUser;
   const handleTagClick = actions.openHashtag;
   useEffect(preloadLazyDrawers, []);
   // However the composer closes, the next one starts empty.
   useEffect(() => { if (!isCreateModalOpen) setComposerText(''); }, [isCreateModalOpen]);

   const commonClose = (stateSetter: (val: boolean) => void) => {
      stateSetter(false);
      if (!isUserPaused) setIsPaused(false);
   };

   return (
      <Suspense fallback={null}>
         <FeedInfoModal
            isOpen={!!selectedFeedInfo}
            onClose={() => setSelectedFeedInfo(null)}
            feed={selectedFeedInfo}
            savedFeeds={feeds}
            onShare={(feed: SharedFeed) => { setShareTarget({ type: 'FEED', data: { ...feed, id: feed.uri } }); setShareDrawerOpen(true); }}
            onOpenFeed={(uri: string) => { getFeedInfo(uri).then(setSelectedFeedInfo).catch(() => { }); }}
            onCreatorClick={actions.openFeedCreator}
            onToggleSave={actions.toggleSaveFeed}
            onTogglePin={actions.togglePinFeed}
         />
         <ListInfoDrawer list={selectedListInfo} onClose={() => setSelectedListInfo(null)} onUserClick={handleUserClick} />
         <UserCardModal
            user={viewingUser}
            onClose={() => { setViewingUser(null); if (!isUserPaused) setIsPaused(false); }}
            onOpenProfileMenu={actions.openProfileMenu}
            onShareProfile={actions.shareProfile}
            onOpenIdentityDetails={actions.openIdentityDetails}
            onNavigateToProfile={actions.openProfile}
            onOpenList={setSelectedListInfo}
            onMessageUser={actions.messageUser}
            onUserClick={handleUserClick}
            onOpenLinks={actions.openLinks}
            onOpenFollows={actions.openFollows}
            onOpenPost={actions.openPost}
            onTagClick={handleTagClick}
         />
         <ContextMenuDrawer
            isOpen={isContextMenuOpen}
            onClose={() => commonClose(setContextMenuOpen)}
            post={selectedPost}
            onPostHidden={actions.hidePost}
            isSaved={selectedPost ? actions.isPostSaved(selectedPost) : false}
            onToggleSave={selectedPost ? () => actions.toggleBookmark(selectedPost) : undefined}
         />
         <ProfileContextMenu
            isOpen={isProfileMenuOpen}
            onClose={() => { setIsProfileMenuOpen(false); if (!viewingUser && !isUserPaused) setIsPaused(false); }}
            user={profileMenuUser}
            onSearchPosts={actions.openTag}
         />
         <EditProfileDrawer
            isOpen={isEditProfileOpen}
            onClose={() => commonClose(setIsEditProfileOpen)}
            user={currentUserProfile}
            onProfileUpdated={actions.profileUpdated}
         />
         <IdentityDetailsDrawer
            isOpen={isIdentityDetailsOpen}
            onClose={() => commonClose(setIsIdentityDetailsOpen)}
            user={identityUser}
         />
         <LinksDrawer
            isOpen={isLinksDrawerOpen}
            onClose={() => commonClose(setIsLinksDrawerOpen)}
            user={activeLinksUser}
            onHandleClick={async (handle: string) => {
               commonClose(setIsLinksDrawerOpen);
               const profile = await getProfile(handle).catch(() => null);
               if (profile) handleUserClick(profile); else notify("Couldn't open that account");
            }}
            onTagClick={(tag: string) => handleTagClick(tag, activeLinksUser ?? undefined)}
         />
         <ManageFeedsDrawer
            isOpen={isManageFeedsOpen}
            onClose={() => commonClose(setIsManageFeedsOpen)}
            feeds={feeds}
            onFeedsChange={setFeeds}
            onFeedInfo={setSelectedFeedInfo}
            onFeedSelect={actions.switchFeed}
            onOpenFollowing={actions.openFollowing}
            onDiscoverFeeds={actions.discoverFeeds}
            onSave={actions.saveFeedLayout}
         />
         <SettingsDrawer
            isOpen={isSettingsOpen}
            onClose={() => commonClose(setIsSettingsOpen)}
            settings={settings}
            onUpdateSetting={actions.updateSetting}
         />
         <LibraryDrawer
            isOpen={isLibraryDrawerOpen}
            onClose={() => commonClose(setIsLibraryDrawerOpen)}
            initialTab={libraryInitialTab}
            openId={libraryOpenId}
            onOpenPost={actions.openPost}
            onUserClick={handleUserClick}
            onBookmarksRemoved={actions.bookmarksRemoved}
         />
         {/* The composer keeps its own timings and blurs on big screens (src/index.css). */}
         <div data-phone-pace className="contents">
         <CreatePostModal
            isOpen={isCreateModalOpen}
            onClose={() => { setCreateModalOpen(false); if (!isUserPaused) setIsPaused(false); setQuotePost(null); }}
            currentUser={currentUserProfile}
            quotedPost={quotePost}
            initialText={composerText}
         />
         </div>
         <CommentDrawer
            isOpen={isCommentDrawerOpen}
            onClose={() => { setCommentDrawerOpen(false); if (!isUserPaused) setIsPaused(false); }}
            post={selectedPost}
            currentUser={currentUserProfile}
            onUserClick={handleUserClick}
            onTagClick={handleTagClick}
            onOpenPost={actions.openPost}
         />
         <ShareDrawer
            isOpen={isShareDrawerOpen}
            onClose={() => commonClose(setShareDrawerOpen)}
            post={shareTarget?.type === 'POST' ? shareTarget.data as Post : null}
            profile={shareTarget?.type === 'PROFILE' ? shareTarget.data as User : undefined}
            feed={shareTarget?.type === 'FEED' ? shareTarget.data as SharedFeed : undefined}
         />
         <FollowsDrawer
            isOpen={follows.isOpen}
            onClose={() => commonClose(follows.setIsOpen)}
            user={follows.user || profileUser || currentUserProfile}
            initialType={follows.type}
            postUri={follows.postUri}
            onUserClick={handleUserClick}
         />
         <QuotedPostViewer onUserClick={handleUserClick} onTagClick={handleTagClick} />
      </Suspense>
   );
};

/** A quoted post opened by itself: its author, @mentions and tags open like in any post (owner 2026-12-16). */
const QuotedPostViewer: React.FC<{ onUserClick: (user: User) => void; onTagClick?: (tag: string, author?: User) => void }> = ({ onUserClick, onTagClick }) => {
   const { viewingQuotedPost } = useUIState();
   const desktop = useDesktop();
   if (!viewingQuotedPost) return null;

   return (
      <div data-stage-box={desktop || undefined} className={desktop ? 'desk-col absolute inset-y-0 left-[var(--stage-left)] right-[var(--stage-right)] z-[60] rounded-[28px] overflow-hidden post-tall' : 'fixed inset-x-0 top-0 bottom-0 z-[60] flex justify-center'}>
         {desktop && <PostGlow />}
         <div className={`relative w-full h-full ${desktop ? '' : 'md:max-w-md'}`}>
            <FeedItem
               post={viewingQuotedPost}
               isActive={true}
               isNearActive={false}
               bottomOffset={desktop ? 0 : 56}
               galleryCounterInHeader
               onUserClick={onUserClick}
               onTagClick={onTagClick}
            />
         </div>
      </div>
   );
};

export default React.memo(GlobalModals);
