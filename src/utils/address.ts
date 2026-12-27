import type { Post, User } from '../types';

/** A post's or a profile's own address in the app: `#/profile/{handle}/post/{id}`, the same words as bsky.app. */
const nameOf = (user: Pick<User, 'id' | 'handle'>) => (user.handle && user.handle !== 'handle.invalid' ? user.handle.replace(/^@/, '') : user.id);
export const profileAddress = (user: Pick<User, 'id' | 'handle'>) => `#/profile/${nameOf(user)}`;
export const postAddress = (post: Pick<Post, 'uri'> & { author: Pick<User, 'id' | 'handle'> }) => `${profileAddress(post.author)}/post/${post.uri.split('/').pop()}`;

/** Who (handle or did) and which post an address says. Also a bsky.app link. */
export const readAddress = (text: string): { actor: string; rkey?: string } | null => {
    const m = /^(?:#|https?:\/\/(?:www\.)?bsky\.app)\/profile\/([^/?#\s]+)(?:\/post\/([^/?#\s]+))?\/?(?:[?#].*)?$/.exec(text.trim());
    if (!m) return null;
    try { return { actor: decodeURIComponent(m[1]), rkey: m[2] }; } catch { return null; }
};

export const openInNewTab = (post: Post) => { window.open(`${location.pathname}${postAddress(post)}`, '_blank', 'noopener'); };
