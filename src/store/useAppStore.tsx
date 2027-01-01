import type { AiAnswer } from '../services/aiMarks';
import type { SharedFeed } from '../utils/share';
import { accountLocal } from '../utils/accountStorage';
import React, { createContext, useContext, useState, useEffect, useLayoutEffect, useCallback, useMemo, ReactNode } from 'react';
import { User, Post, Conversation } from '../types';
import type { ReportTarget } from '../utils/reportReasons';

/** Settings → Hide Text-Only Posts (this app's own setting, kept on the device). */
import { applyTextScale, readDeviceSettings, writeDeviceSettings, type DeviceSettings } from '../utils/deviceSettings';

/** The app's own settings: this device's (`utils/deviceSettings.ts`) and, per account, hiding text-only posts. */
export type AppSettings = DeviceSettings & { hideTextOnly: boolean };

export const HIDE_TEXT_ONLY_STORAGE_KEY = 'skyreels_hide_text_only';

/** A tapped #hashtag (without its #) and whose text it was in, when that is known. */
export interface HashtagTarget { tag: string; author?: User }

interface AppState {
   // Global Overlay/Drawer States
   isMenuOpen: boolean;
   setIsMenuOpen: (open: boolean) => void;
   isNotificationsOpen: boolean;
   setIsNotificationsOpen: (open: boolean) => void;
   isCreateModalOpen: boolean;
   setCreateModalOpen: (open: boolean) => void;
   isCommentDrawerOpen: boolean;
   setCommentDrawerOpen: (open: boolean) => void;
   isShareDrawerOpen: boolean;
   setShareDrawerOpen: (open: boolean) => void;
   isContextMenuOpen: boolean;
   setContextMenuOpen: (open: boolean) => void;
   /** The post menu was opened from a thumbnail: without the playback controls. */
   isPostMenuFromTile: boolean;
   setPostMenuFromTile: (fromTile: boolean) => void;
   isEditProfileOpen: boolean;
   setIsEditProfileOpen: (open: boolean) => void;
   isIdentityDetailsOpen: boolean;
   setIsIdentityDetailsOpen: (open: boolean) => void;
   isLinksDrawerOpen: boolean;
   setIsLinksDrawerOpen: (open: boolean) => void;
   isManageFeedsOpen: boolean;
   setIsManageFeedsOpen: (open: boolean) => void;
   isSettingsOpen: boolean;
   setIsSettingsOpen: (open: boolean) => void;
   /** Which page of Settings is shown ('main' or a subpage such as 'mutedWords'). */
   settingsPage: string;
   setSettingsPage: (page: string) => void;
   isLibraryDrawerOpen: boolean;
   /** Explore's topics list (components/search/ExploreTopics.tsx). */
   isExploreTopicsOpen: boolean;
   setIsExploreTopicsOpen: (open: boolean) => void;
   /** The Feeds tab's topic grid (`FeedsTopicIsland` in components/search/ExploreTopics.tsx). */
   isFeedsTopicsOpen: boolean;
   setIsFeedsTopicsOpen: (open: boolean) => void;
   /** The details of one row of the notifications panel (components/notifications/NotificationDetails.tsx). */
   isNotifDetailsOpen: boolean;
   setIsNotifDetailsOpen: (open: boolean) => void;
   setIsLibraryDrawerOpen: (open: boolean) => void;
   isProfileMenuOpen: boolean;
   setIsProfileMenuOpen: (open: boolean) => void;
   /** The Report drawer: what is being reported (null = closed). */
   reportTarget: ReportTarget | null;
   /** "Add to lists / starter packs" from a profile's ⋯ menu (MembershipDrawer). */
   membershipTarget: { kind: 'lists' | 'packs'; user: User } | null;
   setMembershipTarget: (target: { kind: 'lists' | 'packs'; user: User } | null) => void;
   setReportTarget: (target: ReportTarget | null) => void;
   /** The hashtag tapped, whose menu is open (components/drawers/HashtagMenu.tsx). */
   hashtagTarget: HashtagTarget | null;
   setHashtagTarget: (target: HashtagTarget | null) => void;
   /** My post whose views are explained (components/drawers/ViewsDrawer.tsx). */
   viewsPost: Post | null;
   setViewsPost: (post: Post | null) => void;
   /** Why a post is, or isn't, said to be made with AI (components/drawers/AiDrawer.tsx). */
   aiAnswer: AiAnswer | null;
   setAiAnswer: (answer: AiAnswer | null) => void;
   /** Words the composer opens with ("Post with #hashtag"); emptied when it closes. */
   composerText: string;
   setComposerText: (text: string) => void;
   /** The Accounts drawer, opened from the side menu's account card (AccountsDrawer). */
   isAccountsOpen: boolean;
   setIsAccountsOpen: (open: boolean) => void;

   // Global Context Objects
   viewingUser: User | null;
   setViewingUser: (user: User | null) => void;
   profileUser: User | null;
   setProfileUser: (user: User | null) => void;
   profileMenuUser: User | null;
   setProfileMenuUser: (user: User | null) => void;
   identityUser: User | null;
   setIdentityUser: (user: User | null) => void;
   activeLinksUser: User | null;
   setActiveLinksUser: (user: User | null) => void;
   profileSelectedPost: Post | null;
   setProfileSelectedPost: (post: Post | null) => void;
   selectedPost: Post | null;
   setSelectedPost: (post: Post | null) => void;
   /** The comments drawer opens at this reply's level of the thread (from a
    *  notification): the replies from the first level down to it, as uris. */
   commentFocus: string[] | null;
   setCommentFocus: (path: string[] | null) => void;
   /** Asks App to open the people drawer from a post's social pill: a profile's Followers, or the people I follow
    *  who liked a post (`postUri`). App opens it and clears this. */
   peopleRequest: { type: 'followers' | 'likes'; user: User; postUri?: string } | null;
   setPeopleRequest: (r: { type: 'followers' | 'likes'; user: User; postUri?: string } | null) => void;
   quotePost: Post | null;
   setQuotePost: (post: Post | null) => void;
   viewingQuotedPost: Post | null;
   setViewingQuotedPost: (post: Post | null) => void;
   shareTarget: { type: 'POST' | 'PROFILE' | 'FEED', data: Post | User | (SharedFeed & { id: string }) } | null;
   setShareTarget: (target: { type: 'POST' | 'PROFILE' | 'FEED', data: Post | User | (SharedFeed & { id: string }) } | null) => void;

   // Chat Context
   isChatOpen: boolean;
   setIsChatOpen: (open: boolean) => void;
   activeChatConvo: Conversation | null;
   setActiveChatConvo: (convo: Conversation | null) => void;
   pendingChatUser: User | null;
   setPendingChatUser: (user: User | null) => void;

   // Playback & Interaction Context
   isGlobalMuted: boolean;
   setIsGlobalMuted: (muted: boolean) => void;
   isPaused: boolean;
   setIsPaused: (paused: boolean) => void;
   isUserPaused: boolean;
   setIsUserPaused: (paused: boolean) => void;
   isFullScreenHeld: boolean;
   setIsFullScreenHeld: (held: boolean) => void;
   isFocusLocked: boolean;
   setIsFocusLocked: (locked: boolean) => void;
   isScrubbing: boolean;
   setIsScrubbing: (scrubbing: boolean) => void;

   // Settings
   settings: AppSettings;
   setSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
   /** Saves device settings (localStorage) and updates `settings`. */
   updateDeviceSettings: (changes: Partial<DeviceSettings>) => DeviceSettings;

   // Multi-Account
   accounts: User[];
   setAccounts: (accounts: User[]) => void;
   switchAccount: (did: string) => Promise<void>;
   /** A state setter: pass `() => fn` to store the function `fn`. */
   setSwitchAccount: React.Dispatch<React.SetStateAction<(did: string) => Promise<void>>>;
}


type SetterKey = 'setIsMenuOpen' | 'setIsNotificationsOpen' | 'setCreateModalOpen' | 'setCommentDrawerOpen' | 'setShareDrawerOpen' | 'setContextMenuOpen' | 'setPostMenuFromTile' | 'setIsEditProfileOpen' | 'setIsIdentityDetailsOpen' | 'setIsLinksDrawerOpen' | 'setIsManageFeedsOpen' | 'setIsSettingsOpen' | 'setSettingsPage' | 'setIsLibraryDrawerOpen' | 'setIsExploreTopicsOpen' | 'setIsFeedsTopicsOpen' | 'setIsNotifDetailsOpen' | 'setIsProfileMenuOpen' | 'setReportTarget' | 'setMembershipTarget' | 'setHashtagTarget' | 'setViewsPost' | 'setAiAnswer' | 'setComposerText' | 'setIsAccountsOpen' | 'setViewingUser' | 'setProfileUser' | 'setProfileMenuUser' | 'setIdentityUser' | 'setActiveLinksUser' | 'setProfileSelectedPost' | 'setSelectedPost' | 'setCommentFocus' | 'setPeopleRequest' | 'setQuotePost' | 'setViewingQuotedPost' | 'setShareTarget' | 'setIsChatOpen' | 'setActiveChatConvo' | 'setPendingChatUser' | 'setIsGlobalMuted' | 'setIsPaused' | 'setIsUserPaused' | 'setIsFullScreenHeld' | 'setIsFocusLocked' | 'setIsScrubbing' | 'setSettings' | 'updateDeviceSettings' | 'setAccounts' | 'setSwitchAccount';
type PlaybackKey = 'isGlobalMuted' | 'isPaused' | 'isUserPaused' | 'isFullScreenHeld' | 'isFocusLocked' | 'isScrubbing';
type AccountKey = 'settings' | 'accounts' | 'switchAccount';
type StoreSetters = Pick<AppState, SetterKey>;
type PlaybackState = Pick<AppState, PlaybackKey>;
type AccountState = Pick<AppState, AccountKey>;
type UIState = Omit<AppState, SetterKey | PlaybackKey | AccountKey>;

const SettersContext = createContext<StoreSetters | null>(null);
const UIContext = createContext<UIState | null>(null);
const PlaybackContext = createContext<PlaybackState | null>(null);
const AccountContext = createContext<AccountState | null>(null);

export const AppStoreProvider = ({ children }: { children: ReactNode }) => {
   const [isMenuOpen, setIsMenuOpen] = useState(false);
   const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
   const [isCreateModalOpen, setCreateModalOpen] = useState(false);
   const [isCommentDrawerOpen, setCommentDrawerOpen] = useState(false);
   const [isShareDrawerOpen, setShareDrawerOpen] = useState(false);
   const [isContextMenuOpen, setContextMenuOpen] = useState(false);
   const [isPostMenuFromTile, setPostMenuFromTile] = useState(false);
   const [isEditProfileOpen, setIsEditProfileOpen] = useState(false);
   const [isIdentityDetailsOpen, setIsIdentityDetailsOpen] = useState(false);
   const [isLinksDrawerOpen, setIsLinksDrawerOpen] = useState(false);
   const [isManageFeedsOpen, setIsManageFeedsOpen] = useState(false);
   const [isSettingsOpen, setIsSettingsOpen] = useState(false);
   const [settingsPage, setSettingsPage] = useState('main');
   const [isLibraryDrawerOpen, setIsLibraryDrawerOpen] = useState(false);
   const [isExploreTopicsOpen, setIsExploreTopicsOpen] = useState(false);
   const [isFeedsTopicsOpen, setIsFeedsTopicsOpen] = useState(false);
   const [isNotifDetailsOpen, setIsNotifDetailsOpen] = useState(false);
   const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
   const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
   const [membershipTarget, setMembershipTarget] = useState<{ kind: 'lists' | 'packs'; user: User } | null>(null);
   const [hashtagTarget, setHashtagTarget] = useState<HashtagTarget | null>(null);
   const [viewsPost, setViewsPost] = useState<Post | null>(null);
   const [aiAnswer, setAiAnswer] = useState<AiAnswer | null>(null);
   const [composerText, setComposerText] = useState('');
   const [isAccountsOpen, setIsAccountsOpen] = useState(false);

   const [viewingUser, setViewingUser] = useState<User | null>(null);
   const [profileUser, setProfileUser] = useState<User | null>(null);
   const [profileMenuUser, setProfileMenuUser] = useState<User | null>(null);
   const [identityUser, setIdentityUser] = useState<User | null>(null);
   const [activeLinksUser, setActiveLinksUser] = useState<User | null>(null);
   const [profileSelectedPost, setProfileSelectedPost] = useState<Post | null>(null);
   const [selectedPost, setSelectedPost] = useState<Post | null>(null);
   const [commentFocus, setCommentFocus] = useState<string[] | null>(null);
   const [quotePost, setQuotePost] = useState<Post | null>(null);
   const [peopleRequest, setPeopleRequest] = useState<{ type: 'followers' | 'likes'; user: User; postUri?: string } | null>(null);
   const [viewingQuotedPost, setViewingQuotedPost] = useState<Post | null>(null);
   const [shareTarget, setShareTarget] = useState<{ type: 'POST' | 'PROFILE' | 'FEED', data: Post | User | (SharedFeed & { id: string }) } | null>(null);

   const [isChatOpen, setIsChatOpen] = useState(false);
   const [activeChatConvo, setActiveChatConvo] = useState<Conversation | null>(null);
   const [pendingChatUser, setPendingChatUser] = useState<User | null>(null);

   const [isGlobalMuted, setIsGlobalMuted] = useState(true);
   // Owner 2026-12-13: videos start muted, and turning the device's volume up turns the sound on.
   // The Android app tells the page (MainActivity → "skyreelsvolumeup"); a computer's volume key
   // reaches the page as a key. A phone's browser never tells a web page about its volume keys.
   useEffect(() => {
      const unmute = () => setIsGlobalMuted(false);
      const onKey = (e: KeyboardEvent) => { if (e.key === 'AudioVolumeUp') unmute(); };
      window.addEventListener('skyreelsvolumeup', unmute);
      window.addEventListener('keydown', onKey);
      return () => { window.removeEventListener('skyreelsvolumeup', unmute); window.removeEventListener('keydown', onKey); };
   }, []);
   const [isPaused, setIsPaused] = useState(false);
   const [isUserPaused, setIsUserPaused] = useState(false);
   const [isFullScreenHeld, setIsFullScreenHeld] = useState(false);
   const [isFocusLocked, setIsFocusLocked] = useState(false);
   const [isScrubbing, setIsScrubbing] = useState(false);

   const [settings, setSettings] = useState<AppSettings>(() => {
      let hideTextOnly = true;
      try { hideTextOnly = accountLocal.getItem(HIDE_TEXT_ONLY_STORAGE_KEY) !== '0'; } catch { /* private mode */ }
      return { hideTextOnly, ...readDeviceSettings() };
   });

   useLayoutEffect(() => applyTextScale(settings.textScale), [settings.textScale]);

   const updateDeviceSettings = useCallback((changes: Partial<DeviceSettings>) => {
      const next = writeDeviceSettings(changes);
      setSettings(prev => ({ ...prev, ...next }));
      return next;
   }, []);

   const [accounts, setAccounts] = useState<User[]>([]);
   const [switchAccountFn, setSwitchAccountFn] = useState<((did: string) => Promise<void>)>(() => async () => { console.warn("switchAccount not initialized"); });

   // Four contexts, so a component reads only the part it needs and draws again only when that part changes
   // (round 1.1 phase C): the setters never change; drawers / menus / what they show; playback; settings and accounts.
   const setters = useMemo<StoreSetters>(() => ({
      setIsMenuOpen, setIsNotificationsOpen, setCreateModalOpen, setCommentDrawerOpen, setShareDrawerOpen,
      setContextMenuOpen, setPostMenuFromTile, setIsEditProfileOpen, setIsIdentityDetailsOpen, setIsLinksDrawerOpen,
      setIsManageFeedsOpen, setIsSettingsOpen, setSettingsPage, setIsLibraryDrawerOpen,
      setIsExploreTopicsOpen, setIsFeedsTopicsOpen, setIsNotifDetailsOpen, setIsProfileMenuOpen,
      setReportTarget, setMembershipTarget, setHashtagTarget, setViewsPost, setAiAnswer, setComposerText, setIsAccountsOpen, setViewingUser, setProfileUser,
      setProfileMenuUser, setIdentityUser, setActiveLinksUser, setProfileSelectedPost, setSelectedPost,
      setCommentFocus, setPeopleRequest, setQuotePost, setViewingQuotedPost, setShareTarget, setIsChatOpen,
      setActiveChatConvo, setPendingChatUser, setIsGlobalMuted, setIsPaused, setIsUserPaused,
      setIsFullScreenHeld, setIsFocusLocked, setIsScrubbing, setSettings, updateDeviceSettings,
      setAccounts, setSwitchAccount: setSwitchAccountFn
   // useState setters and updateDeviceSettings never change.
   // eslint-disable-next-line react-hooks/exhaustive-deps
   }), []);
   const ui = useMemo<UIState>(() => ({
      isMenuOpen, isNotificationsOpen, isCreateModalOpen, isCommentDrawerOpen, isShareDrawerOpen,
      isContextMenuOpen, isPostMenuFromTile, isEditProfileOpen, isIdentityDetailsOpen, isLinksDrawerOpen, isManageFeedsOpen,
      isSettingsOpen, settingsPage, isLibraryDrawerOpen, isExploreTopicsOpen, isFeedsTopicsOpen, isNotifDetailsOpen,
      isProfileMenuOpen, reportTarget, membershipTarget, hashtagTarget, viewsPost, aiAnswer, composerText, isAccountsOpen, viewingUser, profileUser,
      profileMenuUser, identityUser, activeLinksUser, profileSelectedPost, selectedPost, commentFocus,
      peopleRequest, quotePost, viewingQuotedPost, shareTarget, isChatOpen, activeChatConvo, pendingChatUser
   }), [
      isMenuOpen, isNotificationsOpen, isCreateModalOpen, isCommentDrawerOpen, isShareDrawerOpen,
      isContextMenuOpen, isPostMenuFromTile, isEditProfileOpen, isIdentityDetailsOpen, isLinksDrawerOpen, isManageFeedsOpen,
      isSettingsOpen, settingsPage, isLibraryDrawerOpen, isExploreTopicsOpen, isFeedsTopicsOpen, isNotifDetailsOpen,
      isProfileMenuOpen, reportTarget, membershipTarget, hashtagTarget, viewsPost, aiAnswer, composerText, isAccountsOpen, viewingUser, profileUser,
      profileMenuUser, identityUser, activeLinksUser, profileSelectedPost, selectedPost, commentFocus,
      peopleRequest, quotePost, viewingQuotedPost, shareTarget, isChatOpen, activeChatConvo, pendingChatUser
   ]);
   const playback = useMemo<PlaybackState>(() => ({
      isGlobalMuted, isPaused, isUserPaused, isFullScreenHeld, isFocusLocked, isScrubbing
   }), [isGlobalMuted, isPaused, isUserPaused, isFullScreenHeld, isFocusLocked, isScrubbing]);
   const account = useMemo<AccountState>(() => ({ settings, accounts, switchAccount: switchAccountFn }), [settings, accounts, switchAccountFn]);

   return (
      <SettersContext.Provider value={setters}>
         <UIContext.Provider value={ui}>
            <PlaybackContext.Provider value={playback}>
               <AccountContext.Provider value={account}>
                  {children}
               </AccountContext.Provider>
            </PlaybackContext.Provider>
         </UIContext.Provider>
      </SettersContext.Provider>
   );
};

function useStorePart<T>(context: React.Context<T | null>): T {
   const part = useContext(context);
   if (!part) throw new Error('The store must be used within an AppStoreProvider');
   return part;
}

/** Only the setters: never makes a component draw again. */
export const useStoreSetters = () => useStorePart(SettersContext);
/** Which drawers and menus are open and what they show (+ the chat). */
export const useUIState = () => useStorePart(UIContext);
/** Sound, pause, full screen, focus lock, scrubbing. */
export const usePlayback = () => useStorePart(PlaybackContext);
/** Settings and the signed-in accounts. */
export const useAccountState = () => useStorePart(AccountContext);

/** Everything at once (draws again when any part changes): prefer the narrower hooks above in components
 *  drawn many times (a post, a row). */
export const useAppStore = (): AppState => {
   const setters = useStoreSetters();
   const ui = useUIState();
   const playback = usePlayback();
   const account = useAccountState();
   return useMemo(() => ({ ...setters, ...ui, ...playback, ...account }), [setters, ui, playback, account]);
};
