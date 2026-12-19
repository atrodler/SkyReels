import type { SharedFeed } from '../utils/share';
import React, { Suspense, useEffect } from 'react';
import FeedItem from './FeedItem';
import { useAppStore } from '../store/useAppStore';
import UserCardModal from './UserCardModal';
import ContextMenuDrawer from './ContextMenuDrawer';
import LibraryDrawer from './LibraryDrawer';
import ListInfoDrawer from './ListInfoDrawer';
import { Post, User } from '../types';
import { getProfile } from '../services/atp';
import { notify } from '../services/notices';
import { getFeedInfo } from '../services/atp';
import { lazyOnOpen, preloadLazyDrawers } from '../utils/lazyOnOpen';

// Closed at start: their code is downloaded when the app is idle (see lazyOnOpen).
const FeedInfoModal = lazyOnOpen(() => import('./FeedInfoModal'));
const ProfileContextMenu = lazyOnOpen(() => import('./ProfileContextMenu'));
const EditProfileDrawer = lazyOnOpen(() => import('./EditProfileDrawer'));
const IdentityDetailsDrawer = lazyOnOpen(() => import('./IdentityDetailsDrawer'));
const LinksDrawer = lazyOnOpen(() => import('./LinksDrawer'));
const ManageFeedsDrawer = lazyOnOpen(() => import('./ManageFeedsDrawer'));
const SettingsDrawer = lazyOnOpen(() => import('./SettingsDrawer'));
const CreatePostModal = lazyOnOpen(() => import('./CreatePostModal'));
const CommentDrawer = lazyOnOpen(() => import('./CommentDrawer'));
const ShareDrawer = lazyOnOpen(() => import('./ShareDrawer'));
const FollowsDrawer = lazyOnOpen(() => import('./FollowsDrawer'));

interface GlobalModalsProps {
   selectedFeedInfo: any;
   setSelectedFeedInfo: (info: any) => void;
   selectedListInfo: any;
   setSelectedListInfo: (list: any) => void;
   handleCreatorClickFromFeed: (handle: string) => void;
   handleToggleSaveFeed: (uri: string) => void;
   handleTogglePinFeed: (uri: string) => void;
   handleSaveFeedLayout: (feeds: any[], openedWith: any[]) => void;
   viewingUser: User | null;
   setViewingUser: (user: User | null) => void;
   isUserPaused: boolean;
   setIsPaused: (paused: boolean) => void;
   handleOpenProfileMenu: (user: User, comment?: any) => void;
   handleShareProfile: (user: User) => void;
   handleOpenIdentityDetails: (user: User) => void;
   handleNavigateToProfile: (user: User) => void;
   handleMessageUser: (user: User) => void;
   handleUserClick: (user: User) => void;
   isContextMenuOpen: boolean;
   setContextMenuOpen: (open: boolean) => void;
   selectedPost: Post | null;
   handleHidePost: (postId: string) => void;
   isPostSaved: (post: Post) => boolean;
   setBookmarkedPosts: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
   handleToggleBookmark: (post: Post) => Promise<boolean>;
   isProfileMenuOpen: boolean;
   setIsProfileMenuOpen: (open: boolean) => void;
   profileMenuUser: User | null;
   isEditProfileOpen: boolean;
   setIsEditProfileOpen: (open: boolean) => void;
   isIdentityDetailsOpen: boolean;
   setIsIdentityDetailsOpen: (open: boolean) => void;
   identityUser: User | null;
   isLinksDrawerOpen: boolean;
   setIsLinksDrawerOpen: (open: boolean) => void;
   handleOpenLinks: (user: User) => void;
   activeLinksUser: User | null;
   isManageFeedsOpen: boolean;
   setIsManageFeedsOpen: (open: boolean) => void;
   feeds: any[];
   setFeeds: (feeds: any[]) => void;
   handleSwitchFeed: (feedName: string) => void;
   /** Opens Home's Following feed (from My Feeds). */
   handleOpenFollowing: () => void;
   handleDiscoverFeeds: () => void;
   isSettingsOpen: boolean;
   setIsSettingsOpen: (open: boolean) => void;
   settings: any;
   profileUser: User | null;
   handleUpdateSetting: (id: string, value: any) => void;
   isLibraryDrawerOpen: boolean;
   setIsLibraryDrawerOpen: (open: boolean) => void;
   libraryOpenId: number;
   handleOpenLibraryPost: (post: Post) => void;
   libraryInitialTab: string;
   isCreateModalOpen: boolean;
   setCreateModalOpen: (open: boolean) => void;
   quotePost: Post | null;
   setQuotePost: (post: Post | null) => void;
   currentUserProfile: User | null;
   isCommentDrawerOpen: boolean;
   setCommentDrawerOpen: (open: boolean) => void;
   isShareDrawerOpen: boolean;
   setShareDrawerOpen: (open: boolean) => void;
   shareTarget: { type: 'POST' | 'PROFILE' | 'FEED', data: Post | User | (SharedFeed & { id: string }) } | null;
   handleTagClick: (tag: string) => void;
   onProfileUpdated: () => void;
   onOpenFollows?: (type: 'followers' | 'following', user: User) => void;
   isFollowsDrawerOpen: boolean;
   setIsFollowsDrawerOpen: (open: boolean) => void;
   followsDrawerUser: User | null;
   followsDrawerType: 'followers' | 'following' | 'likes';
   followsDrawerPost?: string;
}

const GlobalModals: React.FC<GlobalModalsProps> = (props) => {
   const {
      selectedFeedInfo, setSelectedFeedInfo, handleCreatorClickFromFeed, selectedListInfo, setSelectedListInfo,
      handleToggleSaveFeed, handleTogglePinFeed, handleSaveFeedLayout, viewingUser, setViewingUser,
      isUserPaused, setIsPaused, handleOpenProfileMenu, handleShareProfile,
      handleOpenIdentityDetails, handleNavigateToProfile, handleMessageUser,
      handleUserClick, isContextMenuOpen, setContextMenuOpen, selectedPost,
      handleHidePost, isPostSaved, setBookmarkedPosts, handleToggleBookmark, isProfileMenuOpen,
      setIsProfileMenuOpen, profileMenuUser, isEditProfileOpen, setIsEditProfileOpen, isIdentityDetailsOpen,
      setIsIdentityDetailsOpen, identityUser, isLinksDrawerOpen, setIsLinksDrawerOpen,
      isManageFeedsOpen, setIsManageFeedsOpen, feeds, setFeeds, handleSwitchFeed, handleOpenFollowing,
      handleDiscoverFeeds, isSettingsOpen, setIsSettingsOpen, settings,
      handleUpdateSetting, isLibraryDrawerOpen, setIsLibraryDrawerOpen, libraryOpenId, handleOpenLibraryPost,
      libraryInitialTab, isCreateModalOpen, setCreateModalOpen, quotePost,
      setQuotePost, currentUserProfile, isCommentDrawerOpen, setCommentDrawerOpen,
      isShareDrawerOpen, setShareDrawerOpen,
      shareTarget, handleTagClick, onProfileUpdated, profileUser,
      handleOpenLinks, activeLinksUser, onOpenFollows,
      isFollowsDrawerOpen, setIsFollowsDrawerOpen, followsDrawerUser, followsDrawerType, followsDrawerPost,
   } = props;
   const { setShareTarget } = useAppStore();
   useEffect(preloadLazyDrawers, []);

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
            onShare={(feed) => { setShareTarget({ type: 'FEED', data: { ...feed, id: feed.uri } }); setShareDrawerOpen(true); }}
            onOpenFeed={(uri) => { getFeedInfo(uri).then(setSelectedFeedInfo).catch(() => { }); }}
            onCreatorClick={handleCreatorClickFromFeed}
            onToggleSave={handleToggleSaveFeed}
            onTogglePin={handleTogglePinFeed}
         />
         <ListInfoDrawer list={selectedListInfo} onClose={() => setSelectedListInfo(null)} onUserClick={handleUserClick} />
         <UserCardModal
            user={viewingUser}
            onClose={() => { setViewingUser(null); if (!isUserPaused) setIsPaused(false); }}
            onOpenProfileMenu={handleOpenProfileMenu}
            onShareProfile={handleShareProfile}
            onOpenIdentityDetails={handleOpenIdentityDetails}
            onNavigateToProfile={handleNavigateToProfile}
            onOpenList={setSelectedListInfo}
            onMessageUser={handleMessageUser}
            onUserClick={handleUserClick}
            onOpenLinks={handleOpenLinks}
            onOpenFollows={onOpenFollows}
            onTagClick={handleTagClick}
         />
         <ContextMenuDrawer
            isOpen={isContextMenuOpen}
            onClose={() => commonClose(setContextMenuOpen)}
            post={selectedPost}
            onPostHidden={handleHidePost}
            isSaved={selectedPost ? isPostSaved(selectedPost) : false}
            onToggleSave={selectedPost ? () => handleToggleBookmark(selectedPost) : undefined}
         />
         <ProfileContextMenu
            isOpen={isProfileMenuOpen}
            onClose={() => { setIsProfileMenuOpen(false); if (!viewingUser && !isUserPaused) setIsPaused(false); }}
            user={profileMenuUser}
            onSearchPosts={handleTagClick}
         />
         <EditProfileDrawer
            isOpen={isEditProfileOpen}
            onClose={() => commonClose(setIsEditProfileOpen)}
            user={currentUserProfile}
            onProfileUpdated={onProfileUpdated}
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
            onOpenMention={async (handle) => {
               commonClose(setIsLinksDrawerOpen);
               const profile = await getProfile(handle).catch(() => null);
               if (profile) handleUserClick(profile); else notify("Couldn't open that account");
            }}
            onOpenTag={(tag) => { commonClose(setIsLinksDrawerOpen); handleTagClick(tag); }}
         />
         <ManageFeedsDrawer
            isOpen={isManageFeedsOpen}
            onClose={() => commonClose(setIsManageFeedsOpen)}
            feeds={feeds}
            setFeeds={setFeeds}
            onFeedInfo={setSelectedFeedInfo}
            onFeedSelect={handleSwitchFeed}
            onOpenFollowing={handleOpenFollowing}
            onDiscoverFeeds={handleDiscoverFeeds}
            onSave={handleSaveFeedLayout}
         />
         <SettingsDrawer
            isOpen={isSettingsOpen}
            onClose={() => commonClose(setIsSettingsOpen)}
            settings={settings}
            onUpdateSetting={handleUpdateSetting}
         />
         <LibraryDrawer
            isOpen={isLibraryDrawerOpen}
            onClose={() => commonClose(setIsLibraryDrawerOpen)}
            initialTab={libraryInitialTab}
            openId={libraryOpenId}
            onOpenPost={handleOpenLibraryPost}
            onUserClick={handleUserClick}
            onBookmarksRemoved={(uris) => setBookmarkedPosts(prev => ({ ...prev, ...Object.fromEntries(uris.map(u => [u, false])) }))}
         />
         <CreatePostModal
            isOpen={isCreateModalOpen}
            onClose={() => { setCreateModalOpen(false); if (!isUserPaused) setIsPaused(false); setQuotePost(null); }}
            currentUser={currentUserProfile}
            quotedPost={quotePost}
         />
         <CommentDrawer
            isOpen={isCommentDrawerOpen}
            onClose={() => { setCommentDrawerOpen(false); if (!isUserPaused) setIsPaused(false); }}
            post={selectedPost}
            currentUser={currentUserProfile}
            onUserClick={handleUserClick}
            onTagClick={handleTagClick}
            onOpenPost={handleOpenLibraryPost}
         />
         <ShareDrawer
            isOpen={isShareDrawerOpen}
            onClose={() => commonClose(setShareDrawerOpen)}
            post={shareTarget?.type === 'POST' ? shareTarget.data as Post : null}
            profile={shareTarget?.type === 'PROFILE' ? shareTarget.data as User : undefined}
            feed={shareTarget?.type === 'FEED' ? shareTarget.data as SharedFeed : undefined}
         />
         <FollowsDrawer
            isOpen={isFollowsDrawerOpen}
            onClose={() => commonClose(setIsFollowsDrawerOpen)}
            user={followsDrawerUser || profileUser || currentUserProfile}
            initialType={followsDrawerType}
            postUri={followsDrawerPost}
            onUserClick={handleUserClick}
         />
         <QuotedPostViewer onUserClick={handleUserClick} onTagClick={handleTagClick} />
      </Suspense>
   );
};

/** A quoted post opened by itself: its author, @mentions and tags open like in any post (owner 2026-12-16). */
const QuotedPostViewer: React.FC<{ onUserClick: (user: User) => void; onTagClick?: (tag: string) => void }> = ({ onUserClick, onTagClick }) => {
   const { viewingQuotedPost } = useAppStore();
   if (!viewingQuotedPost) return null;

   return (
      <div className="fixed inset-x-0 top-0 bottom-0 z-[60] flex justify-center">
         <div className="relative w-full md:max-w-md h-full">
            <FeedItem
               post={viewingQuotedPost}
               isActive={true}
               isNearActive={false}
               bottomOffset={56}
               onUserClick={onUserClick}
               onTagClick={onTagClick}
            />
         </div>
      </div>
   );
};

export default GlobalModals;
