import type { AppBskyActorDefs, AppBskyGraphDefs } from '@atproto/api';
import type { User } from '../types';
import { agent, isSignedOut, mapPeople, type StarterPackInfo } from './atp';
import { INTEREST_TAGS } from './preferences';

/*
 * Explore's People section: starter packs and accounts, page after page (owner 2026-12-29). Bluesky's own suggestions
 * come first, but those are one short answer (3 to 7 packs, up to 50 accounts) with no next page: what follows is
 * asked by topic, first the interests chosen in Bluesky's settings, then its other ones. Everything is what Bluesky answers.
 */

/** A suggested starter pack: its card shows a few faces from it. */
export interface SuggestedStarterPack extends StarterPackInfo {
    creatorName: string;
    /** Up to 4 photos of people in it (Bluesky's `listItemsSample`). */
    faces: string[];
}

/** Where a page starts: the topic to ask about (-1: Bluesky's own suggestions), and where in its answer. */
export type SuggestionsFrom = { topic: number; cursor?: string };
export type SuggestionsPage<T> = { items: T[]; next?: SuggestionsFrom };
export const FIRST_SUGGESTIONS: SuggestionsFrom = { topic: -1 };

type Topic = (typeof INTEREST_TAGS)[number];
let topics: { did: string; value: Promise<Topic[]> } | null = null;
/** Bluesky's topics, my interests first. */
const myTopics = (): Promise<Topic[]> => {
    if (isSignedOut()) return Promise.resolve(INTEREST_TAGS);
    const did = agent.did!;
    if (topics?.did !== did) {
        topics = {
            did,
            value: agent.getPreferences().then((p) => {
                const mine = p.interests?.tags ?? [];
                return [...INTEREST_TAGS.filter((t) => mine.includes(t.id)), ...INTEREST_TAGS.filter((t) => !mine.includes(t.id))];
            }).catch(() => { topics = null; return INTEREST_TAGS; }),
        };
    }
    return topics.value;
};

/** Bluesky answered that it can't (not a lost connection, nor too many requests): asking again would not help. */
const isRefused = (e: unknown) => { const s = (e as { status?: number })?.status ?? 0; return s >= 400 && s < 600 && s !== 429; };

const toUsers = (actors: AppBskyActorDefs.ProfileView[]) => mapPeople(actors.filter((a) => a.did !== agent.did && !a.viewer?.following && !a.viewer?.blocking));

/** Accounts Bluesky suggests to me: `unspecced.getSuggestedUsers` (or `actor.getSuggestions` where a server lacks it),
 *  then the ones of each topic, then the rest of `getSuggestions`. Throws on failure. */
export const getSuggestedPeople = async ({ topic, cursor }: SuggestionsFrom = FIRST_SUGGESTIONS): Promise<SuggestionsPage<User>> => {
    if (!agent.did && !isSignedOut()) throw new Error('getSuggestedPeople: no session yet');
    // Without an account the other suggestions don't answer (checked 2027-01-02); these do, whole and by topic.
    if (isSignedOut()) {
        if (topic < 0) return { items: toUsers((await agent.app.bsky.unspecced.getSuggestedUsersForDiscover({ limit: 25 })).data.actors), next: { topic: 0 } };
        const next = topic + 1 < INTEREST_TAGS.length ? { topic: topic + 1 } : undefined;
        try {
            return { items: toUsers((await agent.app.bsky.unspecced.getSuggestedUsersForSeeMore({ category: INTEREST_TAGS[topic].id, limit: 25 })).data.actors), next };
        } catch (e) {
            if (!isRefused(e)) throw e;
            return { items: [], next };
        }
    }
    if (topic < 0) {
        let actors: AppBskyActorDefs.ProfileView[];
        try {
            actors = (await agent.app.bsky.unspecced.getSuggestedUsers({ limit: 25 })).data.actors;
        } catch {
            actors = (await agent.app.bsky.actor.getSuggestions({ limit: 25 })).data.actors;
        }
        return { items: toUsers(actors), next: { topic: 0 } };
    }
    const all = await myTopics();
    if (topic < all.length) {
        try {
            return { items: toUsers((await agent.app.bsky.unspecced.getSuggestedUsers({ category: all[topic].id, limit: 25 })).data.actors), next: { topic: topic + 1 } };
        } catch (e) {
            if (!isRefused(e)) throw e;
            return { items: [], next: { topic: topic + 1 } };
        }
    }
    const { data } = await agent.app.bsky.actor.getSuggestions({ limit: 50, cursor });
    return { items: toUsers(data.actors), next: data.cursor && data.cursor !== cursor && data.actors.length ? { topic, cursor: data.cursor } : undefined };
};

const ADULT = new Set(['porn', 'sexual', 'nudity', 'graphic-media']);
/** A pack found by its topic is worth showing with a few people in it. */
const FEWEST_PEOPLE = 5;

const toPack = (sp: AppBskyGraphDefs.StarterPackView & { listItemCount?: number }): SuggestedStarterPack => {
    const record = (sp.record ?? {}) as { name?: string; description?: string; list?: string };
    return {
        uri: sp.uri,
        name: record.name || 'Starter pack',
        description: record.description || undefined,
        listUri: record.list ?? sp.list?.uri,
        creatorHandle: sp.creator?.handle ?? '',
        creatorName: sp.creator?.displayName || sp.creator?.handle || '',
        count: sp.list?.listItemCount ?? sp.listItemCount ?? 0,
        joinedWeek: sp.joinedWeekCount ?? 0,
        joinedAllTime: sp.joinedAllTimeCount ?? 0,
        faces: (sp.listItemsSample ?? []).map((i) => i.subject?.avatar).filter((a): a is string => Boolean(a)).slice(0, 4),
    };
};
const isAdult = (sp: AppBskyGraphDefs.StarterPackView) => [...(sp.labels ?? []), ...(sp.creator?.labels ?? [])].some((l) => ADULT.has(l.val) && !l.neg);

/** Starter packs: the ones Bluesky suggests to me and to newcomers, then a search of each topic. Throws on failure. */
export const getSuggestedStarterPacks = async ({ topic }: SuggestionsFrom = FIRST_SUGGESTIONS): Promise<SuggestionsPage<SuggestedStarterPack>> => {
    if (!agent.did && !isSignedOut()) throw new Error('getSuggestedStarterPacks: no session yet');
    if (topic < 0) {
        const [mine, newcomers] = await Promise.all([
            agent.app.bsky.unspecced.getSuggestedStarterPacks({ limit: 25 }),
            agent.app.bsky.unspecced.getOnboardingSuggestedStarterPacks({ limit: 25 }).catch(() => null),
        ]);
        return { items: [...mine.data.starterPacks, ...(newcomers?.data.starterPacks ?? [])].map(toPack), next: { topic: 0 } };
    }
    const all = await myTopics();
    const next = topic + 1 < all.length ? { topic: topic + 1 } : undefined;
    try {
        const { data } = await agent.app.bsky.graph.searchStarterPacksV2({ q: all[topic].label, limit: 25 });
        return { items: data.starterPacks.filter((sp) => !isAdult(sp)).map(toPack).filter((p) => p.count >= FEWEST_PEOPLE), next };
    } catch (e) {
        if (!isRefused(e)) throw e;
        return { items: [], next };
    }
};
