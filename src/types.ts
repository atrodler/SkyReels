import type { Tick } from './utils/verification';
import type { AppBskyActorDefs, AppBskyFeedDefs, AppBskyGraphDefs, AppBskyNotificationListNotifications, AppBskyRichtextFacet, ComAtprotoLabelDefs } from '@atproto/api';


/** What the app reads from a thrown error (an Error, an XRPC error, a DOMException...). */
export type ErrorLike = { message?: string; name?: string; error?: string; status?: number } | null | undefined;

export interface User {
  id: string; // This will maps to the DID (did:plc:...)
  handle: string;
  displayName: string;
  avatarUrl: string;
  followers: number;
  following: number;
  postsCount?: number;
  bannerUrl?: string;
  description?: string;
  cannotMessage?: boolean; // New property to control Message button visibility
  /** Who may message them (their chat declaration): 'all', 'following' (people they follow) or 'none'. */
  chatAllowIncoming?: string;
  /** Who can add them to a group chat; with none set, the same people who can write to them. */
  chatAllowGroups?: string;
  viewer?: {
    following?: string; // URI of the follow record if the current user follows this person
    followedBy?: string;
    muted?: boolean;
    blockedBy?: boolean;
    blocking?: string;
    /** Muted / blocked through a moderation list I subscribe to (Bluesky's list view: uri, name…). */
    mutedByList?: AppBskyGraphDefs.ListViewBasic;
    blockingByList?: AppBskyGraphDefs.ListViewBasic;
    /** People I follow who follow them (Bluesky sends it with some profiles; raw profile views). */
    knownFollowers?: { count: number; followers: AppBskyActorDefs.ProfileViewBasic[] };
  };
  labels?: ComAtprotoLabelDefs.Label[];
  /** Who verified them, as Bluesky answers it (`tickOf` in src/utils/verification.ts). */
  verification?: AppBskyActorDefs.VerificationState;
  /** When the account was made (ISO). */
  createdAt?: string;
  /** Bluesky answered that the account is turned off by its owner ('deactivated') or taken down by moderation
   *  ('suspended'): nothing else of it can be read (owner 2026-12-18, ProfileStatus). */
  accountStatus?: 'deactivated' | 'suspended';
  /** The links the person shows on their profile (Bluesky's `app.bsky.actor.link` records, in their order;
   *  only in a full profile, `getProfile`). Owner 2026-12-20, docs/specs/profile.md "Profile links". */
  profileLinks?: ProfileLink[];
}

/** One profile link as Bluesky sends it (`app.bsky.actor.defs#profileLinkView`). */
export interface ProfileLink {
  /** The link record, `at://did/app.bsky.actor.link/rkey`. */
  uri: string;
  cid: string;
  url: string;
  title?: string;
  /** The site's icon (an image address), stored with the link when it was saved. */
  icon?: string;
}

/** A custom feed as the app shows it: a saved one (Home's pill, My Feeds, Manage feeds), or one found in
 *  Explore / search / a profile (the feed details drawer). Made in `services/atp.ts`. */
export interface Feed {
  id: string;
  uri: string;
  name?: string;
  description?: string;
  avatar?: string;
  creatorHandle?: string;
  creatorDid?: string;
  creatorName?: string;
  creatorTick?: Tick;
  creatorIsBot?: boolean;
  creatorAvatar?: string;
  likeCount?: number;
  subscribers?: string;
  cid?: string;
  /** The service that runs it (e.g. did:web:skyfeed.me). */
  serviceDid?: string;
  acceptsInteractions?: boolean;
  contentMode?: string;
  labels?: string[];
  icon?: string;
  type?: string;
  created?: string;
  /** My like of it, and (saved feeds) whether it is saved / pinned on Home. */
  viewerState?: { like?: string; isPinned?: boolean; isSaved?: boolean };
  /** Home's Following tab as it shows in Manage feeds (FeedInfoModal shows its own view for it). */
  kind?: 'following';
}

export interface StoryGroup {
  user: User;
  stories: Post[];
  totalCount: number;
  lastUpdated: string;
}

interface StoryMeta {
  index: number;
  total: number;
  prevPostId?: string;
  nextPostId?: string;
  nextUserPostId?: string;
  prevUserResumePostId?: string;
  userStoryIds?: string[];
  prevUser?: User;
  nextUser?: User;
  upcomingUsers?: { user: User; jumpId: string }[];
}

export type QuoteTarget =
  | { kind: 'gone'; reason: 'deleted' | 'blocked' | 'detached' }
  | { kind: 'feed' | 'list' | 'pack'; uri: string; name: string; by?: string; avatar?: string; likes?: number };

export interface Post {
  id: string; // Maps to the AT Proto URI
  uri: string; // Explicit URI for API calls (Required for Real Data)
  cid: string; // Content ID (Version hash) for API calls (Required for Real Data)
  /** The pinned post at the top of its author's profile (author feed, reasonPin). */
  isPinned?: boolean;
  author: User;
  text: string;
  facets?: AppBskyRichtextFacet.Main[]; // Rich text facets (links, mentions)
  videoUrl?: string;
  imageUrl: string;
  // Fix: Added missing thumbUrl property to Post interface to resolve property access errors in SearchTab and atp services
  thumbUrl?: string;
  images?: string[];
  /** Gallery only, aligned with `images`: Bluesky's small copy of each photo and its shape (width / height). */
  imageThumbs?: string[];
  imageRatios?: (number | undefined)[];
  imageAlts?: string[];
  aspectRatio?: number;
  likesCount: number;
  commentsCount: number;
  sharesCount: number; // Reposts
  /** Bluesky's estimate of how many times it was seen: sent only to the post's author, and only for newer posts. */
  viewsCount?: number;
  createdAt: string;
  isLiked: boolean;
  likeUri?: string; // URI of the like record if liked by viewer
  /** Saved by me (Bluesky's own private bookmarks, `viewer.bookmarked`). */
  isBookmarked?: boolean;
  isReposted?: boolean;
  repostUri?: string; // URI of the repost record if reposted by viewer
  repostedBy?: User; // User who reposted this post (if applicable)
  quotedPost?: Post; // Embedded quoted post
  quoterHasOwnMedia?: boolean; // true when the quoting user provided their own media (recordWithMedia embed)
  /** A quote whose target isn't a readable post (design Q1, owner 2026-12-16): gone (deleted, blocked,
   *  removed by its author) or a feed / list / starter pack shared like a quote. */
  quoteTarget?: QuoteTarget;
  /** The post this one answers is by this account (from the reply's parent address); used for a quoted reply. */
  replyToDid?: string;
  /** In a feed, a reposted reply: the post that starts its thread (opened from "Reply in @x's thread"). */
  threadRoot?: Post;
  tags: string[];
  /** The languages the author tagged the post with (BCP-47, e.g. "en"). */
  langs?: string[];
  labels?: string[]; // Added for content moderation/filtering
  storyMeta?: StoryMeta; // Added for Story Logic
  /** The post as Bluesky sent it (a quoted post's view, its `value` given as `record`, looks the same): moderation
   *  (`moderatePost`) needs all of it. */
  raw?: AppBskyFeedDefs.PostView;
  /** In a feed, a reply: who it answers (for the Following feed's reply filters). */
  feedReply?: { parentAuthorDid?: string; parentAuthorFollowed: boolean };
  /** In the Following feed: when the item reached the timeline (ISO), the repost's time for a repost — what "Time" sorts by. */
  feedSortAt?: string;
  /** Profile → Replies: the post this one answers (null when it was deleted or can't be seen), and
   *  whose thread it is in when that post is itself a reply (`threadAuthor`). */
  replyParent?: { post: Post | null; threadAuthor?: string };
  /** Set by moderation: the media is covered by this warning until tapped. */
  contentWarning?: string;
  /** Explore: the community feed this post came from (services/exploreTopics.ts). */
  exploreSource?: { uri: string; name: string };
  /** The custom feed that served this post, with its feedContext / reqId (services/feedFeedback.ts). */
  feedOrigin?: { feedUri: string; feedContext?: string; reqId?: string };
}

export interface Comment {
  id: string;
  uri?: string;
  cid?: string;
  author: User;
  text: string;
  facets?: AppBskyRichtextFacet.Main[]; // Rich text facets
  createdAt: string;
  replies?: Comment[];
  likesCount?: number;
  isLiked?: boolean;
  likeUri?: string;
  imageUrl?: string;
  videoUrl?: string; // Added to support GIFs/Videos in comments
  /** The reply's own date (ISO); `createdAt` is already written as "10m ago". */
  createdIso?: string;
  /** Photos (1-4), each with its description. */
  media?: CommentMedia[];
  /** A link with its preview card (not a GIF). */
  external?: { uri: string; title: string; description?: string; thumb?: string };
  /** A quoted post; null when it was deleted or can't be seen. */
  quote?: Post | null;
  isBookmarked?: boolean;
  /** The original PostView (moderation, sharing). */
  /** Bluesky's post view of the reply. */
  raw?: AppBskyFeedDefs.PostView;
  /** The post it answered is gone (deleted, or from a blocked account): it hangs from the thread's
   *  first post with a note saying so (owner 2026-12-12). */
  parentGone?: 'deleted' | 'blocked';
}

/** One photo, video or GIF in a reply. */
export interface CommentMedia {
  kind: 'image' | 'video' | 'gif';
  /** Small picture (a video's poster). */
  thumb: string;
  /** Full picture, a GIF's address or a video's HLS playlist. */
  url: string;
  alt?: string;
  /** width / height */
  aspectRatio?: number;
}

/** The post a notification is about, as shown in the notifications panel. */
export interface NotificationPost {
  uri: string;
  text: string;
  /** Picture (or video still) of the post, when it has one. */
  thumb?: string;
  isMine: boolean;
  isReply: boolean;
  authorName: string;
  replyCount: number;
  likeCount: number;
}

export interface Notification {
  id: string;
  /** COMMENT = a reply; MENTION = someone mentioned me; POST = a new post from someone I get notified about. */
  type: 'LIKE' | 'COMMENT' | 'FOLLOW' | 'REPOST' | 'QUOTE' | 'MENTION' | 'POST' | 'STARTERPACK' | 'VERIFIED' | 'OTHER';
  user: User;
  text?: string;
  postImage?: string;
  createdAt: string;
  /** ISO time Bluesky indexed it (sorting, short times). */
  indexedAt?: string;
  isRead?: boolean;
  subjectUri?: string;
  /** Liked / reposted through my repost of the post. */
  via?: boolean;
  /** The post it is about (grouping): mine for likes, reposts, replies, quotes; theirs for a mention or a new post. */
  postUri?: string;
  post?: NotificationPost;
  /** This notification's own post (a reply, quote, mention): its replies and likes. */
  own?: NotificationPost;
  /** The post it is about is gone: deleted, or from a blocked account. */
  postGone?: 'deleted' | 'blocked';
  /** When it is gone: the post that started its thread (still there), and whether the gone one was mine. */
  goneRoot?: NotificationPost;
  goneMine?: boolean;
  /** Bluesky's notification, for the moderation rules (`moderateNotificationItem`). */
  raw?: AppBskyNotificationListNotifications.Notification;
}

// Chat Types
export interface ChatMessage {
  id: string;
  text: string;
  sender: {
    did: string;
    /** Who wrote it, when Bluesky says (always in a group). */
    user?: User;
  };
  sentAt: string;
  isSelf?: boolean; // Helper for UI
  /** ISO date (groups messages and shows the time). */
  sentAtIso?: string;
  /** Reactions, oldest first: the emoji and whether I sent it. */
  reactions?: { value: string; mine: boolean }[];
  /** A shared post (record embed), shown as a mini reel. */
  post?: Post;
  deleted?: boolean;
  /** Not a message but something that happened in a group ("Mateo added Sofi"). */
  notice?: ChatNoticeKind;
  /** The message this one answers. */
  replyTo?: { text: string; name?: string; user?: User };
}
export type ChatNoticeKind = 'joined' | 'left' | 'renamed' | 'closed' | 'opened' | 'link' | 'other';

/** The link anyone can use to come into a group. */
export interface GroupLink {
  code: string;
  enabled: boolean;
  /** The owner approves each person. */
  requireApproval: boolean;
  /** Only people the owner follows. */
  followedOnly: boolean;
}

/** What a group chat has and a chat with one person doesn't (docs/specs/messages.md, *Group chats*). */
export interface GroupInfo {
  name: string;
  memberCount: number;
  memberLimit: number;
  createdAt: string;
  /** Closed: nobody can write. `ended` = closed for good. */
  closed: boolean;
  ended: boolean;
  /** Closed by the moderators: the owner can't open it. */
  closedByModerators: boolean;
  /** I am its owner. */
  mine: boolean;
  owner?: User;
  /** Some of its people, without me (Bluesky sends only a few): its picture. */
  people: User[];
  /** Who added me. */
  addedBy?: User;
  link?: GroupLink;
  /** People waiting to come in (only the owner sees it; 21 = more than 20). */
  joinRequests: number;
}
export interface GroupMember { user: User; isOwner: boolean; addedBy?: User }

export interface Conversation {
  id: string;
  /** The other person. In a group, a stand-in with the group's name whose id is no account's. */
  peer: User;
  group?: GroupInfo;
  /** In a group: who wrote the last message. */
  lastMessageBy?: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  messages?: ChatMessage[];
  rev: string; // Revision string for syncing
  /** ISO date of the last message (groups the list by day). */
  lastMessageDate?: string;
  /** The last message was sent by me ("You: " in the list). */
  lastMessageMine?: boolean;
  /** The last message's id, for "Report conversation" (owner 2026-12-16). */
  lastMessageId?: string;
  /** The last message shares a post (clapperboard icon in the list). */
  lastMessageIsPost?: boolean;
  muted?: boolean;
  /** 'request' = someone I don't follow wrote first and I haven't accepted yet. */
  status?: string;
}
