import { useEffect, useState } from 'react';
import type { User } from '../types';
import { requireAccount } from '../services/signIn';
import { useToggleFollow } from './useMarks';

/** The Follow button of a row in a list of people: whether I follow them and what a tap does (the row itself isn't opened). */
export const useFollowToggle = (user: User) => {
    const [followUri, setFollowUri] = useState(user.viewer?.following);
    const [busy, setBusy] = useState(false);
    const markFollow = useToggleFollow();
    useEffect(() => setFollowUri(user.viewer?.following), [user.viewer?.following]);
    const toggle = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (busy || !requireAccount('follow')) return;
        setBusy(true);
        setFollowUri((await markFollow(user.id, { on: !!followUri, uri: followUri }, !followUri)).uri);
        setBusy(false);
    };
    return { followUri, busy, toggle };
};
