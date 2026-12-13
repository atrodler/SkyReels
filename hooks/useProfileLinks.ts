import { useMemo } from 'react';
import { useAuthorFeedQuery } from './useQueries';
import type { Post, User } from '../types';

/**
 * What a profile's Links button gathers (owner 2026-12-14): the links in the description and in the person's
 * latest posts (their own, not reposts: the first page of their posts), and the hashtags and mentions of the
 * description only. The description itself is shown as it is, nothing taken out.
 */
export interface ProfileLinks {
    links: { url: string; fromPost: boolean }[];
    mentions: string[];
    tags: string[];
    total: number;
}

/** The same addresses the description's text turns into links (utils/richtext.tsx). */
const URL_IN_TEXT = /((?:https?:\/\/|www\.)[^\s/$.?#].[^\s]*|(?:\b[a-z0-9][a-z0-9-]*\.)+(?:com|org|net|io|me|app|social|blue|xyz|dev|ai|gov|edu|uk|ca|de|jp|fr|au|us|ru|ch|it|nl|se|no|es|br)\b(?:\/[^\s]*)?)/gi;
/** A GIF sent as a link card is a picture, not a link. */
const GIF_HOSTS = /^https?:\/\/([a-z0-9-]+\.)*(tenor\.com|giphy\.com|klipy\.com)\//i;
const tidy = (url: string) => url.replace(/[.,!?;:)\]]+$/, '').replace(/\.\.\.$/, '');
const sameLink = (url: string) => tidy(url).replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '').toLowerCase();

/** Links of one post: its link facets and its link card. */
const linksOfPost = (p: Post): string[] => [
    ...(p.facets ?? []).flatMap((f: any) => (f.features ?? []).filter((x: any) => x.$type === 'app.bsky.richtext.facet#link').map((x: any) => x.uri as string)),
    // The link card: app.bsky.embed.external, alone or next to a quoted post.
    ...[p.raw?.embed?.external?.uri, p.raw?.embed?.media?.external?.uri].filter((u): u is string => typeof u === 'string' && /^https?:/i.test(u) && !GIF_HOSTS.test(u)),
];

export const profileLinksOf = (description: string, posts: Post[], ownerId: string): ProfileLinks => {
    const text = description.slice(0, 2000);
    const seen = new Set<string>();
    const links: ProfileLinks['links'] = [];
    const add = (url: string, fromPost: boolean) => {
        const key = sameLink(url);
        if (!key || seen.has(key)) return;
        seen.add(key);
        links.push({ url: tidy(url), fromPost });
    };
    // Links in the description; a handle after @ (or an email's domain) is not a link.
    for (const m of text.matchAll(URL_IN_TEXT)) if (text[(m.index ?? 0) - 1] !== '@') add(m[0], false);
    posts.filter((p) => p.author?.id === ownerId && !p.repostedBy).forEach((p) => linksOfPost(p).forEach((u) => add(u, true)));
    // A mention is @ + a handle (it has a dot); not part of an email address.
    const mentions = Array.from(new Set(Array.from(text.matchAll(/(?:^|[^\w@.])@([a-z0-9][a-z0-9.-]*\.[a-z0-9.-]*[a-z0-9])/gi)).map((m) => m[1].toLowerCase())));
    const tags = Array.from(new Set(Array.from(text.matchAll(/(?:^|[^\p{L}\p{N}_&/])#([\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*)/gu)).map((m) => m[1])));
    return { links, mentions, tags, total: links.length + mentions.length + tags.length };
};

export const useProfileLinks = (user?: User | null): ProfileLinks => {
    const { data } = useAuthorFeedQuery(user?.id || '', 'posts_no_replies');
    const posts = (data?.pages?.[0] as any)?.posts as Post[] | undefined;
    return useMemo(() => profileLinksOf(user?.description || '', posts ?? [], user?.id || ''), [user?.description, user?.id, posts]);
};
