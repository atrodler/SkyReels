import { User, Post, Comment } from '../types';

export const formatRelativeTime = (dateString: string) => {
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

export const mapProfileToUser = (profile: any): User => ({
   id: profile.did,
   handle: profile.handle,
   displayName: profile.displayName || profile.handle,
   avatarUrl: profile.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.handle)}&background=random`,
   followers: profile.followersCount || 0,
   following: profile.followsCount || 0,
   postsCount: profile.postsCount || 0,
   bannerUrl: profile.banner,
   description: profile.description,
   viewer: profile.viewer,
   chatAllowIncoming: profile.associated?.chat?.allowIncoming,
});

/** Maps a raw AT Proto `PostView` to the app's `Post` type.
 *  Handles three embed shapes: video, images (including gallery), and
 *  record/recordWithMedia (quoted posts). When the parent post has no media
 *  of its own, media is promoted from the quoted post so the feed always
 *  has something visual to show. `aspectRatio` is extracted here so the UI
 *  can pre-size containers before the media loads (zero layout shift). */
export const mapPostToLocal = (postView: any): Post => {
   const record = postView.record as any;
   let imageUrl = '';
   let thumbUrl = '';
   let videoUrl = '';
   let images: string[] = [];
   let imageAlts: string[] = [];
   let aspectRatio: number | undefined;

   // viewRecord (quoted post) uses `embeds[]` (array) instead of `embed` (singular).
   // Normalize to a single `embed` field so all downstream checks work uniformly.
   const embed = postView.embed ?? postView.embeds?.[0] ?? null;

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
      imageUrl = videoEmbed.thumbnail;
      thumbUrl = videoEmbed.thumbnail;
      if (videoEmbed.aspectRatio) {
         aspectRatio = videoEmbed.aspectRatio.width / videoEmbed.aspectRatio.height;
      }
   }

   // --- Extract image embed(s) ---
   if (embed) {
      const embedImages =
         embed.images ??
         embed.media?.images ??
         null;

      if (embedImages && embedImages.length > 0) {
         // Collect all image URLs and alt text for gallery support
         images = embedImages.map((img: any) => img.fullsize || img.thumb || '').filter(Boolean);
         imageAlts = embedImages.map((img: any) => img.alt || '');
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
   if (embed) {
      if (
         embed.$type === 'app.bsky.embed.record#view' &&
         embed.record?.$type === 'app.bsky.embed.record#viewRecord'
      ) {
         const quotedView = embed.record;
         quotedPost = mapPostToLocal({ ...quotedView, record: quotedView.value });
         // record#view = quote with no own media; media will be promoted from quotedPost below
      } else if (embed.$type === 'app.bsky.embed.recordWithMedia#view') {
         const innerRecord = embed.record?.record;
         if (innerRecord && innerRecord.$type === 'app.bsky.embed.record#viewRecord') {
            quotedPost = mapPostToLocal({ ...innerRecord, record: innerRecord.value });
         }
         // recordWithMedia = quoting user provided their own video/images alongside the quote
         quoterHasOwnMedia = true;
      }
   }

   // Promote media from quoted post when the parent has none
   if (!imageUrl && !videoUrl && quotedPost) {
      if (quotedPost.videoUrl) {
         videoUrl = quotedPost.videoUrl;
         imageUrl = quotedPost.imageUrl;
         thumbUrl = quotedPost.thumbUrl;
         if (!aspectRatio && quotedPost.aspectRatio) aspectRatio = quotedPost.aspectRatio;
      } else if (quotedPost.imageUrl) {
         imageUrl = quotedPost.imageUrl;
         thumbUrl = quotedPost.thumbUrl;
         if (!aspectRatio && quotedPost.aspectRatio) aspectRatio = quotedPost.aspectRatio;
         if (quotedPost.images && quotedPost.images.length > 0) images = quotedPost.images;
      }
   }

   return {
      id: postView.uri,
      uri: postView.uri,
      cid: postView.cid,
      author: mapProfileToUser(postView.author),
      text: record.text || '',
      facets: record.facets,
      imageUrl,
      thumbUrl: thumbUrl || imageUrl,
      videoUrl,
      aspectRatio,
      // Only set images array when there are multiple (single-image posts use imageUrl)
      images: images.length > 1 ? images : undefined,
      imageAlts: imageAlts.length > 0 ? imageAlts : undefined,
      likesCount: postView.likeCount || 0,
      commentsCount: postView.replyCount || 0,
      sharesCount: postView.repostCount || 0,
      createdAt: record.createdAt,
      isLiked: !!postView.viewer?.like,
      likeUri: postView.viewer?.like,
      isBookmarked: !!postView.viewer?.bookmarked,
      isReposted: !!postView.viewer?.repost,
      repostUri: postView.viewer?.repost,
      quotedPost,
      quoterHasOwnMedia: quotedPost ? quoterHasOwnMedia : undefined,
      tags: [],
      labels: postView.labels?.map((l: any) => l.val) || [],
      raw: postView,
   };
};

export const mapComment = (threadView: any): Comment => {
   const post = threadView.post;
   const record = post.record as any;
   return {
      id: post.uri,
      uri: post.uri,
      cid: post.cid,
      author: mapProfileToUser(post.author),
      text: record.text,
      facets: record.facets,
      createdAt: formatRelativeTime(record.createdAt),
      likesCount: post.likeCount || 0,
      isLiked: !!post.viewer?.like,
      likeUri: post.viewer?.like,
      replies: threadView.replies?.map((r: any) => mapComment(r)) || []
   };
};
