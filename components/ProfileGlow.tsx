import React, { useEffect, useState } from 'react';
import { useAuthorFeedQuery } from '../hooks/useQueries';
import type { User } from '../types';

/**
 * The glow behind a profile's header (owner 2026-12-13, design "G1", docs/design/profile/options-7.png and
 * options-8.png): the person's own pictures, very blurred, fading to nothing exactly where the grid starts
 * (`height`), so the profile looks the same before and after its posts load. `amount` 0..1: the profile card
 * has none and gains it as it stretches into the full profile (design "T1").
 * Every profile has one (owner 2026-12-13): profile photo → banner → the picture of their latest post with
 * media → with none of those, a neutral one in whites and greys.
 */
export const GLOW_HEIGHT = 300;
export const GLOW_OPACITY = 0.8;
/**
 * The glow is black a few pixels before the tabs' content starts (owner 2026-12-13), after a long fade, so
 * there is no line where the colour stops. GLOW_OVERLAP is where it ends relative to the grid's top.
 */
export const GLOW_OVERLAP = -8;

/**
 * How bright a picture is, 0..1 (its average luminance, from a 16×16 copy), or null when it can't be
 * read (the site doesn't allow it). Remembered per address. A nearly black banner or photo makes an
 * invisible glow (owner 2026-12-13: "my profile has no glow"), so those are skipped.
 */
const brightness = new Map<string, number | null>();
const measuring = new Map<string, Promise<number | null>>();
const measure = (url: string): Promise<number | null> => {
    if (brightness.has(url)) return Promise.resolve(brightness.get(url)!);
    if (!measuring.has(url)) {
        measuring.set(url, new Promise<number | null>((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                try {
                    const c = document.createElement('canvas');
                    c.width = c.height = 16;
                    const ctx = c.getContext('2d', { willReadFrequently: true } as any) as CanvasRenderingContext2D;
                    ctx.drawImage(img, 0, 0, 16, 16);
                    const d = ctx.getImageData(0, 0, 16, 16).data;
                    let sum = 0, n = 0;
                    for (let k = 0; k < d.length; k += 4) {
                        const a = d[k + 3] / 255;
                        sum += a * (0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) / 255;
                        n++;
                    }
                    resolve(n ? sum / n : null);
                } catch { resolve(null); } // a picture from a site that doesn't allow reading it
            };
            img.onerror = () => resolve(0); // can't load: no use for a glow
            img.src = url;
        }).then((b) => { brightness.set(url, b); measuring.delete(url); return b; }));
    }
    return measuring.get(url)!;
};
/** Too dark to show as a glow. Unknown brightness counts as usable. */
const DARK = 0.1;
const usable = (url: string) => { const b = brightness.get(url); return b === undefined || b === null || b >= DARK; };

/**
 * What the glow is made of (the same in the card and the full profile, which share the posts query and the
 * brightness memory): the profile photo → the banner → the pictures of their latest own posts — the first
 * that isn't nearly black; none → undefined (the neutral glow).
 */
export const useGlowSrc = (user?: Pick<User, 'id' | 'bannerUrl' | 'avatarUrl'> | null): string | undefined => {
    // A missing photo is drawn by ui-avatars.com (mapProfileToUser): not the person's own picture.
    const avatar = user?.avatarUrl && !user.avatarUrl.includes('ui-avatars.com') ? user.avatarUrl : undefined;
    // The photo first (owner 2026-12-13: the first version's colours, which came from the photo), then the banner.
    const own = [avatar, user?.bannerUrl].filter(Boolean) as string[];
    const [, setVersion] = useState(0);
    const ownUsable = own.filter(usable);
    // Posts only when the profile's own pictures are missing or too dark.
    const needPosts = ownUsable.length === 0 || own.every((u) => brightness.get(u) !== undefined && !usable(u));
    const { data } = useAuthorFeedQuery(needPosts ? user?.id || '' : '', 'posts_no_replies');
    const fromPosts = needPosts
        ? ((data?.pages ?? []).flatMap((p: any) => p.posts ?? []).filter((p: any) => !p.repostedBy && (p.thumbUrl || p.imageUrl)).slice(0, 6)
            .map((p: any) => (p.thumbUrl || p.imageUrl) as string))
        : [];
    const candidates = [...own, ...fromPosts];
    const key = candidates.join('|');
    useEffect(() => {
        let alive = true;
        candidates.forEach((u) => { if (!brightness.has(u)) measure(u).then(() => { if (alive) setVersion((v) => v + 1); }); });
        return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    return candidates.find(usable);
};

/** Full colour down to 20 %, then a long ease out to nothing at the bottom (smoothstep, so no visible start or end). */
const EASED_FADE = `linear-gradient(to bottom, ${[0, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1]
    .map((t) => { const x = Math.max(0, (t - 0.2) / 0.8); const a = 1 - x * x * (3 - 2 * x); return `rgba(0,0,0,${a.toFixed(3)}) ${Math.round(t * 100)}%`; }).join(', ')})`;

/** The neutral glow: soft whites and greys. */
const NEUTRAL = 'radial-gradient(90% 70% at 25% 15%, rgba(255,255,255,0.55), rgba(160,160,160,0.35) 45%, rgba(60,60,60,0.2) 75%, transparent), radial-gradient(70% 60% at 85% 30%, rgba(200,200,200,0.4), transparent 70%)';

const ProfileGlow: React.FC<{ src?: string; amount?: number; className?: string; height?: number; top?: number; transition?: string; /** The top bar's strip: no fade, full strength (the bar sets it). */ strip?: boolean }> = ({ src, amount = 1, className = '', height = GLOW_HEIGHT, top = 0, transition, strip }) => {
    const [failed, setFailed] = useState(false);
    useEffect(() => setFailed(false), [src]);
    // An eased fade to black (owner 2026-12-13: smooth, like the card's, never a line where it ends).
    const fade = strip ? 'none' : EASED_FADE;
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
