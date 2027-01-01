import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Post } from '../types';
import { authorTag, filesOf, firstLook, fullCheck, OtherServerError, type AiAnswer } from '../services/aiMarks';
import { isModelKept } from '../services/aiGuess';
import { notify } from '../services/notices';
import { useStoreSetters } from '../store/useAppStore';

const checkKey = (post: Post) => ['aiCheck', post.uri] as const;
/** A file never changes: once looked at, never again. */
const ONCE = { staleTime: Infinity, retry: false, retryOnMount: false } as const;
/** A post passed by on the way to another isn't looked at. */
const SETTLED_MS = 700;
/** The phone asks apps to use little data: only the free check. */
const savesData = () => !!(navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;

/** What the post's "AI" tag says, null without one: the file's signed mark first, then the author's own word. */
export const usePostAi = (post: Post, isActive: boolean): AiAnswer | null => {
    const file = useMemo(() => filesOf(post)[0], [post]);
    const author = useMemo(() => authorTag(post), [post]);
    const [settledOn, setSettledOn] = useState<string | null>(null);
    useEffect(() => {
        if (!isActive || !file) return;
        const wait = setTimeout(() => setSettledOn(file.cid), SETTLED_MS);
        return () => clearTimeout(wait);
    }, [isActive, file]);
    const look = useQuery({ queryKey: ['aiLook', file?.cid ?? ''], queryFn: () => firstLook(file), enabled: isActive && !!file && settledOn === file.cid && !savesData(), ...ONCE });
    const check = useQuery({ queryKey: checkKey(post), queryFn: () => fullCheck(post), enabled: false, ...ONCE });
    return useMemo(() => {
        if (check.data?.sign) return check.data;
        const sign = look.data ?? author;
        return sign ? { sign } : null;
    }, [check.data, look.data, author]);
};

/** "Check for AI" in the post's menu. `isOpen`: a menu closed meanwhile gets no answer (the tag still appears). */
export const useAiCheck = (post: Post, isOpen: boolean, onDone: () => void) => {
    const queryClient = useQueryClient();
    const { setAiAnswer } = useStoreSetters();
    const [isChecking, setIsChecking] = useState(false);
    const stillOpen = useRef(isOpen);
    stillOpen.current = isOpen;
    useEffect(() => () => { stillOpen.current = false; }, []);
    const check = async () => {
        setIsChecking(true);
        try {
            const answer = await queryClient.fetchQuery({ queryKey: checkKey(post), queryFn: () => fullCheck(post), staleTime: Infinity, retry: false });
            const pictures = answer.sign || answer.claim ? [] : filesOf(post).filter((f) => !f.video);
            const guess = pictures.length ? { pictures, now: await isModelKept() } : undefined;
            if (!stillOpen.current) return;
            onDone();
            setAiAnswer({ ...answer, guess });
        } catch (e) {
            if (stillOpen.current) notify(e instanceof OtherServerError ? "This post's server can't be checked" : "Couldn't read the original file", 'CircleAlert');
        } finally { setIsChecking(false); }
    };
    return { isChecking, check };
};
