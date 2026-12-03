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

