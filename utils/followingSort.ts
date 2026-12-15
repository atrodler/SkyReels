import type { Post } from '../types';

export type FollowingSort = 'RELEVANCE' | 'TIME';

const score = (p: Post) => (p.likesCount || 0) + (p.sharesCount || 0) + (p.commentsCount || 0);
const time = (p: Post) => Date.parse(p.feedSortAt || '') || 0;

/** One page of the Following feed in the chosen order: "Time" newest first (a repost counts from when it
 *  was reposted), "Relevance" most liked / reposted / answered first. Each page is sorted on its own, so
 *  loading more never moves the posts already seen. Ties keep Bluesky's order. */
export const sortFollowingPage = (posts: Post[], sort: FollowingSort): Post[] =>
    [...posts].sort(sort === 'RELEVANCE' ? (a, b) => score(b) - score(a) : (a, b) => time(b) - time(a));
