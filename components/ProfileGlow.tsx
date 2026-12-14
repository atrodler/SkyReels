import React, { useEffect, useMemo, useState } from 'react';
import { useAuthorFeedQuery } from '../hooks/useQueries';
import { useModerationOpts } from '../hooks/usePreferences';
import { moderateLocalPost } from '../utils/moderation';
import type { Post, User } from '../types';

/**
 * The glow behind a profile's header (owner 2026-12-14, design "G2", docs/design/profile/options-10-glow.png):
 * the profile photo and the pictures of the first 3 posts of the grid that have one (the pinned post counts
 * first; text posts are skipped), blurred like Explore's glow until only their colours remain, as big
 * overlapping patches: the colours mix in the middle and each fades out at its own depth (no straight line),
 * black just before the grid (`height`). With no picture at all: a neutral glow in whites and greys.
 * `amount` 0..1: the profile card has none and gains it as it stretches into the full profile (design "T1").
 */
export const GLOW_HEIGHT = 300;
export const GLOW_OPACITY = 0.8;
/**
 * The glow is black a few pixels before the tabs' content starts (owner 2026-12-13), after a long fade, so
 * there is no line where the colour stops. GLOW_OVERLAP is where it ends relative to the grid's top.
 */
export const GLOW_OVERLAP = -8;

/**
 * A picture's most vivid colour (from a 4×4 copy), for the quote mark of the profile's text posts. `null` =
 * it can't be read (the site doesn't allow it). Remembered per address.
 */
const readings = new Map<string, [number, number, number] | null>();
const reading = new Map<string, Promise<[number, number, number] | null>>();
const readVivid = (url: string) => {
    if (readings.has(url)) return Promise.resolve(readings.get(url)!);
    if (!reading.has(url)) {
        reading.set(url, new Promise<[number, number, number] | null>((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                try {
                    const c = document.createElement('canvas');
                    c.width = c.height = 4;
                    const ctx = c.getContext('2d', { willReadFrequently: true } as any) as CanvasRenderingContext2D;
                    ctx.drawImage(img, 0, 0, 4, 4);
                    const d = ctx.getImageData(0, 0, 4, 4).data;
                    let vivid: [number, number, number] | null = null, best = 0.08;
                    for (let k = 0; k < d.length; k += 4) {
                        const mx = Math.max(d[k], d[k + 1], d[k + 2]), mn = Math.min(d[k], d[k + 1], d[k + 2]);
                        const score = (mx ? (mx - mn) / mx : 0) * (mx / 255);
                        if (score > best) { best = score; vivid = [d[k], d[k + 1], d[k + 2]]; }
                    }
                    resolve(vivid);
                } catch { resolve(null); }
            };
            img.onerror = () => resolve(null);
            // Its own address, so the browser asks again with permission instead of reusing the cached copy.
            img.src = url + (url.includes('?') ? '&' : '?') + 'glow';
        }).then((r) => { readings.set(url, r); reading.delete(url); return r; }));
    }
    return reading.get(url)!;
};
const hueOf = ([r, g, b]: [number, number, number]) => {
    const R = r / 255, G = g / 255, B = b / 255;
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B), dd = mx - mn;
    if (!dd) return 0;
    let h = mx === R ? ((G - B) / dd) % 6 : mx === G ? (B - R) / dd + 2 : (R - G) / dd + 4;
    h *= 60;
    return Math.round(h < 0 ? h + 360 : h);
};
/** No colour to read: one picked from the handle, always the same for a profile. */
const hueOfText = (text: string) => Math.abs([...text].reduce((a, ch) => (ch.charCodeAt(0) + ((a << 5) - a)) | 0, 0)) % 360;

/** What the glow shows: its pictures (the photo first), or null for the neutral glow. */
export interface Glow { pictures: string[] }

/** The first 3 posts of the grid with a picture (the pinned one first, as the grid shows it; no reposts, nothing behind a warning). */
const postPictures = (posts: Post[], opts: any) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const p of posts) {
        if (out.length >= 3) break;
        if (p.repostedBy || seen.has(p.uri)) continue;
        seen.add(p.uri);
        const pic = p.thumbUrl || p.imageUrl;
        if (!pic) continue;
        // Settings not loaded yet: anything labelled is left out, to be safe.
        if (!opts && p.labels?.length) continue;
        const m = moderateLocalPost(p, opts, { onProfile: true });
        if (m.filter || m.warning) continue;
        out.push(pic);
    }
    return out;
};

/**
 * The glow's pictures (the same in the card and the full profile, which share the posts query): undefined
 * while the posts are still loading (nothing is shown yet, so the glow doesn't change once shown); null when
 * there is no picture at all (the neutral glow).
 */
export const useGlow = (user?: Pick<User, 'id' | 'avatarUrl'> | null): Glow | null | undefined => {
    // A missing photo is drawn by ui-avatars.com (mapProfileToUser): not the person's own picture.
    const avatar = user?.avatarUrl && !user.avatarUrl.includes('ui-avatars.com') ? user.avatarUrl : undefined;
    const opts = useModerationOpts();
    const { data, isPending, isError } = useAuthorFeedQuery(user?.id || '', 'posts_no_replies');
    const posts = ((data?.pages?.[0] as any)?.posts ?? []) as Post[];
    const fromPosts = useMemo(() => postPictures(posts, opts), [posts, opts]);
    if (!user?.id) return undefined;
    if (isPending && !isError) return undefined;
    const pictures = [avatar, ...fromPosts].filter(Boolean) as string[];
    return pictures.length ? { pictures } : null;
};

/**
 * The profile's colour (owner 2026-12-14: the quote mark of its text posts): the profile photo's most vivid
 * colour, dark enough to read on the light text tiles; without one, a colour picked from the handle.
 */
export const useProfileAccent = (user?: Pick<User, 'avatarUrl' | 'handle'> | null) => {
    const avatar = user?.avatarUrl && !user.avatarUrl.includes('ui-avatars.com') ? user.avatarUrl : undefined;
    const [, setVersion] = useState(0);
    useEffect(() => {
        if (!avatar || readings.has(avatar)) return;
        let alive = true;
        readVivid(avatar).then(() => { if (alive) setVersion((v) => v + 1); });
        return () => { alive = false; };
    }, [avatar]);
    const vivid = avatar ? readings.get(avatar) : null;
    const hue = vivid ? hueOf(vivid) : hueOfText(user?.handle || '');
    return `hsl(${hue} 72% 44%)`;
};

/**
 * The patches (design "G2"): [x %, y %, width %, height %, reach (share of the glow's height), lean %]. The
 * photo top left, the pinned / first post top right (ends high), the second in the middle, the third low on
 * the left. With fewer pictures they take turns in the four places, so there is always a mix.
 */
const PATCHES: [number, number, number, number, number, number][] = [
    [22, 20, 70, 60, 1, -8], [82, 22, 60, 70, 0.58, 6], [62, 62, 60, 70, 0.9, 10], [22, 78, 55, 55, 0.75, -12],
];
/** Whatever reaches furthest is black a little before the bottom (the grid). */
const GUARD = 'linear-gradient(to bottom, black 92%, transparent 100%)';

/** The neutral glow: soft whites and greys, each ending at its own depth too. */
const NEUTRAL_COLOURS = ['rgba(255,255,255,0.5)', 'rgba(205,205,205,0.42)', 'rgba(150,150,150,0.32)', 'rgba(110,110,110,0.28)'];

const Patch: React.FC<{ index: number; children: React.ReactNode }> = ({ index, children }) => {
    const [x, y, w, h, reach, lean] = PATCHES[index];
    const edge = `radial-gradient(${w * 0.75}% ${reach * 100}% at ${x + lean}% 0%, black 30%, transparent 100%)`;
    return (
        <div data-glow-patch className="absolute inset-0" style={{ WebkitMaskImage: edge, maskImage: edge }}>
            <div className="absolute overflow-hidden rounded-[50%]" style={{ left: `${x - w / 2}%`, top: `${y - h / 2}%`, width: `${w}%`, height: `${h}%`, filter: 'blur(30px) saturate(1.5)' }}>
                {children}
            </div>
        </div>
    );
};

const ProfileGlow: React.FC<{ glow?: Glow | null; amount?: number; className?: string; height?: number; top?: number; transition?: string; /** The top bar's strip: no fade, full strength (the bar sets it). */ strip?: boolean }> = ({ glow, amount = 1, className = '', height = GLOW_HEIGHT, top = 0, transition, strip }) => {
    const [failed, setFailed] = useState<string[]>([]);
    const key = glow?.pictures.join('|');
    useEffect(() => setFailed([]), [key]);
    const pictures = (glow?.pictures ?? []).filter((u) => !failed.includes(u));
    const neutral = glow === null || (!!glow && !pictures.length);
    const fade = strip ? 'none' : GUARD;
    return (
        <div
            aria-hidden
            data-profile-glow={strip ? undefined : true}
            data-glow-strip={strip || undefined}
            data-glow-neutral={neutral || undefined}
            data-glow-pictures={pictures.join(' ') || undefined}
            className={`absolute inset-x-0 overflow-hidden pointer-events-none ${className}`}
            style={{ top, height, opacity: strip ? 1 : GLOW_OPACITY * Math.max(0, Math.min(1, amount)), transition, WebkitMaskImage: fade, maskImage: fade }}
        >
            {glow === undefined ? null : neutral
                ? PATCHES.map((_, i) => <Patch key={i} index={i}><div className="w-full h-full" style={{ background: NEUTRAL_COLOURS[i] }} /></Patch>)
                : PATCHES.map((_, i) => {
                    const src = pictures[i % pictures.length];
                    return (
                        <Patch key={i} index={i}>
                            <img src={src} alt="" draggable={false} onError={() => setFailed((f) => (f.includes(src) ? f : [...f, src]))} className="w-full h-full object-cover" />
                        </Patch>
                    );
                })}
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
