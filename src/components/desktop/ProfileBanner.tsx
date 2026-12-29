import React, { useState } from 'react';
import { ALMOST_BLACK, brightness } from '../../utils/brightness';

/** Covers already read: shown again (the card turning into the full profile) they are there at once, with their veil. */
const veils = new Map<string, number>();
/** Covers that can't be loaded or are almost black: the header would be an empty black, so it keeps the glow (owner 2026-12-28). */
const unusable = new Set<string>();
/** The cover to show, if there is one worth showing, and who to tell when it turns out not to be. */
export const useCover = (url: string | undefined) => {
    const [, setCount] = useState(0);
    return [url && !unusable.has(url) ? url : undefined, () => { if (url) { unusable.add(url); setCount((n) => n + 1); } }] as const;
};

/** A profile's cover behind its header (docs/history/design/desktop/round4-profile.jpg; phones too since 2026-12-28), fading
 *  out over the grid's first row. Darkened only as much as the words over it need (owner 2026-12-28, "B"): hardly for a dark
 *  cover, more for a white one or one that can't be read; the words have a shadow too (src/index.css). A phone
 *  and a column have a narrower header: a lower one. */
const ProfileBanner: React.FC<{ url: string; onUnusable: () => void; isLow?: boolean; top?: number | string; opacity?: number; transition?: string }> = ({ url, onUnusable, isLow, top = 'calc(-52px - var(--sat))', opacity, transition }) => {
    const [read, setRead] = useState(() => (veils.has(url) ? { url, veil: veils.get(url)! } : null));
    const [wasKnown] = useState(!!read);
    // The site may not allow reading a picture it already gave: then the cover is asked for as always.
    const [plain, setPlain] = useState<string | null>(null);
    const veil = read?.url === url ? read.veil : 0.58;
    const measure = (img: HTMLImageElement) => {
        const light = plain === url ? null : brightness(img);
        if (light === null) return;
        if (light < ALMOST_BLACK) { onUnusable(); return; }
        const next = Math.round(Math.min(0.58, Math.max(0.15, 1 - 0.42 / Math.max(light, 0.01))) * 100) / 100;
        veils.set(url, next);
        setRead({ url, veil: next });
    };
    return (
        <div aria-hidden="true" data-profile-banner data-veil={veil} className={`absolute inset-x-0 ${isLow ? 'h-[260px]' : 'h-[380px]'} pointer-events-none`} style={{ top, opacity, transition, maskImage: 'linear-gradient(to bottom, #000 35%, transparent)' }}>
            <img
                key={plain === url ? 'plain' : 'readable'}
                src={url}
                alt=""
                crossOrigin={plain === url ? undefined : 'anonymous'}
                onLoad={(e) => measure(e.currentTarget)}
                onError={() => { if (plain === url) onUnusable(); else setPlain(url); }}
                className={`w-full h-full object-cover ${wasKnown ? '' : 'animate-fade-in'}`}
            />
            <div className="absolute inset-0" style={{ background: `linear-gradient(to bottom, rgb(0 0 0 / ${veil}), rgb(0 0 0 / ${Math.min(0.7, veil + 0.25)}))` }} />
        </div>
    );
};
export default ProfileBanner;
