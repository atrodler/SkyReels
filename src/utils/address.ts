import { useEffect } from 'react';
import type { Feed, Post, User } from '../types';

/**
 * Every place of the app has its address (owner 2027-01-02, docs/specs/navigation.md, *Addresses*), with the same words as
 * bsky.app where it has one: `/profile/{handle}/post/{id}`. Written by `setAddress` in services/backNavigation.ts.
 */
const nameOf = (user: Pick<User, 'id' | 'handle'>) => (user.handle && user.handle !== 'handle.invalid' ? user.handle.replace(/^@/, '') : user.id);
export const profileAddress = (user: Pick<User, 'id' | 'handle'>) => `/profile/${nameOf(user)}`;
export const postAddress = (post: Pick<Post, 'uri'> & { author: Pick<User, 'id' | 'handle'> }) => `${profileAddress(post.author)}/post/${post.uri.split('/').pop()}`;
/** `known`: the feed with its creator's handle, when it is a saved one. */
export const feedAddress = (uri: string, known?: Pick<Feed, 'creatorHandle'>) => {
    const [, did, , rkey] = /^at:\/\/([^/]+)\/([^/]+)\/([^/]+)$/.exec(uri) ?? [];
    return did ? `${profileAddress({ id: did, handle: known?.creatorHandle ?? '' })}/feed/${rkey}` : '/';
};
export const searchAddress = (query: string) => {
    const tag = /^#([^\s#/]+)$/.exec(query)?.[1];
    return tag ? `/hashtag/${encodeURIComponent(tag)}` : query ? `/search?q=${encodeURIComponent(query)}` : '/search';
};
const dashed = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/** A page of Settings (`textPosts` → `/settings/text-posts`). */
export const settingsAddress = (page: string) => (page === 'main' ? '/settings' : `/settings/${dashed(page)}`);

const DISCOVER = ['explore', 'feeds', 'trends', 'people'] as const;
const LIBRARY = ['Saved', 'Likes', 'Lists', 'History'];
export type Place =
    | { at: 'profile'; actor: string; rkey?: string }
    | { at: 'feed'; actor: string; rkey: string }
    | { at: 'discover'; tab: 'EXPLORE' | 'FEEDS' | 'TRENDS' | 'PEOPLE' }
    | { at: 'search'; query: string }
    | { at: 'settings'; page: string }
    | { at: 'library'; tab: string }
    | { at: 'following' | 'stories' | 'messages' | 'notifications' | 'my-feeds' };

/** What an address of the app says; null for Home, and for what isn't one. Also those of before (`/#/profile/…`) and the
 *  shortcuts of the installed app (`/?tab=…`). */
export const readAddress = (address: string): Place | null => {
    try {
        const url = new URL(address, 'https://app.invalid');
        const [first = '', second = '', third, fourth] = (url.hash.startsWith('#/') ? url.hash.slice(1) : url.pathname).split('/').slice(1).map(decodeURIComponent);
        switch (first) {
            case '': { const tab = url.searchParams.get('tab'); return tab === 'search' ? { at: 'search', query: '' } : tab === 'activity' ? { at: 'messages' } : null; }
            case 'profile':
                if (!second) return null;
                return third === 'feed' && fourth ? { at: 'feed', actor: second, rkey: fourth } : { at: 'profile', actor: second, rkey: third === 'post' && fourth ? fourth : undefined };
            case 'hashtag': return second ? { at: 'search', query: `#${second}` } : null;
            case 'search': return { at: 'search', query: url.searchParams.get('q') ?? '' };
            case 'settings': return { at: 'settings', page: second.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()) || 'main' };
            case 'library': return { at: 'library', tab: LIBRARY.find((t) => t.toLowerCase() === second) ?? LIBRARY[0] };
            case 'following': case 'stories': case 'messages': case 'notifications': case 'my-feeds': return { at: first };
        }
        const tab = DISCOVER.find((t) => t === first);
        return tab ? { at: 'discover', tab: tab.toUpperCase() as 'EXPLORE' } : null;
    } catch { return null; }
};
/** A link someone wrote or pasted, to Bluesky or to this app: a post, a profile. */
export const readLink = (text: string): { actor: string; rkey?: string } | null => {
    const link = /^(?:#|https?:\/\/(?:www\.)?bsky\.app)(\/profile\/.+)$/.exec(text.trim())?.[1] ?? (text.trim().startsWith(`${location.origin}/`) ? text.trim() : '');
    const place = link && !/\s/.test(link) ? readAddress(link) : null;
    return place?.at === 'profile' ? place : null;
};

export const openInNewTab = (post: Post) => { window.open(postAddress(post), '_blank', 'noopener'); };

// What only a part of the app knows about where it is, told without drawing App again: the post on screen, what is
// searched, the Library's tab.
const posts: Post[] = [];
const parts = new Map<string, string | null>();
const listeners = new Set<() => void>();
const tell = () => listeners.forEach((l) => l());
/** The post on screen; the last one shown is the one in front (a quoted post over its feed). Returns how to take it away. */
export const showingPost = (post: Post) => {
    posts.push(post);
    tell();
    return () => { posts.splice(posts.indexOf(post), 1); tell(); };
};
export const postShowing = () => posts.at(-1);
export const useAddressPart = (id: 'search' | 'library', value: string | null) => {
    useEffect(() => { parts.set(id, value); tell(); }, [id, value]);
};
export const addressPart = (id: 'search' | 'library') => parts.get(id) ?? null;
export const onAddressPart = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
