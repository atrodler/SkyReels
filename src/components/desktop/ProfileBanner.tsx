import React, { useState } from 'react';

/** How bright a cover is, 0..1 (its brightest quarter, from an 8×8 copy). `null` = it can't be read. */
const brightness = (img: HTMLImageElement) => {
    try {
        const c = document.createElement('canvas');
        c.width = c.height = 8;
        const ctx = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
        ctx.drawImage(img, 0, 0, 8, 8);
        const d = ctx.getImageData(0, 0, 8, 8).data;
        const all: number[] = [];
        for (let k = 0; k < d.length; k += 4) all.push((0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) / 255);
        all.sort((a, b) => b - a);
        return all.slice(0, 16).reduce((a, b) => a + b, 0) / 16;
    } catch { return null; }
};

/** Big screens: a profile's cover behind its header (docs/history/design/desktop/round4-profile.jpg), fading out over
 *  the grid's first row. Darkened only as much as the words over it need (owner 2026-12-28, "B"): hardly for a dark
 *  cover, more for a white one or one that can't be read; the words have a shadow too (src/index.css). A column is
 *  narrower and has the phone's header: a lower one. */
const ProfileBanner: React.FC<{ url: string; isColumn?: boolean }> = ({ url, isColumn }) => {
    const [read, setRead] = useState<{ url: string; veil: number } | null>(null);
    // The site may not allow reading a picture it already gave: then the cover is asked for as always.
    const [plain, setPlain] = useState<string | null>(null);
    const veil = read?.url === url ? read.veil : 0.58;
    const measure = (img: HTMLImageElement) => {
        const light = plain === url ? null : brightness(img);
        if (light !== null) setRead({ url, veil: Math.round(Math.min(0.58, Math.max(0.15, 1 - 0.42 / Math.max(light, 0.01))) * 100) / 100 });
    };
    return (
        <div aria-hidden="true" data-profile-banner data-veil={veil} className={`absolute inset-x-0 -top-[52px] ${isColumn ? 'h-[260px]' : 'h-[380px]'} pointer-events-none`} style={{ maskImage: 'linear-gradient(to bottom, #000 35%, transparent)' }}>
            <img
                key={plain === url ? 'plain' : 'readable'}
                src={url}
                alt=""
                crossOrigin={plain === url ? undefined : 'anonymous'}
                onLoad={(e) => measure(e.currentTarget)}
                onError={() => setPlain(url)}
                className="w-full h-full object-cover animate-fade-in"
            />
            <div className="absolute inset-0" style={{ background: `linear-gradient(to bottom, rgb(0 0 0 / ${veil}), rgb(0 0 0 / ${Math.min(0.7, veil + 0.25)}))` }} />
        </div>
    );
};
export default ProfileBanner;
