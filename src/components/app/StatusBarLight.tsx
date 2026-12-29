import React, { useEffect, useRef, useState } from 'react';
import { useStatusLight } from '../../utils/statusLight';
import type { SidePage } from '../../utils/sideMode';

/** Tiny on purpose: stretched, it is already blurred, and nothing has to be worked out while the app is drawn. */
const W = 96, H = 16;
const CORNER = 22;
const FADE_STEPS = 6, FADE_STEP_MS = 40;
/** Where there is no picture (the login page, a page still loading): the app's own dark blue. */
const PLAIN = '#1b2431';

const canvasOf = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** The tops of the pictures, side by side, blurred by making them tiny and big again, and dark enough for the white clock. */
const lightOf = (pictures: HTMLImageElement[]) => {
    const tw = 12, th = 3, tiny = canvasOf(tw, th), light = canvasOf(W, H);
    const t = tiny.getContext('2d'), l = light.getContext('2d');
    if (!t || !l) return null;
    t.imageSmoothingQuality = l.imageSmoothingQuality = 'high';
    t.filter = 'saturate(1.35) brightness(0.55)';
    const each = tw / pictures.length;
    pictures.forEach((img, i) => t.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight * 0.14, i * each, 0, each, th));
    l.fillStyle = PLAIN;
    l.fillRect(0, 0, W, H);
    // Its edge pixels stay out: smoothing darkens them.
    l.drawImage(tiny, 0.5, 0.5, tw - 1, th - 1, 0, 0, W, H);
    return light;
};
const plainOf = (colour: string) => {
    const c = canvasOf(W, H), ctx = c.getContext('2d');
    if (ctx) { ctx.fillStyle = colour; ctx.fillRect(0, 0, W, H); }
    return c;
};
const load = async (src: string) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    try { await img.decode(); return img.naturalWidth ? img : null; } catch { return null; }
};

/** The strip, then the two corners that make the app under it look round (they cover its square ones: cutting the whole
 *  app to that shape would cost on every frame). */
const corner = (at: string) => `radial-gradient(circle at ${at} 100%, transparent ${CORNER - 0.5}px, #000 ${CORNER}px)`;
const MASK: React.CSSProperties = {
    maskImage: `linear-gradient(#000, #000), ${corner('100%')}, ${corner('0%')}`,
    // 1 px more: a post keeps its own first line black (FeedItem's data-edge).
    maskSize: `100% calc(var(--sat) + 1px), ${CORNER}px ${CORNER}px, ${CORNER}px ${CORNER}px`,
    maskPosition: '0 0, 0 100%, 100% 100%',
    maskRepeat: 'no-repeat',
};

/**
 * The phone's status bar in the Android app (design "A", owner 2026-12-29): the app starts under it, with round corners, and
 * behind the clock there is the light of what is on top of the screen (utils/statusLight.ts). Nothing at all where the
 * page has no status bar over it (`--sat` is 0: the web, a tablet).
 */
const StatusBarLight: React.FC<{ page?: SidePage }> = ({ page }) => {
    const light = useStatusLight(page);
    const box = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const [hasBar, setHasBar] = useState(false);
    useEffect(() => {
        const seen = new ResizeObserver(([e]) => setHasBar(e.contentRect.height > 0));
        if (box.current) seen.observe(box.current);
        return () => seen.disconnect();
    }, []);
    const key = light ? JSON.stringify(light) : '';
    const painted = useRef(false);
    useEffect(() => {
        if (!hasBar) return;
        let alive = true, timer: ReturnType<typeof setTimeout> | undefined;
        void (async () => {
            const pictures = light && 'pictures' in light ? (await Promise.all(light.pictures.map(load))).filter((i) => i !== null) : [];
            const ctx = canvas.current?.getContext('2d', { alpha: false });
            const next = pictures.length ? lightOf(pictures) : plainOf(light && 'colour' in light ? light.colour : PLAIN);
            if (!alive || !ctx || !next) return;
            const before = canvasOf(W, H);
            before.getContext('2d')?.drawImage(ctx.canvas, 0, 0);
            let step = painted.current ? 0 : FADE_STEPS - 1;
            const mix = () => {
                step++;
                ctx.globalAlpha = 1;
                ctx.drawImage(before, 0, 0);
                ctx.globalAlpha = step / FADE_STEPS;
                ctx.drawImage(next, 0, 0);
                if (step < FADE_STEPS) timer = setTimeout(mix, FADE_STEP_MS);
            };
            mix();
            painted.current = true;
        })();
        return () => { alive = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, hasBar]);
    return (
        <>
            <div ref={box} aria-hidden="true" className="fixed top-0 left-0 w-px h-[var(--sat)] pointer-events-none" />
            {hasBar && (
                <div aria-hidden="true" data-status-light className="fixed inset-x-0 top-0 z-[1100] pointer-events-none" style={{ height: `calc(var(--sat) + ${CORNER}px)`, ...MASK }}>
                    <canvas ref={canvas} width={W} height={H} className="block w-full h-full" />
                </div>
            )}
        </>
    );
};
export default StatusBarLight;
