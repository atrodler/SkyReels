import React, { useEffect, useState } from 'react';
import { useAuthorFeedQuery } from '../hooks/useQueries';
import type { User } from '../types';

/**
 * The glow behind a profile's header (owner 2026-12-13, design "G1", docs/design/profile/options-7.png and
 * options-8.png): the person's own pictures, very blurred, fading to nothing exactly where the grid starts
 * (`height`), so the profile looks the same before and after its posts load. `amount` 0..1: the profile card
 * has none and gains it as it stretches into the full profile (design "T1").
 * Every profile has one (owner 2026-12-13): banner → profile photo → the picture of their latest post with
 * media → with none of those, a neutral one in whites and greys.
 */
export const GLOW_HEIGHT = 300;
export const GLOW_OPACITY = 0.7;

/** What the glow is made of (the same in the card and the full profile, which share the posts query). */
export const useGlowSrc = (user?: Pick<User, 'id' | 'bannerUrl' | 'avatarUrl'> | null): string | undefined => {
    // A missing photo is drawn by ui-avatars.com (mapProfileToUser): not the person's own picture.
    const avatar = user?.avatarUrl && !user.avatarUrl.includes('ui-avatars.com') ? user.avatarUrl : undefined;
    const own = user?.bannerUrl || avatar;
    const { data } = useAuthorFeedQuery(own ? '' : user?.id || '', 'posts_no_replies');
    if (own) return own;
    const post = (data?.pages ?? []).flatMap((p: any) => p.posts ?? []).find((p: any) => !p.repostedBy && (p.thumbUrl || p.imageUrl));
    return post?.thumbUrl || post?.imageUrl || undefined;
};

/** The neutral glow: soft whites and greys. */
const NEUTRAL = 'radial-gradient(90% 70% at 25% 15%, rgba(255,255,255,0.55), rgba(160,160,160,0.35) 45%, rgba(60,60,60,0.2) 75%, transparent), radial-gradient(70% 60% at 85% 30%, rgba(200,200,200,0.4), transparent 70%)';

const ProfileGlow: React.FC<{ src?: string; amount?: number; className?: string; height?: number; top?: number; transition?: string; /** The top bar's strip: no fade, full strength (the bar sets it). */ strip?: boolean }> = ({ src, amount = 1, className = '', height = GLOW_HEIGHT, top = 0, transition, strip }) => {
    const [failed, setFailed] = useState(false);
    useEffect(() => setFailed(false), [src]);
    const fade = strip ? 'none' : 'linear-gradient(to bottom, #000 35%, transparent)';
    return (
        <div
            aria-hidden
            data-profile-glow={strip ? undefined : true}
            data-glow-strip={strip || undefined}
            data-glow-neutral={!src || failed || undefined}
            className={`absolute inset-x-0 overflow-hidden pointer-events-none ${className}`}
            style={{ top, height, opacity: strip ? 1 : GLOW_OPACITY * Math.max(0, Math.min(1, amount)), transition, WebkitMaskImage: fade, maskImage: fade }}
        >
            {src && !failed
                ? <img src={src} alt="" onError={() => setFailed(true)} className="absolute -inset-[15%] w-[130%] h-[130%] max-w-none object-cover" style={{ filter: 'blur(34px) saturate(1.3)' }} />
                : <div className="absolute inset-0" style={{ background: NEUTRAL, filter: 'blur(20px)' }} />}
        </div>
    );
};

/** An element's height, kept up to date (the glow ends where the grid starts). */
export const useHeightOf = (ref: React.RefObject<HTMLElement | null>, fallback: number) => {
    const [h, setH] = useState(fallback);
    useEffect(() => {
        const el = ref.current;
        if (!el || typeof ResizeObserver === 'undefined') return;
        const ro = new ResizeObserver(() => setH(el.offsetHeight));
        ro.observe(el);
        setH(el.offsetHeight);
        return () => ro.disconnect();
    });
    return h;
};

export default ProfileGlow;
