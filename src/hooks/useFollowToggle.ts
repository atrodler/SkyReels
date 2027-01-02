import { useEffect, useState } from 'react';
import type { User } from '../types';
import { requireAccount } from '../services/signIn';
import { useFollowMutation, useUnfollowMutation } from './useQueries';

/** The Follow button of a row in a list of people: whether I follow them and what a tap does (the row itself isn't opened). */
export const useFollowToggle = (user: User) => {
    const [followUri, setFollowUri] = useState(user.viewer?.following);
    const [busy, setBusy] = useState(false);
    const follow = useFollowMutation();
    const unfollow = useUnfollowMutation();
    useEffect(() => setFollowUri(user.viewer?.following), [user.viewer?.following]);
    const toggle = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (busy || !requireAccount('follow')) return;
        setBusy(true);
        try {
            if (followUri) { await unfollow.mutateAsync(followUri); setFollowUri(undefined); }
            else { const res = await follow.mutateAsync(user.id); setFollowUri(res?.uri || 'pending'); }
        } catch (err) { console.error('Follow error', err); }
        finally { setBusy(false); }
    };
    return { followUri, busy, toggle };
};
