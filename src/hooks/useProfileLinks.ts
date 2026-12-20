import { useMemo } from 'react';
import { useAuthorFeedQuery } from './useQueries';
import type { AppBskyRichtextFacet } from '@atproto/api';
import type { RawEmbed } from '../services/mappers';
import type { Post, ProfileLink, User } from '../types';
import { EMAIL_IN_TEXT } from '../utils/richtext';

/**
 * What a profile's Links button gathers (owner 2026-12-14): the links in the description and in the person's
 * latest posts (their own, not reposts: the first page of their posts), and the hashtags and mentions of the
 * description (and, since 2026-12-16, of those posts too). The description itself is shown as it is, nothing taken out. Since 2026-12-16 (owner) also
 * email addresses: the description's, and those in the latest posts (in their text or as mailto: links).
 */
export interface ProfileLinks {
    /** The links the person set on their profile (Bluesky's profile links, owner 2026-12-20), in their order. */
    profile: ProfileLink[];
    links: { url: string; fromPost: boolean }[];
    emails: { address: string; fromPost: boolean }[];
    mentions: { handle: string; fromPost: boolean }[];
    tags: { tag: string; fromPost: boolean }[];
    total: number;
}

/** The same addresses the description's text turns into links (utils/richtext.tsx). */
const URL_IN_TEXT = /((?:https?:\/\/|www\.)[^\s/$.?#].[^\s]*|(?:\b[a-z0-9][a-z0-9-]*\.)+(?:com|org|net|io|me|app|social|blue|xyz|dev|ai|gov|edu|uk|ca|de|jp|fr|au|us|ru|ch|it|nl|se|no|es|br)\b(?:\/[^\s]*)?)/gi;
/** A GIF sent as a link card is a picture, not a link. */
const GIF_HOSTS = /^https?:\/\/([a-z0-9-]+\.)*(tenor\.com|giphy\.com|klipy\.com)\//i;
const tidy = (url: string) => url.replace(/[.,!?;:)\]]+$/, '').replace(/\.\.\.$/, '');
const sameLink = (url: string) => tidy(url).replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '').toLowerCase();

const linkFacets = (p: Post): string[] => ((p.facets ?? []) as AppBskyRichtextFacet.Main[]).flatMap((f) => (f.features ?? []).filter((x) => x.$type === 'app.bsky.richtext.facet#link').map((x) => (x as AppBskyRichtextFacet.Link).uri));
/** A mention is @ + a handle (it has a dot); not part of an email address. */
const mentionsIn = (text: string) => Array.from(text.matchAll(/(?:^|[^\w@.])@([a-z0-9][a-z0-9.-]*\.[a-z0-9.-]*[a-z0-9])/gi), (m) => m[1].toLowerCase());
const tagsIn = (text: string) => Array.from(text.matchAll(/(?:^|[^\p{L}\p{N}_&/])#([\p{L}\p{N}_]*\p{L}[\p{L}\p{N}_]*)/gu), (m) => m[1]);
const emailsIn = (text: string) => Array.from(text.matchAll(EMAIL_IN_TEXT), (m) => m[0].replace(/[.]+$/, ''));

/** Links of one post: its link facets (not mailto:) and its link card. */
const linksOfPost = (p: Post): string[] => [
    ...linkFacets(p).filter((u) => !/^mailto:/i.test(u)),
    // The link card: app.bsky.embed.external, alone or next to a quoted post.
    ...[(p.raw?.embed as RawEmbed | undefined)?.external?.uri, (p.raw?.embed as RawEmbed | undefined)?.media?.external?.uri].filter((u): u is string => typeof u === 'string' && /^https?:/i.test(u) && !GIF_HOSTS.test(u)),
];

const profileLinksOf = (description: string, posts: Post[], ownerId: string, profile: ProfileLink[]): ProfileLinks => {
    const text = description.slice(0, 2000);
    // A link already among the profile links is listed there only.
    const seen = new Set<string>(profile.map((l) => sameLink(l.url)));
    const links: ProfileLinks['links'] = [];
    const add = (url: string, fromPost: boolean) => {
        const key = sameLink(url);
        if (!key || seen.has(key)) return;
        seen.add(key);
        links.push({ url: tidy(url), fromPost });
    };
    // Links in the description; a handle after @, or either side of an email's @, is not a link.
    for (const m of text.matchAll(URL_IN_TEXT)) {
        const start = m.index ?? 0;
        if (text[start - 1] !== '@' && text[start + m[0].length] !== '@') add(m[0], false);
    }
    const own = posts.filter((p) => p.author?.id === ownerId && !p.repostedBy);
    own.forEach((p) => linksOfPost(p).forEach((u) => add(u, true)));
    const emails: ProfileLinks['emails'] = [];
    const addEmail = (address: string, fromPost: boolean) => {
        const key = address.toLowerCase();
        if (!address || seen.has(`mailto:${key}`)) return;
        seen.add(`mailto:${key}`);
        emails.push({ address, fromPost });
    };
    emailsIn(text).forEach((a) => addEmail(a, false));
    own.forEach((p) => {
        emailsIn(p.text || '').forEach((a) => addEmail(a, true));
        linkFacets(p).filter((u) => /^mailto:/i.test(u)).forEach((u) => addEmail(decodeURIComponent(u.slice(7).split('?')[0]), true));
    });
    // Mentions and hashtags: the description's, then (owner 2026-12-16) the latest posts' — their text and their
    // tags — each once, the description's first.
    const mentions: ProfileLinks['mentions'] = [];
    const tags: ProfileLinks['tags'] = [];
    const addMentions = (from: string, fromPost: boolean) => mentionsIn(from).forEach((handle) => {
        if (seen.has(`@${handle}`)) return;
        seen.add(`@${handle}`);
        mentions.push({ handle, fromPost });
    });
    const addTag = (tag: string, fromPost: boolean) => {
        const key = `#${tag.toLowerCase()}`;
        if (!tag || seen.has(key)) return;
        seen.add(key);
        tags.push({ tag, fromPost });
    };
    addMentions(text, false);
    tagsIn(text).forEach((t) => addTag(t, false));
    own.forEach((p) => {
        addMentions(p.text || '', true);
        [...tagsIn(p.text || ''), ...(p.tags ?? [])].forEach((t) => addTag(t.replace(/^#/, ''), true));
    });
    return { profile, links, emails, mentions, tags, total: profile.length + links.length + emails.length + mentions.length + tags.length };
};

export const useProfileLinks = (user?: User | null): ProfileLinks => {
    const { data } = useAuthorFeedQuery(user?.id || '', 'posts_no_replies');
    const posts = data?.pages?.[0]?.posts;
    const profile = user?.profileLinks;
    return useMemo(() => profileLinksOf(user?.description || '', posts ?? [], user?.id || '', profile ?? []), [user?.description, user?.id, posts, profile]);
};
