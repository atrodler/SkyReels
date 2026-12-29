import { describe, expect, it } from 'vitest';
import { compactNumber, dayAndAgo, mapComment, mapPostToLocal, mapProfileToUser, notifTime, postDate, shortTime } from '../../src/services/mappers';

// Shapes as Bluesky sends them (app.bsky.feed.defs#postView and the embed views).
const author = { did: 'did:plc:ana', handle: 'ana.bsky.social', displayName: 'Ana', avatar: 'https://cdn.bsky.app/a.jpg', followersCount: 12, followsCount: 3 };
const postView = (extra: any = {}) => ({
    uri: 'at://did:plc:ana/app.bsky.feed.post/1', cid: 'bafy1', author,
    record: { $type: 'app.bsky.feed.post', text: 'Hello', createdAt: '2026-12-01T10:00:00.000Z' },
    likeCount: 5, replyCount: 2, repostCount: 1, indexedAt: '2026-12-01T10:00:01.000Z', ...extra,
});
const image = (n: number, w = 1000, h = 1250) => ({
    thumb: `https://cdn.bsky.app/img/feed_thumbnail/${n}.jpg`, fullsize: `https://cdn.bsky.app/img/feed_fullsize/${n}.jpg`,
    alt: `photo ${n}`, aspectRatio: { width: w, height: h },
});
const imagesEmbed = (...imgs: any[]) => ({ $type: 'app.bsky.embed.images#view', images: imgs });
const videoEmbed = { $type: 'app.bsky.embed.video#view', cid: 'v', playlist: 'https://video.bsky.app/v/playlist.m3u8', thumbnail: 'https://video.bsky.app/v/thumb.jpg', aspectRatio: { width: 1080, height: 1920 } };
const quoted = (embeds: any[] = []) => ({
    $type: 'app.bsky.embed.record#viewRecord', uri: 'at://did:plc:bo/app.bsky.feed.post/9', cid: 'bafy9',
    author: { did: 'did:plc:bo', handle: 'bo.test' }, value: { text: 'Quoted', createdAt: '2026-11-30T00:00:00.000Z' }, embeds,
});

describe('mapProfileToUser', () => {
    it('keeps the profile as Bluesky sent it', () => {
        const u = mapProfileToUser({ ...author, banner: 'b.jpg', description: 'Bio', associated: { chat: { allowIncoming: 'following' } } });
        expect(u).toMatchObject({ id: 'did:plc:ana', handle: 'ana.bsky.social', displayName: 'Ana', avatarUrl: author.avatar, followers: 12, following: 3, bannerUrl: 'b.jpg', description: 'Bio', chatAllowIncoming: 'following' });
    });
    it('uses the handle when there is no display name', () => {
        expect(mapProfileToUser({ did: 'did:plc:x', handle: 'x.test' }).displayName).toBe('x.test');
    });
});

describe('mapPostToLocal', () => {
    it('maps a text post', () => {
        const p = mapPostToLocal(postView({ viewer: { like: 'at://like/1', repost: 'at://repost/1', bookmarked: true }, labels: [{ val: 'nudity' }] }));
        expect(p).toMatchObject({ id: postView().uri, text: 'Hello', likesCount: 5, commentsCount: 2, sharesCount: 1, isLiked: true, likeUri: 'at://like/1', isReposted: true, isBookmarked: true, labels: ['nudity'], imageUrl: '', videoUrl: '' });
        expect(p.author.handle).toBe('ana.bsky.social');
    });
    it('one photo: its full size, its thumbnail and its shape', () => {
        const p = mapPostToLocal(postView({ embed: imagesEmbed(image(1)) }));
        expect(p.imageUrl).toBe(image(1).fullsize);
        expect(p.thumbUrl).toBe(image(1).thumb);
        expect(p.aspectRatio).toBeCloseTo(0.8);
        expect(p.images).toBeUndefined();
        expect(p.imageAlts).toEqual(['photo 1']);
    });
    it('a gallery: every photo, thumbnail and shape, in order', () => {
        const p = mapPostToLocal(postView({ embed: imagesEmbed(image(1), image(2, 2000, 1000)) }));
        expect(p.images).toEqual([image(1).fullsize, image(2).fullsize]);
        expect(p.imageThumbs).toEqual([image(1).thumb, image(2).thumb]);
        expect(p.imageRatios).toEqual([0.8, 2]);
    });
    it('a video: its playlist, its poster and its shape', () => {
        const p = mapPostToLocal(postView({ embed: videoEmbed }));
        expect(p.videoUrl).toBe(videoEmbed.playlist);
        expect(p.imageUrl).toBe(videoEmbed.thumbnail);
        expect(p.aspectRatio).toBeCloseTo(1080 / 1920);
    });
    it('a link card: its picture', () => {
        const p = mapPostToLocal(postView({ embed: { $type: 'app.bsky.embed.external#view', external: { uri: 'https://example.com', title: 'Ex', description: '', thumb: 'https://cdn.bsky.app/t.jpg' } } }));
        expect(p.imageUrl).toBe('https://cdn.bsky.app/t.jpg');
    });
    it('a quote without media of its own shows the quoted post\'s photos', () => {
        const p = mapPostToLocal(postView({ embed: { $type: 'app.bsky.embed.record#view', record: quoted([imagesEmbed(image(3), image(4))]) } }));
        expect(p.quotedPost?.text).toBe('Quoted');
        expect(p.quotedPost?.author.handle).toBe('bo.test');
        expect(p.imageUrl).toBe(image(3).fullsize);
        expect(p.images).toEqual([image(3).fullsize, image(4).fullsize]);
        expect(p.quoterHasOwnMedia).toBe(false);
    });
    it('a quote with its own video keeps its video', () => {
        const p = mapPostToLocal(postView({ embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: videoEmbed, record: { record: quoted([imagesEmbed(image(3))]) } } }));
        expect(p.videoUrl).toBe(videoEmbed.playlist);
        expect(p.quotedPost?.imageUrl).toBe(image(3).fullsize);
        expect(p.quoterHasOwnMedia).toBe(true);
    });
});

// Bluesky 1.123: up to 10 pictures, in another embed whose items name the small one `thumbnail`.
describe('photo galleries', () => {
    const five = [1, 2, 3, 4, 5].map((n) => image(n));
    const gallery = { $type: 'app.bsky.embed.gallery#view', items: five.map(({ thumb, ...i }) => ({ $type: 'app.bsky.embed.gallery#viewImage', thumbnail: thumb, ...i })) };
    const full = five.map((i) => i.fullsize);
    it('a post shows all its pictures', () => {
        const p = mapPostToLocal(postView({ embed: gallery }));
        expect(p).toMatchObject({ images: full, imageThumbs: five.map((i) => i.thumb), imageAlts: five.map((i) => i.alt), imageUrl: full[0], thumbUrl: five[0].thumb, aspectRatio: 0.8 });
    });
    it('in a quoted post, and beside a quote', () => {
        expect(mapPostToLocal(postView({ embed: { $type: 'app.bsky.embed.record#view', record: quoted([gallery]) } })).images).toEqual(full);
        const own = mapPostToLocal(postView({ embed: { $type: 'app.bsky.embed.recordWithMedia#view', media: gallery, record: { record: quoted() } } }));
        expect(own).toMatchObject({ images: full, quoterHasOwnMedia: true });
    });
    it('in a comment', () => {
        const c = mapComment({ post: postView({ embed: gallery }), replies: [] });
        expect(c.media?.map((m) => m.url)).toEqual(full);
    });
    it('an item of an unknown kind is left out', () => {
        expect(mapPostToLocal(postView({ embed: { ...gallery, items: [{ $type: 'x#new' }, gallery.items[0]] } }))).toMatchObject({ imageUrl: full[0], imageAlts: ['photo 1'] });
    });
});

describe('mapComment', () => {
    const thread = (embed?: any) => ({ $type: 'app.bsky.feed.defs#threadViewPost', post: postView(embed ? { embed } : {}), replies: [] });
    it('maps a reply', () => {
        const c = mapComment(thread());
        expect(c).toMatchObject({ id: postView().uri, text: 'Hello', likesCount: 5 });
        expect(c.author.displayName).toBe('Ana');
    });
    it('a Tenor GIF link shows as a GIF with its shape', () => {
        const c = mapComment(thread({ $type: 'app.bsky.embed.external#view', external: { uri: 'https://media.tenor.com/abc/cat.gif?hh=200&ww=400', title: 'Cat', description: '' } }));
        expect(c.media?.[0]).toMatchObject({ kind: 'gif', url: 'https://media.tenor.com/abc/cat.gif', aspectRatio: 2 });
    });
    it('photos in a reply', () => {
        const c = mapComment(thread(imagesEmbed(image(1))));
        expect(c.media?.[0]).toMatchObject({ kind: 'image', url: image(1).fullsize, thumb: image(1).thumb, alt: 'photo 1' });
    });
});

describe('times and numbers', () => {
    const now = new Date('2026-12-14T12:00:00Z');
    const ago = (ms: number) => new Date(now.getTime() - ms).toISOString();
    it('notifTime', () => {
        expect(notifTime(ago(30_000), now)).toBe('now');
        expect(notifTime(ago(5 * 60_000), now)).toBe('5m');
        expect(notifTime(ago(3 * 3_600_000), now)).toBe('3h');
        expect(notifTime(ago(2 * 86_400_000), now)).toBe('2d');
        expect(notifTime(ago(14 * 86_400_000), now)).toBe('2w');
        expect(notifTime('2024-02-10T00:00:00Z', now)).toBe('Feb 2024');
        expect(notifTime('nonsense', now)).toBe('');
    });
    it('dayAndAgo', () => {
        expect(dayAndAgo(ago(7 * 86_400_000), now)).toBe('Dec 7 · 1w');
        expect(dayAndAgo('2026-03-03T12:00:00Z', now)).toBe('Mar 3 · 9mo');
        expect(dayAndAgo('2025-03-03T12:00:00Z', now)).toBe('Mar 3, 2025 · 1y');
    });
    it('shortTime keeps relative text and shortens dates', () => {
        expect(shortTime('2h ago')).toBe('2h');
        expect(shortTime('just now')).toBe('now');
    });
    it('compactNumber', () => {
        expect(compactNumber(980)).toBe('980');
        expect(compactNumber(1800)).toBe('1.8K');
        expect(compactNumber(12_000)).toBe('12K');
        expect(compactNumber(3_400_000)).toBe('3.4M');
        expect(compactNumber(2_000_000)).toBe('2M');
    });
});

describe('a profile without a photo (owner 2026-12-18)', () => {
  it('gets the app\'s one generic picture, never one drawn by another site', async () => {
    const { DEFAULT_AVATAR, avatarOr, isOwnPhoto } = await import('../../src/utils/defaultAvatar');
    const a = mapProfileToUser({ did: 'did:plc:a', handle: 'a.test' });
    const b = mapProfileToUser({ did: 'did:plc:b', handle: 'b.test' });
    expect(a.avatarUrl).toBe(DEFAULT_AVATAR);
    expect(b.avatarUrl).toBe(DEFAULT_AVATAR);
    expect(DEFAULT_AVATAR.startsWith('data:image/svg+xml,')).toBe(true);
    expect(mapProfileToUser({ did: 'did:plc:c', handle: 'c.test', avatar: 'https://cdn.bsky.app/x.jpg' }).avatarUrl).toBe('https://cdn.bsky.app/x.jpg');
    expect(avatarOr('https://ui-avatars.com/api/?name=x')).toBe(DEFAULT_AVATAR);
    expect(isOwnPhoto(DEFAULT_AVATAR)).toBe(false);
  });
});

describe('the date of a post', () => {
    const seen = '2026-12-01T10:00:01.000Z';
    const dated = (createdAt: string) => postView({ record: { $type: 'app.bsky.feed.post', text: 'Hello', createdAt } });
    it('one in the future is false: the moment Bluesky received it, in posts, comments and quoted posts', () => {
        expect(mapPostToLocal(dated('2031-01-01T00:00:00.000Z')).createdAt).toBe(seen);
        expect(mapComment({ post: dated('2031-01-01T00:00:00.000Z') } as any).createdIso).toBe(seen);
        const quote = { ...quoted(), value: { text: 'Quoted', createdAt: '2031-01-01T00:00:00.000Z' }, indexedAt: seen };
        expect(mapPostToLocal(postView({ embed: { $type: 'app.bsky.embed.record#view', record: quote } })).quotedPost?.createdAt).toBe(seen);
    });
    it('an older one stays; without a valid one, the moment it was received', () => {
        expect(mapPostToLocal(dated('2015-05-01T00:00:00.000Z')).createdAt).toBe('2015-05-01T00:00:00.000Z');
        expect(mapPostToLocal(dated('yesterday')).createdAt).toBe(seen);
        expect(postDate('2026-12-01T10:00:00.000Z', undefined)).toBe('2026-12-01T10:00:00.000Z');
    });
});
