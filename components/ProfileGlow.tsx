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
 * What a picture gives the glow (owner 2026-12-13: a mix of the photo's colours, a little darker for
 * contrast — not the photo itself blurred): its brightness 0..1 and five colours (its corners' averages
 * and its most vivid pixel, read from a 4×4 copy). `null` = it can't be read (the site doesn't allow it): the picture is then used
 * as a colour wash. Remembered per address.
 */
type Reading = { brightness: number; colors: [number, number, number][] } | null;
const readings = new Map<string, Reading>();
const reading = new Map<string, Promise<Reading>>();
const read = (url: string): Promise<Reading> => {
    if (readings.has(url)) return Promise.resolve(readings.get(url)!);
    if (!reading.has(url)) {
        reading.set(url, new Promise<Reading>((resolve) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
                try {
                    const c = document.createElement('canvas');
                    c.width = c.height = 4;
                    const ctx = c.getContext('2d', { willReadFrequently: true } as any) as CanvasRenderingContext2D;
                    ctx.drawImage(img, 0, 0, 4, 4);
                    const d = ctx.getImageData(0, 0, 4, 4).data;
                    const px = (x: number, y: number) => { const k = (y * 4 + x) * 4; return [d[k], d[k + 1], d[k + 2]]; };
                    const avg = (x0: number, y0: number) => {
                        const ps = [px(x0, y0), px(x0 + 1, y0), px(x0, y0 + 1), px(x0 + 1, y0 + 1)];
                        return [0, 1, 2].map((ch) => ps.reduce((sum, p) => sum + p[ch], 0) / 4) as [number, number, number];
                    };
                    // The most vivid pixel too: a photo's subject is often in the middle, its corners background.
                    let vivid: [number, number, number] = [d[0], d[1], d[2]], best = -1;
                    for (let k = 0; k < d.length; k += 4) {
                        const mx = Math.max(d[k], d[k + 1], d[k + 2]), mn = Math.min(d[k], d[k + 1], d[k + 2]);
                        const sat = mx ? (mx - mn) / mx : 0;
                        if (sat * (mx / 255) > best) { best = sat * (mx / 255); vivid = [d[k], d[k + 1], d[k + 2]]; }
                    }
                    const colors = [avg(0, 0), avg(2, 0), avg(0, 2), avg(2, 2), vivid];
                    const lum = colors.slice(0, 4).reduce((sum, [r, g, b]) => sum + (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, 0) / 4;
                    resolve({ brightness: lum, colors });
                } catch { resolve(null); } // a picture from a site that doesn't allow reading it
            };
            // Can't be read this way (often: the photo is already on screen, cached without permission to be
            // read): unknown, so still used. It used to count as black, and the photo was skipped (owner 2026-12-13).
            img.onerror = () => resolve(null);
            // Its own address, so the browser asks again with permission instead of reusing the cached copy.
            img.src = url + (url.includes('?') ? '&' : '?') + 'glow';
        }).then((r) => { readings.set(url, r); reading.delete(url); return r; }));
    }
    return reading.get(url)!;
};
/** Too dark to show as a glow (a nearly black photo, owner 2026-12-13). Unknown counts as usable. */
const DARK = 0.1;
const usable = (url: string) => { const r = readings.get(url); return !r || r.brightness >= DARK; };

/** What the glow shows: a picture's colours (or the picture itself when they can't be read). */
export interface Glow { src: string; colors?: [number, number, number][] }

/**
 * What the glow is made of (the same in the card and the full profile, which share the posts query and the
 * readings): the profile photo → the banner → the pictures of their latest own posts — the first that
 * isn't nearly black; none → null (the neutral glow); undefined while still finding out (nothing is shown
 * yet, so the glow doesn't change once shown).
 */
export const useGlow = (user?: Pick<User, 'id' | 'bannerUrl' | 'avatarUrl'> | null): Glow | null | undefined => {
    // A missing photo is drawn by ui-avatars.com (mapProfileToUser): not the person's own picture.
    const avatar = user?.avatarUrl && !user.avatarUrl.includes('ui-avatars.com') ? user.avatarUrl : undefined;
    // The photo first (owner 2026-12-13: the first version's colours, which came from the photo), then the banner.
    const own = [avatar, user?.bannerUrl].filter(Boolean) as string[];
    const [, setVersion] = useState(0);
    // Posts only when the profile's own pictures are missing or too dark.
    const needPosts = own.every((u) => readings.has(u) && !usable(u));
    const { data, isPending } = useAuthorFeedQuery(needPosts ? user?.id || '' : '', 'posts_no_replies');
    const fromPosts = needPosts
        ? ((data?.pages ?? []).flatMap((p: any) => p.posts ?? []).filter((p: any) => !p.repostedBy && (p.thumbUrl || p.imageUrl)).slice(0, 6)
            .map((p: any) => (p.thumbUrl || p.imageUrl) as string))
        : [];
    const candidates = [...own, ...fromPosts];
    const key = candidates.join('|');
    useEffect(() => {
        let alive = true;
        candidates.forEach((u) => { if (!readings.has(u)) read(u).then(() => { if (alive) setVersion((v) => v + 1); }); });
        return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    // Take the first that is read and usable; stop at one still being read (so nothing changes later).
    for (const u of candidates) {
        if (!readings.has(u)) return undefined;
        if (usable(u)) return { src: u, colors: readings.get(u)?.colors };
    }
    if (!user?.id || (needPosts && isPending)) return undefined;
    return null;
};

/**
 * The colours as overlapping soft spots: a mix, not a picture. Each keeps its hue, a little more saturated,
 * with its lightness brought to 28–46 % — darker than a bright photo for contrast with the white text, never
 * so dark the glow disappears (owner 2026-12-13).
 */
const DARKEN = 0.72;
const tone = ([r, g, b]: [number, number, number]) => {
    const R = r / 255, G = g / 255, B = b / 255;
    const mx = Math.max(R, G, B), mn = Math.min(R, G, B), l = (mx + mn) / 2, dd = mx - mn;
    let h = 0, sat = 0;
    if (dd) {
        sat = dd / (1 - Math.abs(2 * l - 1));
        h = mx === R ? ((G - B) / dd) % 6 : mx === G ? (B - R) / dd + 2 : (R - G) / dd + 4;
        h *= 60; if (h < 0) h += 360;
    }
    const light = Math.min(0.46, Math.max(0.28, l * 0.85));
    return `hsl(${Math.round(h)} ${Math.round(Math.min(1, sat * 1.2) * 100)}% ${Math.round(light * 100)}%)`;
};
const mixOf = (colors: [number, number, number][]) => {
    const c = colors.map(tone);
    return [
        c[4] ? `radial-gradient(55% 60% at 50% 35%, ${c[4]}, transparent 75%)` : '',
        `radial-gradient(70% 80% at 10% 15%, ${c[0]}, transparent 70%)`,
        `radial-gradient(70% 80% at 90% 10%, ${c[1]}, transparent 70%)`,
        `radial-gradient(80% 80% at 25% 85%, ${c[2]}, transparent 70%)`,
        `radial-gradient(80% 80% at 85% 80%, ${c[3]}, transparent 70%)`,
    ].filter(Boolean).join(', ');
};

/**
 * The aura (owner 2026-12-13, design "B", docs/design/profile/options-9-aura.png): each colour is its own soft
 * layer that fades out at its own depth, with a curved, slightly leaning lower edge, so the glow has no straight
 * line where it ends. [colour, x %, y %, width %, height %, reach (share of the glow's height), lean %].
 * The colours: 0 top left, 1 top right, 2 bottom left, 3 bottom right, 4 the most vivid, in the middle.
 */
const AURA: [number, number, number, number, number, number, number][] = [
    [0, 10, 12, 60, 120, 0.55, -10], [1, 90, 10, 60, 120, 1, 8], [4, 48, 36, 45, 120, 0.8, -6],
    [2, 24, 70, 50, 130, 1, 12], [3, 78, 66, 45, 130, 0.66, -12],
];
/** Whatever reaches furthest is black a little before the bottom (the grid). */
const AURA_GUARD = 'linear-gradient(to bottom, black 92%, transparent 100%)';
const NEUTRAL_COLOURS = ['rgba(255,255,255,0.5)', 'rgba(205,205,205,0.42)', 'rgba(150,150,150,0.32)', 'rgba(110,110,110,0.28)', 'rgba(235,235,235,0.38)'];
const Aura: React.FC<{ colours: (string | undefined)[]; blur: number }> = ({ colours, blur }) => (
    <>
        {AURA.filter(([i]) => colours[i]).map(([i, x, y, w, h, reach, lean]) => {
            const edge = `radial-gradient(${w * 1.4}% ${reach * 100}% at ${x + lean}% 0%, black 35%, transparent 100%)`;
            return (
                <div key={i} data-aura-layer className="absolute inset-0" style={{ WebkitMaskImage: edge, maskImage: edge }}>
                    <div className="absolute -inset-[12%]" style={{ background: `radial-gradient(${w}% ${h}% at ${x}% ${y}%, ${colours[i]}, transparent 72%)`, filter: `blur(${blur}px) saturate(1.25)` }} />
                </div>
            );
        })}
    </>
);

/** Full colour down to 20 %, then a long ease out to nothing at the bottom (smoothstep, so no visible start or end). */
const EASED_FADE = `linear-gradient(to bottom, ${[0, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1]
    .map((t) => { const x = Math.max(0, (t - 0.2) / 0.8); const a = 1 - x * x * (3 - 2 * x); return `rgba(0,0,0,${a.toFixed(3)}) ${Math.round(t * 100)}%`; }).join(', ')})`;

/** The neutral glow: soft whites and greys. */
const NEUTRAL = 'radial-gradient(90% 70% at 25% 15%, rgba(255,255,255,0.55), rgba(160,160,160,0.35) 45%, rgba(60,60,60,0.2) 75%, transparent), radial-gradient(70% 60% at 85% 30%, rgba(200,200,200,0.4), transparent 70%)';

const ProfileGlow: React.FC<{ glow?: Glow | null; amount?: number; className?: string; height?: number; top?: number; transition?: string; /** The top bar's strip: no fade, full strength (the bar sets it). */ strip?: boolean }> = ({ glow, amount = 1, className = '', height = GLOW_HEIGHT, top = 0, transition, strip }) => {
    const [failed, setFailed] = useState(false);
    useEffect(() => setFailed(false), [glow?.src]);
    // An eased fade to black (owner 2026-12-13: smooth, like the card's, never a line where it ends).
    const neutral = glow === null || failed;
    // The aura ends by itself; only the colour wash (colours that couldn't be read) needs the straight fade.
    const aura = !strip && (neutral || !!glow?.colors);
    const fade = strip ? 'none' : aura ? AURA_GUARD : EASED_FADE;
    return (
        <div
            aria-hidden
            data-profile-glow={strip ? undefined : true}
            data-glow-strip={strip || undefined}
            data-glow-neutral={neutral || undefined}
            data-glow-source={glow?.src}
            data-glow-mix={glow?.colors ? true : undefined}
            className={`absolute inset-x-0 overflow-hidden pointer-events-none ${className}`}
            style={{ top, height, opacity: strip ? 1 : GLOW_OPACITY * Math.max(0, Math.min(1, amount)), transition, WebkitMaskImage: fade, maskImage: fade }}
        >
            {glow === undefined ? null : aura
                ? <Aura colours={neutral ? NEUTRAL_COLOURS : glow!.colors!.map(tone)} blur={neutral ? 20 : 26} />
                : neutral
                ? <div className="absolute inset-0" style={{ background: NEUTRAL, filter: 'blur(20px)' }} />
                : glow!.colors
                    ? <div className="absolute -inset-[10%]" style={{ background: mixOf(glow!.colors), filter: 'blur(24px) saturate(1.25)' }} />
                    // The colours couldn't be read: the picture, so blurred and darkened it reads as colour, not as a photo.
                    : <img src={glow!.src} alt="" onError={() => setFailed(true)} className="absolute -inset-[40%] w-[180%] h-[180%] max-w-none object-cover" style={{ filter: `blur(60px) saturate(1.25) brightness(${DARKEN})` }} />}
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
