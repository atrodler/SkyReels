/** Small helpers of the Search page: the Feeds tab's topic kept on the device, counts for people found, one copy of each result. Split from SearchTab.tsx 2026-12-19, unchanged. */
import { User } from '../../types';
import { getProfilesOf } from '../../services/atp';
import { EXPLORE_TOPICS } from '../../services/exploreTopics';
import { ALL_FEEDS_ID } from '../ExploreTopics';
import { accountLocal } from '../../utils/accountStorage';

/** The Feeds tab's topic, kept on this device. */
const FEEDS_TOPIC_KEY = 'skyreels_feeds_topic';
export const loadFeedsTopic = () => {
    try {
        const id = accountLocal.getItem(FEEDS_TOPIC_KEY);
        if (id && EXPLORE_TOPICS.some(t => t.id === id)) return id;
    } catch { /* storage blocked */ }
    return ALL_FEEDS_ID;
};
/** Search results carry no counts: they are read with the full profiles (left without them if that fails). */
export const addCounts = async (users: User[]): Promise<User[]> => {
    if (!users.length) return users;
    try {
        const full = new Map((await getProfilesOf(users.map((u) => u.id))).map((u) => [u.id, u]));
        return users.map((u) => {
            const f = full.get(u.id);
            return f ? { ...u, followers: f.followers, following: f.following, postsCount: f.postsCount } : u;
        });
    } catch { return users; }
};

/** Bluesky's search can send the same post / person / feed again on a later page: kept once
 *  (two cards with the same key leave stale cards on screen). */
export const uniqueBy = <T,>(items: T[], key: (t: T) => string): T[] => {
    const seen = new Set<string>();
    return items.filter((t) => { const k = key(t); if (seen.has(k)) return false; seen.add(k); return true; });
};

export const saveFeedsTopic = (id: string) => { try { accountLocal.setItem(FEEDS_TOPIC_KEY, id); } catch { /* storage blocked */ } };
