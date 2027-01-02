import type { AppBskyFeedDefs } from '@atproto/api';
import { avatarOr } from '../utils/defaultAvatar';
import { User, Post, Comment, CommentMedia, QuoteTarget } from '../types';

/** When a post was made. Its author writes `createdAt` and may give any date: one after Bluesky received the post is
 *  false, so that moment counts (Bluesky's own rule, docs/specs/bluesky-platform.md). An older date stays (posts brought
 *  from another network). */
export const postDate = (createdAt: string | undefined, indexedAt: string | undefined) => {
   const seen = Date.parse(indexedAt ?? '');
   return Number.isNaN(seen) || Date.parse(createdAt ?? '') <= seen ? createdAt : indexedAt;
};

export const formatRelativeTime = (dateString: string | undefined) => {
   if (!dateString) return '';
   const date = new Date(dateString);
   const now = new Date();
   const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

   if (seconds < 60) return 'just now';
   const minutes = Math.floor(seconds / 60);
   if (minutes < 60) return `${minutes}m ago`;
   const hours = Math.floor(minutes / 60);
   if (hours < 24) return `${hours}h ago`;
   const days = Math.floor(hours / 24);
   if (days < 7) return `${days}d ago`;
   const weeks = Math.floor(days / 7);
   return `${weeks}w ago`;
};

/** "2h", "3d", "now": short times (comments drawer, a profile's Replies). Takes an ISO date, a Date or text already relative. */
export const shortTime = (value: string | Date | null | undefined) => {
   const iso = value instanceof Date ? value.toISOString() : String(value || '');
   if (!/^\d{4}-\d{2}-\d{2}T/.test(iso)) return iso.replace(' ago', '').replace('just now', 'now');
   return formatRelativeTime(iso).replace(' ago', '').replace('just now', 'now');
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/**
 * A notification's time (owner 2026-12-12): now, minutes, hours, days (under 7), weeks (up to 4),
 * months (up to 11), then the month and year ("Feb 2024").
 */
export const notifTime = (iso: string | undefined, now: Date = new Date()) => {
   const date = iso ? new Date(iso) : null;
   if (!date || isNaN(date.getTime())) return '';
   const min = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 60000));
   const days = Math.floor(min / 1440);
   if (min < 1) return 'now';
   if (min < 60) return `${min}m`;
   if (min < 1440) return `${Math.floor(min / 60)}h`;
   if (days < 7) return `${days}d`;
   if (days < 35) return `${Math.floor(days / 7)}w`;
   const months = (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth() - (now.getDate() < date.getDate() ? 1 : 0);
   if (months < 12) return `${Math.max(1, months)}mo`;
   return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
};

/**
 * A post's day and how long ago, for search results (owner 2026-12-09): "Dec 2 · 1w"; the year when it
 * isn't this one ("Mar 3, 2025 · 9mo"). Ago: now, m, h, d, w (under 5 weeks), mo, y.
 */
export const dayAndAgo = (iso: string | undefined, now: Date = new Date()) => {
   const date = iso ? new Date(iso) : null;
   if (!date || isNaN(date.getTime())) return '';
   const day = `${MONTHS[date.getMonth()]} ${date.getDate()}${date.getFullYear() !== now.getFullYear() ? `, ${date.getFullYear()}` : ''}`;
   const min = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 60000));
   const days = Math.floor(min / 1440);
   const ago = min < 1 ? 'now' : min < 60 ? `${min}m` : min < 1440 ? `${Math.floor(min / 60)}h` : days < 7 ? `${days}d`
      : days < 35 ? `${Math.floor(days / 7)}w` : days < 365 ? `${Math.max(1, Math.floor(days / 30))}mo` : `${Math.floor(days / 365)}y`;
   return `${day} · ${ago}`;
};

/** Short numbers: 980, 1.8K, 12K, 3.4M. */
export const compactNumber = (n: number) => n < 1000 ? String(n)
   : n < 1_000_000 ? `${(n / 1000).toFixed(n < 10_000 ? 1 : 0).replace(/\.0$/, '')}K`
   : `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;

/** What the mappers read from a profile Bluesky sends (any of its profile views, also a chat member). */
export interface RawProfile {
   did: string;
   handle: string;
   displayName?: string;
   avatar?: string;
   banner?: string;
   description?: string;
   followersCount?: number;
   followsCount?: number;
   postsCount?: number;
   viewer?: User['viewer'];
   associated?: { chat?: { allowIncoming?: string; allowGroupInvites?: string } };
   labels?: User['labels'];
   verification?: User['verification'];
   /** When the account was made. */
   createdAt?: string;
   /** Only in a full profile (profileViewDetailed). */
   links?: { uri: string; cid: string; url: string; title?: string; icon?: string }[];
}

type Ratio = { width: number; height: number };
/** What the mappers read from an embed view; Bluesky sends one of several kinds, told apart by `$type`. */
export interface RawEmbed {
   $type?: string;
   /** Video (Bluesky always sends its playlist). */
   playlist: string;
   thumbnail?: string;
   alt?: string;
   aspectRatio?: Ratio;
   /** Pictures. */
   images?: { thumb: string; fullsize: string; alt: string; aspectRatio?: Ratio }[];
   /** A gallery's pictures (`app.bsky.embed.gallery`, up to 10, Bluesky 1.123): read them with `picturesOf`. */
   items?: { thumbnail?: string; fullsize?: string; alt?: string; aspectRatio?: Ratio }[];
   /** A link card. */
   external?: { uri: string; title: string; description: string; thumb?: string };
   /** A quote with media: the media. */
   media?: RawEmbed;
   /** A quote: what it points at. */
   record?: RawEmbedRecord;
}
/** What a quote points at: a post (`#viewRecord`), a gone one, a feed, a list, a starter pack; in a quote with media,
 *  one more level (`record.record`). */
interface RawEmbedRecord extends Partial<Omit<RawPost, 'record'>> {
   $type?: string;
   value?: unknown;
   displayName?: string;
   name?: string;
   avatar?: string;
   likeCount?: number;
   creator?: { handle?: string };
   record?: RawEmbedRecord;
}
/** What the mappers read from a post's record (Bluesky types it as an open object). */
export interface RawPostRecord {
   text?: string;
   facets?: Post['facets'];
   langs?: unknown;
   createdAt?: string;
   reply?: { parent?: { uri?: unknown }; root?: { uri?: string } };
}
/** A post as Bluesky sends it (`PostView`), or a quoted one (`viewRecord`, its `value` given as `record`). */
export interface RawPost {
   uri: string;
   cid: string;
   author: RawProfile;
   record?: unknown;
   embed?: unknown;
   embeds?: unknown[];
   likeCount?: number;
   replyCount?: number;
   repostCount?: number;
   viewCount?: number;
   /** When Bluesky first saw it. */
   indexedAt?: string;
   viewer?: { like?: string; repost?: string; bookmarked?: boolean };
   labels?: { val: string }[];
}
/** One node of a thread (`getPostThread`): a post with its replies, or a missing / blocked one. */
export interface RawThreadNode {
   post?: RawPost;
   parent?: unknown;
   replies?: unknown[];
}

let isForSignedOut = false;
/** From now on what is read is for somebody without an account: people can ask Bluesky not to be shown to them. */
export const mapForSignedOut = () => { isForSignedOut = true; };
const isSignedInOnly = (p: RawProfile | undefined) => isForSignedOut && !!p?.labels?.some((l) => l.val === '!no-unauthenticated' && !l.neg);

export const mapProfileToUser = (profile: RawProfile): User => ({
   id: profile.did,
   handle: profile.handle,
   displayName: profile.displayName || profile.handle,
   avatarUrl: avatarOr(profile.avatar),
   followers: profile.followersCount || 0,
   following: profile.followsCount || 0,
   postsCount: profile.postsCount || 0,
   bannerUrl: profile.banner,
   description: profile.description,
   viewer: profile.viewer,
   chatAllowIncoming: profile.associated?.chat?.allowIncoming,
   chatAllowGroups: profile.associated?.chat?.allowGroupInvites ?? profile.associated?.chat?.allowIncoming,
   /** For the moderation rules (`isProfileFiltered`). */
   labels: profile.labels,
   ...(isSignedInOnly(profile) ? { accountStatus: 'signedInOnly' as const } : {}),
   verification: profile.verification,
   createdAt: profile.createdAt,
   ...(profile.links ? { profileLinks: profile.links.filter((l) => l.url).map(({ uri, cid, url, title, icon }) => ({ uri, cid, url, title: title || undefined, icon })) } : {}),
});

/** The pictures of an embed, whichever of Bluesky's two ways it brings them in: `images` (up to 4) or a gallery. */
export const picturesOf = (embed: RawEmbed | undefined): RawEmbed['images'] =>
   embed?.$type === 'app.bsky.embed.gallery#view'
      // A gallery may bring other kinds of items one day: only pictures are taken.
      ? embed.items?.filter((i) => i.fullsize || i.thumbnail).map((i) => ({
         thumb: i.thumbnail || i.fullsize!, fullsize: i.fullsize || i.thumbnail!, alt: i.alt || '', aspectRatio: i.aspectRatio,
      }))
      : embed?.images;

/** What a quote embed points at when it isn't a readable post: a post that is gone (deleted, from a
 *  blocked account, or detached by its author) or a feed / list / starter pack shared like a quote. */
const quoteTargetOf = (embed: RawEmbed | null): QuoteTarget | undefined => {
   const view = embed?.$type === 'app.bsky.embed.record#view' ? embed.record
      : embed?.$type === 'app.bsky.embed.recordWithMedia#view' ? embed.record?.record : undefined;
   switch (view?.$type) {
      case 'app.bsky.embed.record#viewNotFound': return { kind: 'gone', reason: 'deleted' };
      case 'app.bsky.embed.record#viewBlocked': return { kind: 'gone', reason: 'blocked' };
      case 'app.bsky.embed.record#viewDetached': return { kind: 'gone', reason: 'detached' };
      case 'app.bsky.feed.defs#generatorView':
         return { kind: 'feed', uri: view.uri!, name: view.displayName || 'Feed', by: view.creator?.handle, avatar: view.avatar, likes: view.likeCount };
      case 'app.bsky.graph.defs#listView':
         return { kind: 'list', uri: view.uri!, name: view.name || 'List', by: view.creator?.handle, avatar: view.avatar };
      case 'app.bsky.graph.defs#starterPackViewBasic':
         return { kind: 'pack', uri: view.uri!, name: view.record?.name || 'Starter pack', by: view.creator?.handle };
      default: return undefined;
   }
};

/** Maps a raw AT Proto `PostView` to the app's `Post` type.
 *  Handles three embed shapes: video, images (including gallery), and
 *  record/recordWithMedia (quoted posts). When the parent post has no media
 *  of its own, media is promoted from the quoted post so the feed always
 *  has something visual to show. `aspectRatio` is extracted here so the UI
 *  can pre-size containers before the media loads (zero layout shift). */
export const mapPostToLocal = (postView: RawPost): Post => {
   const record = postView.record as RawPostRecord;
   let imageUrl = '';
   let thumbUrl = '';
   let videoUrl = '';
   let images: string[] = [];
   let imageThumbs: string[] = [];
   let imageRatios: (number | undefined)[] = [];
   let imageAlts: string[] = [];
   let aspectRatio: number | undefined;

   // viewRecord (quoted post) uses `embeds[]` (array) instead of `embed` (singular).
   // Normalize to a single `embed` field so all downstream checks work uniformly.
   const embed = (postView.embed ?? postView.embeds?.[0] ?? null) as RawEmbed | null;

   // --- Extract video embed ---
   // Video can live directly on embed (plain video post) OR under embed.media
   // (quote post with own video: recordWithMedia#view shape).
   const videoEmbed =
      embed?.$type === 'app.bsky.embed.video#view'
         ? embed
         : embed?.$type === 'app.bsky.embed.recordWithMedia#view' &&
           embed.media?.$type === 'app.bsky.embed.video#view'
         ? embed.media
         : null;
   if (videoEmbed) {
      videoUrl = videoEmbed.playlist;
      imageUrl = videoEmbed.thumbnail!;
      thumbUrl = videoEmbed.thumbnail!;
      if (videoEmbed.aspectRatio) {
         aspectRatio = videoEmbed.aspectRatio.width / videoEmbed.aspectRatio.height;
      }
   }

   // --- Extract image embed(s) ---
   if (embed) {
      const embedImages =
         picturesOf(embed) ??
         picturesOf(embed.media);

      if (embedImages && embedImages.length > 0) {
         // Collect all image URLs and alt text for gallery support
         const shown = embedImages.filter((img) => img.fullsize || img.thumb);
         images = shown.map((img) => img.fullsize || img.thumb);
         imageThumbs = shown.map((img) => img.thumb || img.fullsize);
         imageRatios = shown.map((img) => (img.aspectRatio?.width ?? 0) > 0 && (img.aspectRatio?.height ?? 0) > 0 ? img.aspectRatio!.width / img.aspectRatio!.height : undefined);
         imageAlts = embedImages.map((img) => img.alt || '');
         imageUrl = imageUrl || images[0];
         thumbUrl = thumbUrl || embedImages[0].thumb || images[0];
         if (!aspectRatio && embedImages[0].aspectRatio) {
            aspectRatio = embedImages[0].aspectRatio.width / embedImages[0].aspectRatio.height;
         }
      } else if (embed.external?.thumb) {
         imageUrl = imageUrl || embed.external.thumb;
         thumbUrl = thumbUrl || embed.external.thumb;
      }
   }

   // --- Extract quoted post ---
   let quotedPost: Post | undefined;
   let quoterHasOwnMedia = false;
   let quoteTarget = quoteTargetOf(embed);
   if (embed) {
      if (
         embed.$type === 'app.bsky.embed.record#view' &&
         embed.record?.$type === 'app.bsky.embed.record#viewRecord'
      ) {
         const quotedView = embed.record;
         quotedPost = mapPostToLocal({ ...quotedView, record: quotedView.value } as RawPost);
         // record#view = quote with no own media; media will be promoted from quotedPost below
      } else if (embed.$type === 'app.bsky.embed.recordWithMedia#view') {
         const innerRecord = embed.record?.record;
         if (innerRecord && innerRecord.$type === 'app.bsky.embed.record#viewRecord') {
            quotedPost = mapPostToLocal({ ...innerRecord, record: innerRecord.value } as RawPost);
         }
         // recordWithMedia = quoting user provided their own video/images alongside the quote
         quoterHasOwnMedia = true;
      }
   }

   if (quotedPost?.author.accountStatus === 'signedInOnly') {
      quotedPost = undefined;
      quoteTarget = { kind: 'gone', reason: 'signed-in-only' };
   }

   // Promote media from quoted post when the parent has none
   if (!imageUrl && !videoUrl && quotedPost) {
      if (quotedPost.videoUrl) {
         videoUrl = quotedPost.videoUrl;
         imageUrl = quotedPost.imageUrl!;
         thumbUrl = quotedPost.thumbUrl!;
         if (!aspectRatio && quotedPost.aspectRatio) aspectRatio = quotedPost.aspectRatio;
      } else if (quotedPost.imageUrl) {
         imageUrl = quotedPost.imageUrl!;
         thumbUrl = quotedPost.thumbUrl!;
         if (!aspectRatio && quotedPost.aspectRatio) aspectRatio = quotedPost.aspectRatio;
         if (quotedPost.images && quotedPost.images.length > 0) {
            images = quotedPost.images;
            imageThumbs = quotedPost.imageThumbs || [];
            imageRatios = quotedPost.imageRatios || [];
         }
      }
   }

   return {
      id: postView.uri,
      uri: postView.uri,
      cid: postView.cid,
      author: mapProfileToUser(postView.author),
      text: record.text || '',
      facets: record.facets,
      langs: Array.isArray(record.langs) ? record.langs.filter((l: unknown) => typeof l === 'string') : undefined,
      imageUrl,
      thumbUrl: thumbUrl || imageUrl,
      videoUrl,
      aspectRatio,
      // Only set images array when there are multiple (single-image posts use imageUrl)
      images: images.length > 1 ? images : undefined,
      // Aligned with `images`: the small copy and the shape of each (see utils/imageSize.ts).
      imageThumbs: images.length > 1 ? imageThumbs : undefined,
      imageRatios: images.length > 1 ? imageRatios : undefined,
      imageAlts: imageAlts.length > 0 ? imageAlts : undefined,
      likesCount: postView.likeCount || 0,
      commentsCount: postView.replyCount || 0,
      sharesCount: postView.repostCount || 0,
      viewsCount: postView.viewCount || undefined,
      createdAt: postDate(record.createdAt, postView.indexedAt)!,
      isLiked: !!postView.viewer?.like,
      likeUri: postView.viewer?.like,
      isBookmarked: !!postView.viewer?.bookmarked,
      isReposted: !!postView.viewer?.repost,
      repostUri: postView.viewer?.repost,
      quotedPost,
      quoterHasOwnMedia: quotedPost || quoteTarget ? (quoterHasOwnMedia || embed?.$type === 'app.bsky.embed.recordWithMedia#view') : undefined,
      ...(quoteTarget ? { quoteTarget } : {}),
      ...(typeof record.reply?.parent?.uri === 'string' && record.reply.parent.uri.startsWith('at://')
         ? { replyToDid: record.reply.parent.uri.slice(5).split('/')[0] } : {}),
      tags: [],
      labels: postView.labels?.map((l) => l.val) || [],
      raw: postView as AppBskyFeedDefs.PostView,
   };
};

/** The photos / video / GIF of a post view's embed (also the media of a quote with media). */
const commentMediaOf = (embed: RawEmbed | undefined): CommentMedia[] => {
   if (!embed) return [];
   const media = embed.$type === 'app.bsky.embed.recordWithMedia#view' ? embed.media : embed;
   const pictures = picturesOf(media);
   if (pictures) {
      return pictures.map((img) => ({
         kind: 'image' as const, thumb: img.thumb || img.fullsize, url: img.fullsize || img.thumb, alt: img.alt || undefined,
         aspectRatio: img.aspectRatio ? img.aspectRatio.width / img.aspectRatio.height : undefined,
      }));
   }
   if (media?.$type === 'app.bsky.embed.video#view') {
      return [{ kind: 'video', thumb: media.thumbnail || '', url: media.playlist, alt: media.alt || undefined,
         aspectRatio: media.aspectRatio ? media.aspectRatio.width / media.aspectRatio.height : undefined }];
   }
   const ext = media?.$type === 'app.bsky.embed.external#view' ? media.external : null;
   const shown = ext?.uri ? externalImageOf(ext.uri) : null;
   if (shown) {
      return [{ kind: shown.gif ? 'gif' : 'image', thumb: ext!.thumb || shown.url, url: shown.url, alt: ext!.title || undefined, aspectRatio: shown.aspectRatio }];
   }
   return [];
};

/**
 * A link that is itself a picture, shown in the reply instead of a link card: Bluesky's GIFs (Tenor's
 * .gif files, with the size in ?hh=&ww=), GIPHY GIFs (also their page links, whose id gives the file)
 * and any direct link to a .gif / .png / .jpg / .webp file. Null for any other link.
 */
const externalImageOf = (uri: string): { url: string; gif: boolean; aspectRatio?: number } | null => {
   let u: URL;
   try { u = new URL(uri); } catch { return null; }
   if (u.protocol !== 'https:') return null;
   const host = u.hostname.toLowerCase();
   if (host === 'media.tenor.com') {
      const w = Number(u.searchParams.get('ww')), h = Number(u.searchParams.get('hh'));
      return { url: uri.split('?')[0], gif: true, aspectRatio: w && h ? w / h : undefined };
   }
   if (host === 'giphy.com' || host === 'www.giphy.com') {
      const id = u.pathname.match(/^\/(?:gifs|stickers)\/(?:[^/]*-)?([A-Za-z0-9]+)\/?$/)?.[1];
      return id ? { url: `https://i.giphy.com/${id}.gif`, gif: true } : null;
   }
   if (/^(media\d*\.giphy\.com|i\.giphy\.com)$/.test(host)) {
      const id = u.pathname.match(/^\/media\/(?:v1\.[^/]+\/)?([A-Za-z0-9]+)\//)?.[1] ?? u.pathname.match(/^\/([A-Za-z0-9]+)\.(gif|webp)$/)?.[1];
      const w = Number(u.searchParams.get('ww')), h = Number(u.searchParams.get('hh'));
      return id ? { url: `https://i.giphy.com/${id}.gif`, gif: true, aspectRatio: w && h ? w / h : undefined } : null;
   }
   const ext = u.pathname.toLowerCase().match(/\.(gif|png|jpe?g|webp)$/)?.[1];
   if (!ext) return null;
   // KLIPY's GIFs (and others posted Bluesky's way) carry their size in ?hh=&ww=.
   const w = Number(u.searchParams.get('ww')), h = Number(u.searchParams.get('hh'));
   return { url: uri, gif: ext === 'gif', aspectRatio: w && h ? w / h : undefined };
};

/** A post quoted in a reply's embed: the post, null if it can't be shown, undefined if none. */
const commentQuoteOf = (embed: RawEmbed | undefined): Post | null | undefined => {
   const rec = embed?.$type === 'app.bsky.embed.record#view' ? embed.record
      : embed?.$type === 'app.bsky.embed.recordWithMedia#view' ? embed.record?.record : undefined;
   if (!rec) return undefined;
   if (rec.$type === 'app.bsky.embed.record#viewRecord') {
      if (isSignedInOnly(rec.author)) return null;
      try { return mapPostToLocal({ ...rec, record: rec.value } as RawPost); } catch { return null; }
   }
   if (/#view(NotFound|Blocked|Detached)$/.test(rec.$type || '')) return null;
   return undefined; // a feed, list... quoted: not a post
};

const isThreadPost = (node: unknown): node is RawThreadNode => !!(node as RawThreadNode | undefined)?.post?.record && !!(node as RawThreadNode | undefined)?.post?.author;

export const mapComment = (threadView: RawThreadNode): Comment => {
   const post = threadView.post!;
   const record = post.record as RawPostRecord;
   const embed = post.embed as RawEmbed | undefined;
   const media = commentMediaOf(embed);
   const ext = embed?.$type === 'app.bsky.embed.external#view' && media.length === 0 ? embed.external : null;
   return {
      id: post.uri,
      uri: post.uri,
      cid: post.cid,
      author: mapProfileToUser(post.author),
      text: record.text!,
      facets: record.facets,
      createdAt: formatRelativeTime(postDate(record.createdAt, post.indexedAt)),
      createdIso: postDate(record.createdAt, post.indexedAt),
      likesCount: post.likeCount || 0,
      isLiked: !!post.viewer?.like,
      likeUri: post.viewer?.like,
      isBookmarked: !!post.viewer?.bookmarked,
      media: media.length ? media : undefined,
      imageUrl: media[0]?.thumb,
      external: ext?.uri ? { uri: ext.uri, title: ext.title || ext.uri, description: ext.description || undefined, thumb: ext.thumb || undefined } : undefined,
      quote: commentQuoteOf(embed),
      raw: post as AppBskyFeedDefs.PostView,
      // Deleted / blocked replies come as other kinds of nodes: left out.
      replies: (threadView.replies || []).filter(isThreadPost).map((r) => mapComment(r)),
   };
};
