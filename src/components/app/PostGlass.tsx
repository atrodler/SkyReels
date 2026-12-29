import React, { useEffect, useRef, useState } from 'react';
import { usePostLight, type PostLight } from '../../utils/postLight';

/** Tiny on purpose: stretched, it is already blurred, and nothing has to be worked out while the app is drawn. */
const TINY_W = 24, TINY_H = 4, W = 96, H = 16;
const FADE_STEPS = 6, FADE_STEP_MS = 40;

const canvasOf = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const load = async (src: string) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    try { await img.decode(); return img.naturalWidth ? img : null; } catch { return null; }
};

/** The top `bar` px of the post as it is on screen (its picture covering it or whole), upside down so its colours go on
 *  across the edge, blurred, under the headers' own dark tint. */
const glassOf = (light: PostLight, img: HTMLImageElement | null, bar: number) => {
    const tiny = canvasOf(TINY_W, TINY_H), glass = canvasOf(W, H);
    const t = tiny.getContext('2d'), g = glass.getContext('2d');
    if (!t || !g) return null;
    t.fillStyle = 'colour' in light ? light.colour : '#000';
    t.fillRect(0, 0, TINY_W, TINY_H);
    if (img && 'picture' in light && light.width && light.height) {
        const { width, height, isWhole } = light;
        const scale = (isWhole ? Math.min : Math.max)(width / img.naturalWidth, height / img.naturalHeight);
        const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
        t.imageSmoothingQuality = 'high';
        t.setTransform(TINY_W / width, 0, 0, -TINY_H / bar, 0, TINY_H);
        t.drawImage(img, (width - w) / 2, (height - h) / 2, w, h);
    }
    g.imageSmoothingQuality = 'high';
    // Its edge pixels stay out: smoothing darkens them.
    g.drawImage(tiny, 0.5, 0.5, TINY_W - 1, TINY_H - 1, 0, 0, W, H);
    // The headers' glass (40 %), and a bit more: the white clock is read over a white photo too.
    g.fillStyle = 'rgb(10 12 14 / 0.49)';
    g.fillRect(0, 0, W, H);
    return glass;
};

/**
 * The strip behind the phone's status bar over a post (Android app, owner 2026-12-29). The post starts under the bar, so none
 * of it is covered; this looks like the headers' frosted glass, painted from the post's own picture only when it changes:
 * nothing over the post shows through it. Its two sides curve down around the post. No height where there is no bar.
 */
const PostGlass: React.FC<{ isHidden: boolean; transition: string }> = ({ isHidden, transition }) => {
    const light = usePostLight();
    const box = useRef<HTMLDivElement>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const [bar, setBar] = useState(0);
    useEffect(() => {
        const seen = new ResizeObserver(([e]) => setBar(Math.round(e.contentRect.height)));
        if (box.current) seen.observe(box.current);
        return () => seen.disconnect();
    }, []);
    const key = light && JSON.stringify(light);
    const isPainted = useRef(false);
    useEffect(() => {
        if (!bar || !light) return;
        let isAlive = true, timer: ReturnType<typeof setTimeout> | undefined;
        void (async () => {
            const next = glassOf(light, 'picture' in light ? await load(light.picture) : null, bar);
            const ctx = canvas.current?.getContext('2d', { alpha: false });
            if (!isAlive || !ctx || !next) return;
            const before = canvasOf(W, H);
            before.getContext('2d')?.drawImage(ctx.canvas, 0, 0);
            let step = isPainted.current ? 0 : FADE_STEPS - 1;
            const mix = () => {
                step++;
                ctx.globalAlpha = 1;
                ctx.drawImage(before, 0, 0);
                ctx.globalAlpha = step / FADE_STEPS;
                ctx.drawImage(next, 0, 0);
                if (step < FADE_STEPS) timer = setTimeout(mix, FADE_STEP_MS);
            };
            mix();
            isPainted.current = true;
        })();
        return () => { isAlive = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, bar]);
    return (
        <div ref={box} aria-hidden="true" data-post-glass className="absolute top-0 inset-x-0 z-[68] overflow-hidden pointer-events-none" style={{ transition, opacity: light && !isHidden ? 1 : 0 }}>
            <canvas ref={canvas} width={W} height={H} className="block w-full h-full" />
        </div>
    );
};
export default PostGlass;
