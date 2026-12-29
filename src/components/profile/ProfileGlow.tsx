import React, { useEffect, useMemo, useState } from 'react';
import { useAuthorFeedQuery } from '../../hooks/useQueries';
import { useModerationOpts } from '../../hooks/usePreferences';
import type { ModerationOpts } from '@atproto/api';
import { moderateLocalPost } from '../../utils/moderation';
import type { Post, User } from '../../types';
import { ALMOST_BLACK, brightness } from '../../utils/brightness';
import { isOwnPhoto } from '../../utils/defaultAvatar';

/**
 * The glow behind a profile's header (owner 2026-12-14, design "G2", docs/history/design/profile/options-10-glow.png):
 * the profile photo and the pictures of the first 3 posts of the grid that have one (the pinned post counts
 * first; text posts are skipped), blurred like Explore's glow until only their colours remain, as big
 * overlapping patches: the colours mix in the middle and each fades out at its own depth (no straight line),
 * over a fixed height (PROFILE_GLOW_HEIGHT). With no picture at all: a neutral glow in whites and greys.
 * `amount` 0..1: the profile card has none and gains it as it stretches into the full profile (design "T1").
 */
/**
 * Always the same height, from the top of the profile (owner 2026-12-15, docs/history/design/round-12-15/profile-glow.png):
 * the description never stretches or shrinks it, and it reaches past the header, fading out over the grid's first row.
 */
export const PROFILE_GLOW_HEIGHT = 420;
const GLOW_OPACITY = 0.8;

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
                    const ctx = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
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
const postPictures = (posts: Post[], opts: ModerationOpts | undefined) => {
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
export const useGlow = (user?: Pick<User, 'id' | 'avatarUrl'> | null, withPosts = true): Glow | null | undefined => {
    // A missing photo is the app's generic one (mapProfileToUser): not the person's own picture.
    const avatar = isOwnPhoto(user?.avatarUrl) ? user!.avatarUrl : undefined;
    const opts = useModerationOpts();
    const { data, isPending, isError } = useAuthorFeedQuery(withPosts ? user?.id || '' : '', 'posts_no_replies');
    const posts = (data?.pages?.[0]?.posts ?? []) as Post[];
    const fromPosts = useMemo(() => postPictures(posts, opts), [posts, opts]);
    if (!user?.id) return undefined;
    // A profile whose posts can't be seen (ProfileStatus): its photo alone, or the neutral glow.
    if (!withPosts) return avatar ? { pictures: [avatar] } : null;
    if (isPending && !isError) return undefined;
    const pictures = [avatar, ...fromPosts].filter(Boolean) as string[];
    return pictures.length ? { pictures } : null;
};

/**
 * The profile's colour (owner 2026-12-14: the quote mark of its text posts): the profile photo's most vivid
 * colour, dark enough to read on the light text tiles; without one, a colour picked from the handle.
 */
export const useProfileHue = (user?: Pick<User, 'avatarUrl' | 'handle'> | null) => {
    const avatar = isOwnPhoto(user?.avatarUrl) ? user!.avatarUrl : undefined;
    const [, setVersion] = useState(0);
    useEffect(() => {
        if (!avatar || readings.has(avatar)) return;
        let alive = true;
        readVivid(avatar).then(() => { if (alive) setVersion((v) => v + 1); });
        return () => { alive = false; };
    }, [avatar]);
    const vivid = avatar ? readings.get(avatar) : null;
    return vivid ? hueOf(vivid) : hueOfText(user?.handle || '');
};
export const useProfileAccent = (user?: Pick<User, 'avatarUrl' | 'handle'> | null) => `hsl(${useProfileHue(user)} 72% 44%)`;
/** A two-tone gradient in a profile's colour, dark enough for white text (yellows and greens a little darker). */
export const profileGradient = (hue: number) => {
    const light = hue >= 40 && hue <= 190 ? 36 : 48;
    return `linear-gradient(135deg, hsl(${hue} 72% ${light}%), hsl(${(hue + 35) % 360} 68% ${light - 8}%))`;
};

/**
 * The patches (design "G2"): [x %, y %, width %, height %, reach (share of the glow's height), lean %]. The
 * photo top left, the pinned / first post top right (ends high), the second in the middle, the third low on
 * the left. With fewer pictures they take turns in the four places, so there is always a mix.
 */
const PATCHES: [number, number, number, number, number, number][] = [
    [22, 20, 70, 60, 1, -8], [82, 22, 60, 70, 0.58, 6], [62, 62, 60, 70, 0.9, 10], [22, 78, 55, 55, 0.75, -12],
];
/** A long fade at the bottom: the glow thins out over the grid's first row and is black at its bottom edge. */
const GUARD = 'linear-gradient(to bottom, black 55%, transparent 100%)';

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

/** One of the glow's pictures. An almost black one gives no light: it leaves its places to the others (owner 2026-12-28). */
const GlowPicture: React.FC<{ src: string; onUseless: () => void }> = ({ src, onUseless }) => {
    // The site may not allow reading a picture it already gave: then it is only shown.
    const [plain, setPlain] = useState(false);
    return (
        <img key={String(plain)} src={src} alt="" draggable={false} crossOrigin={plain ? undefined : 'anonymous'} className="w-full h-full object-cover"
            onLoad={(e) => { const light = plain ? null : brightness(e.currentTarget); if (light !== null && light < ALMOST_BLACK) onUseless(); }}
            onError={() => { if (plain) onUseless(); else setPlain(true); }} />
    );
};

const ProfileGlow: React.FC<{ glow?: Glow | null; amount?: number; className?: string; height?: number; top?: number | string; transition?: string; /** The top bar's strip: no fade, full strength (the bar sets it). */ strip?: boolean }> = ({ glow, amount = 1, className = '', height = PROFILE_GLOW_HEIGHT, top = 0, transition, strip }) => {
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
                            <GlowPicture key={src} src={src} onUseless={() => setFailed((f) => (f.includes(src) ? f : [...f, src]))} />
                        </Patch>
                    );
                })}
        </div>
    );
};

/**
 * A profile's glow coming out of one corner (owner 2026-12-15, chat design "M3", docs/history/design/round-12-15/chat-glow.png):
 * the same pictures, blurred to their colours, piled in that corner and fading out in a quarter circle.
 */
const CORNER_SPOTS: [number, number, number, number][] = [[10, 8, 60, 36], [36, 4, 46, 26], [6, 28, 40, 30], [30, 22, 38, 26]];
export const CornerGlow: React.FC<{ glow?: Glow | null; corner: 'top-left' | 'bottom-right'; opacity?: number; reach?: number; who?: string }> = ({ glow, corner, opacity = 0.8, reach = 70, who }) => {
    const [failed, setFailed] = useState<string[]>([]);
    if (glow === undefined) return null;
    const top = corner === 'top-left', left = top;
    const pictures = (glow?.pictures ?? []).filter((u) => !failed.includes(u));
    const edge = `radial-gradient(${reach + 30}% ${reach * 0.55}% at ${left ? 0 : 100}% ${top ? 0 : 100}%, black 20%, transparent 100%)`;
    return (
        <div aria-hidden data-chat-glow={who} data-glow-pictures={pictures.join(' ') || undefined} className="absolute inset-0 pointer-events-none overflow-hidden" style={{ opacity, WebkitMaskImage: edge, maskImage: edge }}>
            {CORNER_SPOTS.map(([x0, y0, w, h], i) => {
                const x = left ? x0 : 100 - x0, y = top ? y0 : 100 - y0;
                const src = pictures.length ? pictures[i % pictures.length] : null;
                return (
                    <div key={i} className="absolute overflow-hidden rounded-[50%]" style={{ left: `${x - w / 2}%`, top: `${y - h / 2}%`, width: `${w}%`, height: `${h}%`, filter: 'blur(30px) saturate(1.5)' }}>
                        {src
                            ? <img src={src} alt="" draggable={false} onError={() => setFailed((f) => (f.includes(src) ? f : [...f, src]))} className="w-full h-full object-cover" />
                            : <div className="w-full h-full" style={{ background: NEUTRAL_COLOURS[i] }} />}
                    </div>
                );
            })}
        </div>
    );
};

export default ProfileGlow;
