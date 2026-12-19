import { useState, useEffect } from 'react';
import { User } from '../types';
import { useStoreSetters, useUIState } from '../store/useAppStore';

export type FollowsType = 'followers' | 'following' | 'likes';

/** The Followers / Following / likes drawer (FollowsDrawer): what it lists, and opening it. */
export function useFollowsDrawer() {
    const { setIsPaused, setPeopleRequest } = useStoreSetters();
    const { peopleRequest } = useUIState();
    const [isOpen, setIsOpen] = useState(false);
    const [type, setType] = useState<FollowsType>('followers');
    /** The post whose likes by people I follow the drawer lists (type 'likes'). */
    const [postUri, setPostUri] = useState<string | undefined>(undefined);
    const [user, setUser] = useState<User | null>(null);

    /** A profile's Followers / Following count. */
    const open = (listType: 'followers' | 'following', u: User) => { setUser(u); setType(listType); setIsOpen(true); setIsPaused(true); };

    // A post's social pill asks for its people (store `peopleRequest`): the author's Followers, or who liked it.
    useEffect(() => {
        if (!peopleRequest) return;
        setUser(peopleRequest.user);
        setType(peopleRequest.type);
        setPostUri(peopleRequest.postUri);
        setIsOpen(true);
        setIsPaused(true);
        setPeopleRequest(null);
    }, [peopleRequest]); // eslint-disable-line react-hooks/exhaustive-deps

    return { isOpen, setIsOpen, type, setType, postUri, setPostUri, user, setUser, open };
}

export type FollowsDrawer = ReturnType<typeof useFollowsDrawer>;
