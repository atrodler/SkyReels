import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { usePostOnScreen } from '../../utils/desktop';

const W = 96, H = 54;
/** A post passed quickly doesn't light up; the change from one light to the next, in few, tiny steps. */
const SETTLE_MS = 180, FADE_MS = 900, STEP_MS = 40;

const canvasOf = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

/** How strong the light is: behind the whole app, and in the frame of a post opened from somewhere. */
const SOFT = 0.3, STRONG = 0.55;

/** The picture's colours, blurred by making it tiny and big again (no filter to work out). */
const lightOf = (img: HTMLImageElement, strength: number) => {
    const tiny = canvasOf(12, 7), light = canvasOf(W, H);
    const t = tiny.getContext('2d'), l = light.getContext('2d');
    if (!t || !l) return null;
    t.imageSmoothingQuality = 'high';
    t.filter = 'saturate(1.5)';
    const scale = Math.max(12 / img.naturalWidth, 7 / img.naturalHeight), w = img.naturalWidth * scale, h = img.naturalHeight * scale;
    t.drawImage(img, (12 - w) / 2, (7 - h) / 2, w, h);
    l.fillStyle = '#000';
    l.fillRect(0, 0, W, H);
    l.globalAlpha = strength;
    l.imageSmoothingQuality = 'high';
    // Its edge pixels stay out: smoothing darkens them.
    l.drawImage(tiny, 0.5, 0.5, 11, 6, 0, 0, W, H);
    return light;
};

/**
 * Big screens: the soft light of the post on screen, behind everything. It keeps the last one while there is no picture
 * (a text post, another page). One canvas of 96 × 54 px, stretched: a new post's light is mixed into it little by
 * little, so no big layer is added, faded or drawn by React (owner 2026-12-25: the change was abrupt and heavy).
 * `frame`: the box of an opened post, the one with a back button. Its light is the same picture's but stronger than the one
 * behind the app, with a lit edge: with the same light only its line was seen (owner 2026-12-30, option "B").
 * `whileNone`: the picture used while no post has been on screen yet (another page chosen before the feed was there).
 */
const PostGlow: React.FC<{ frame?: boolean; whileNone?: string }> = ({ frame: isFrame, whileNone }) => {
    const post = usePostOnScreen()?.post;
    const onScreen = post ? post.thumbUrl || post.imageUrl : undefined;
    const ref = useRef<HTMLCanvasElement>(null);
    const shown = useRef<string>(undefined);
    /** There is some light in it: the next one is mixed into it. */
    const isLit = useRef(false);
    // One over a page starts from the light behind the app (a frame, stronger): never black, also over a post without a picture.
    useLayoutEffect(() => {
        const ctx = ref.current?.getContext('2d', { alpha: false });
        const behind = document.querySelector<HTMLCanvasElement>('[data-post-glow="app"] canvas');
        if (!ctx || !behind || behind === ctx.canvas) return;
        isLit.current = true;
        ctx.drawImage(behind, 0, 0);
        if (!isFrame) return;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = STRONG / SOFT - 1;
        ctx.drawImage(behind, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
    }, [isFrame]);
    // What is being painted goes on when its post leaves the screen (another page is chosen); only another picture stops it.
    // Before, leaving Home before its first light was done left every page black until another post (owner 2026-12-31).
    const painting = useRef<{ src: string; stop: () => void }>(undefined);
    useEffect(() => () => { painting.current?.stop(); painting.current = undefined; }, []);
    useEffect(() => {
        const src = onScreen ?? (isLit.current || painting.current ? undefined : whileNone);
        if (!src || src === painting.current?.src) return;
        painting.current?.stop();
        painting.current = undefined;
        if (src === shown.current) return;
        let alive = true, frame = 0;
        const timer = setTimeout(async () => {
            const img = new Image();
            img.decoding = 'async';
            img.src = src;
            // Decoded away from the page's own thread.
            const decoded = await img.decode().then(() => true, () => false);
            if (!alive) return;
            const ctx = ref.current?.getContext('2d', { alpha: false });
            const next = decoded && img.naturalWidth ? lightOf(img, isFrame ? STRONG : SOFT) : null;
            if (!ctx || !next) { painting.current = undefined; return; }
            const before = canvasOf(W, H);
            before.getContext('2d')?.drawImage(ctx.canvas, 0, 0);
            const first = !isLit.current;
            const start = performance.now();
            let last = 0;
            const step = (now: number) => {
                const p = first ? 1 : Math.min(1, Math.max(0, now - start) / FADE_MS);
                if (now - last >= STEP_MS || p === 1) {
                    last = now;
                    ctx.globalAlpha = 1;
                    ctx.drawImage(before, 0, 0);
                    ctx.globalAlpha = p * p * (3 - 2 * p);
                    ctx.drawImage(next, 0, 0);
                    // Cut short by another picture, neither of the two is the one there.
                    isLit.current = true;
                    shown.current = undefined;
                }
                if (p < 1) frame = requestAnimationFrame(step);
                else { shown.current = src; painting.current = undefined; }
            };
            frame = requestAnimationFrame(step);
        }, isLit.current ? SETTLE_MS : 0);
        painting.current = { src, stop: () => { alive = false; clearTimeout(timer); cancelAnimationFrame(frame); } };
    }, [onScreen, whileNone, isFrame]);
    return (
        <div aria-hidden="true" data-post-glow={isFrame ? 'frame' : 'app'} className="absolute inset-0 overflow-hidden pointer-events-none bg-black">
            <canvas ref={ref} width={W} height={H} className="absolute inset-0 w-full h-full" />
        </div>
    );
};
export default PostGlow;
