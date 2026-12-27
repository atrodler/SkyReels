import { useEffect, useState } from 'react';
import type { User } from '../types';
import { agent, getFollowing, searchUsers } from '../services/atp';

const SEARCH_DELAY_MS = 250;

/** The people to choose from in "New message" and in a group: the accounts I follow, or whoever is searched for. */
export const usePeopleSearch = (isOpen: boolean, query: string) => {
    const [following, setFollowing] = useState<User[] | null>(null);
    const [results, setResults] = useState<User[] | null>(null);
    const [searching, setSearching] = useState(false);

    // The accounts I follow, once per opening.
    useEffect(() => {
        if (!isOpen || following) return;
        const me = agent.did;
        if (!me) { setFollowing([]); return; }
        let cancelled = false;
        getFollowing(me, 50).then(({ users }) => { if (!cancelled) setFollowing(users); });
        return () => { cancelled = true; };
    }, [isOpen, following]);

    // Searching people on Bluesky, a moment after typing stops.
    const term = query.trim();
    useEffect(() => {
        if (!term) { setResults(null); setSearching(false); return; }
        setSearching(true);
        let cancelled = false;
        const timer = setTimeout(async () => {
            try {
                const { items } = await searchUsers(term, 15);
                if (!cancelled) setResults(items);
            } finally { if (!cancelled) setSearching(false); }
        }, SEARCH_DELAY_MS);
        return () => { cancelled = true; clearTimeout(timer); };
    }, [term]);

    return { people: term ? (results ?? []) : (following ?? []), loading: term ? searching : following === null, searching, isSearch: !!term };
};
