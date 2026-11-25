import React from 'react';
import { Post, User, Notification, Comment } from './types';
import * as LucideIcons from 'lucide-react';
export { linkifyText, extractProfileLinks } from './utils/richtext';

// Icons - Safely Exported with Fallback
const BaseIcons = (LucideIcons as any) || {};

export const Icons: any = {
  ...BaseIcons,
  Translate: BaseIcons.Languages || BaseIcons.Globe,
  Layers: BaseIcons.Layers || BaseIcons.Copy,
  ListPlus: BaseIcons.ListPlus || BaseIcons.List,
};

export const PUBLIC_SERVERS = ['bsky.social', 'atm.blue', 'pds.xyz', 'indigo.social', 'social.garden', 'atp.host', 'public.cat'];
export const CURRENT_USER: User = { id: 'u1', handle: 'skywalker.bsky.social', displayName: 'Sky Walker', avatarUrl: 'https://picsum.photos/100/100?random=1', followers: 1205, following: 450 };
export const MOCK_USERS: User[] = [{ id: 'u2', handle: 'theverge.com', displayName: 'The Verge', avatarUrl: 'https://picsum.photos/100/100?random=2', followers: 540000, following: 12 }];
export const ALL_USERS = [...MOCK_USERS];
export const MOCK_ACCOUNTS = [CURRENT_USER];
export const MOCK_FEED: Post[] = [{ id: 'p2', uri: 'at://did:plc:mock:p2', cid: 'bafy...p2', author: MOCK_USERS[0], text: 'Exclusive: First look at the new AR glasses from Apple. Full review on https://theverge.com', imageUrl: 'https://picsum.photos/600/1000?random=11', likesCount: 8500, commentsCount: 302, sharesCount: 500, createdAt: '5h ago', isLiked: true, tags: ['tech', 'apple', 'ar'] }];
export const MOCK_FOLLOWING_FEED: Post[] = [];
export const MOCK_FRIENDS_FEED: Post[] = [];
export const MOCK_NOTIFICATIONS: Notification[] = [];
export const MOCK_COMMENTS: Comment[] = [];
export const MOCK_PROFILE_TABS_DATA = {
  Replies: [
    { id: 'rep1', parentAuthor: 'dan.bsky.social', time: '2h', originalPost: 'Loving the new video feed!', text: 'Agreed, it is much smoother now.' },
    { id: 'rep2', parentAuthor: 'alice.com', time: '5h', originalPost: 'Check out this sunset 🌅', text: 'Stunning colors!' }
  ],
  Feeds: [],
  Lists: [
    { id: 'l1', name: 'Art Inspiration', count: 12, avatars: ['https://picsum.photos/50/50?random=101', 'https://picsum.photos/50/50?random=102'] },
    { id: 'l2', name: 'Tech Favorites', count: 5, avatars: [] }
  ]
};
export const MOCK_RECENT_SEARCHES = ["Cyberpunk aesthetics"];
export const MOCK_ALL_FEEDS = [{ id: 'feed1', name: 'Following', icon: 'Home', description: 'Updates from users you follow.', subscribers: 'You', creator: 'System', creatorHandle: 'system.app', uri: 'at://did:plc:system:feed:following', type: 'Timeline', label: 'Official', created: '2023-01-01', language: 'en-US', tags: ['system', 'timeline'], viewerState: { isPinned: true, isSaved: true }, behavior: { sorting: 'Reverse Chronological', filterRules: ['Muted Accounts'], includedTypes: ['Posts'], replyRules: 'Following Only', muteRules: 'Standard', frequency: 'Real-time' } }];
export const MOCK_STORIES = [];

/**
 * EXHAUSTIVE SETTINGS STRUCTURE
 * 
 * Defines the Settings Menu hierarchy.
 * 'isFunctional: false' triggers the new Red "Unavailable" UI style.
 */
export const MOCK_SETTINGS_STRUCTURE = [
  {
    id: 'account_security',
    title: 'Account & Security',
    icon: 'Shield',
    items: [
      { id: 'com.atproto.identity.updateHandle', label: 'Change Handle', type: 'button', icon: 'AtSign', isFunctional: true },
      { id: 'com.atproto.server.updateEmail', label: 'Change Email', type: 'button', icon: 'Mail', isFunctional: true },
      { id: 'com.atproto.server.requestPasswordReset', label: 'Reset Password', type: 'button', icon: 'Key', isFunctional: true },
      { id: 'com.atproto.server.createAppPassword', label: 'App Passwords', type: 'button', icon: 'Lock', isFunctional: true },
      { id: 'deleteSession', label: 'Log Out', type: 'button', icon: 'LogOut', isFunctional: true, danger: true }
    ]
  },
  {
    id: 'privacy_moderation',
    title: 'Privacy & Safety',
    icon: 'EyeOff',
    items: [
      { id: 'app.bsky.actor.defs#adultContentPref.enabled', label: 'Show Adult Content', type: 'toggle', defaultValue: false, icon: 'Eye', isFunctional: true, atpType: 'app.bsky.actor.defs#adultContentPref', atpKey: 'enabled' },
      { id: 'app.bsky.actor.defs#contentLabelPref.visibility', label: 'Content Labeling', type: 'button', icon: 'Filter', isFunctional: true, atpType: 'app.bsky.actor.defs#contentLabelPref' },
      { id: 'app.bsky.actor.defs#mutedWordsPref.items[]', label: 'Muted Words', type: 'button', icon: 'VolumeX', isFunctional: true, atpType: 'app.bsky.actor.defs#mutedWordsPref' },
      { id: 'app.bsky.actor.defs#hiddenPostsPref.items[]', label: 'Hidden Posts', type: 'button', icon: 'EyeOff', isFunctional: true, atpType: 'app.bsky.actor.defs#hiddenPostsPref' },
      { id: 'chat.bsky.actor.declaration.allowIncoming', label: 'Allow DMs From', type: 'value', defaultValue: 'following', options: ['all', 'none', 'following'], icon: 'Mail', isFunctional: true },
      { id: 'app.bsky.actor.defs#verificationPrefs.hideBadges', label: 'Hide Verification Badges', type: 'toggle', defaultValue: false, icon: 'ShieldCheck', isFunctional: true, atpType: 'app.bsky.actor.defs#verificationPrefs', atpKey: 'hideBadges' },
    ]
  },
  {
    id: 'notifications',
    title: 'Notifications',
    icon: 'Bell',
    items: [
      { id: 'app.bsky.notification.preferences.chat.push', label: 'Push: Direct Messages', type: 'toggle', defaultValue: true, icon: 'MessageCircle', isFunctional: true },
      { id: 'app.bsky.notification.preferences.follow.push', label: 'Push: New Followers', type: 'toggle', defaultValue: true, icon: 'UserPlus', isFunctional: true },
      { id: 'app.bsky.notification.preferences.like.push', label: 'Push: Likes', type: 'toggle', defaultValue: true, icon: 'Heart', isFunctional: true },
      { id: 'app.bsky.notification.preferences.mention.push', label: 'Push: Mentions', type: 'toggle', defaultValue: true, icon: 'AtSign', isFunctional: true },
      { id: 'app.bsky.notification.preferences.reply.push', label: 'Push: Replies', type: 'toggle', defaultValue: true, icon: 'MessageSquare', isFunctional: true },
      { id: 'app.bsky.notification.preferences.repost.push', label: 'Push: Reposts', type: 'toggle', defaultValue: true, icon: 'Repeat', isFunctional: true },
      { id: 'app.bsky.notification.preferences.quote.push', label: 'Push: Quotes', type: 'toggle', defaultValue: true, icon: 'Quote', isFunctional: true },
      { id: 'app.bsky.notification.preferences.starterpackJoined.push', label: 'Push: Starter Pack Joins', type: 'toggle', defaultValue: false, icon: 'Package', isFunctional: true }
    ]
  },
  {
    id: 'appearance_feed',
    title: 'Content & Display',
    icon: 'Layout',
    items: [
      { id: 'app.bsky.actor.defs#threadViewPref.sort', label: 'Thread Sort Order', type: 'value', defaultValue: 'newest', options: ['oldest', 'newest', 'most-likes', 'random', 'hotness'], icon: 'ArrowDown', isFunctional: true, atpType: 'app.bsky.actor.defs#threadViewPref', atpKey: 'sort' },
      { id: 'app.bsky.actor.defs#feedViewPref.hideReplies', label: 'Hide Replies', type: 'toggle', defaultValue: false, icon: 'MessageSquare', isFunctional: true, atpType: 'app.bsky.actor.defs#feedViewPref', atpKey: 'hideReplies' },
      { id: 'app.bsky.actor.defs#feedViewPref.hideRepliesByUnfollowed', label: 'Hide Unfollowed Replies', type: 'toggle', defaultValue: true, icon: 'UserX', isFunctional: true, atpType: 'app.bsky.actor.defs#feedViewPref', atpKey: 'hideRepliesByUnfollowed' },
      { id: 'app.bsky.actor.defs#feedViewPref.hideReposts', label: 'Hide Reposts', type: 'toggle', defaultValue: false, icon: 'Repeat', isFunctional: true, atpType: 'app.bsky.actor.defs#feedViewPref', atpKey: 'hideReposts' },
      { id: 'app.bsky.actor.defs#feedViewPref.hideQuotePosts', label: 'Hide Quote Posts', type: 'toggle', defaultValue: false, icon: 'Quote', isFunctional: true, atpType: 'app.bsky.actor.defs#feedViewPref', atpKey: 'hideQuotePosts' },
      { id: 'hideTextOnly', label: 'Hide Text-Only Posts', type: 'toggle', defaultValue: true, icon: 'Type', isFunctional: true },
      { id: 'resetTutorial', label: 'Reset Swipe Tutorial', type: 'button', icon: 'RefreshCcw', isFunctional: true },
      { id: 'app.bsky.actor.defs#savedFeedsPrefV2.items[]', label: 'Manage Saved Feeds', type: 'button', icon: 'List', isFunctional: true, atpType: 'app.bsky.actor.defs#savedFeedsPrefV2' },
    ]
  },
  {
    id: 'profile_visuals',
    title: 'Profile Appearance',
    icon: 'User',
    items: [
      { id: 'app.bsky.actor.profile.displayName', label: 'Display Name', type: 'button', icon: 'Type', isFunctional: true },
      { id: 'app.bsky.actor.profile.description', label: 'Bio / Description', type: 'button', icon: 'Edit3', isFunctional: true },
      { id: 'app.bsky.actor.profile.avatar', label: 'Profile Picture', type: 'button', icon: 'Image', isFunctional: true },
      { id: 'app.bsky.actor.profile.banner', label: 'Banner Image', type: 'button', icon: 'Layout', isFunctional: true },
    ]
  },
  {
    id: 'advanced_danger',
    title: 'Advanced & Danger Zone',
    icon: 'Cpu',
    items: [
      { id: 'app.bsky.actor.defs#bskyAppStatePref', label: 'Internal App State', type: 'button', icon: 'Database', isFunctional: true },
      { id: 'com.atproto.server.deactivateAccount', label: 'Deactivate Account', type: 'button', icon: 'UserMinus', isFunctional: true, danger: true },
      { id: 'com.atproto.server.deleteAccount', label: 'Delete Account', type: 'button', icon: 'Trash2', isFunctional: true, danger: true },
    ]
  }
];
