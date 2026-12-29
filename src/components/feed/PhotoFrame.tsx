import React, { useLayoutEffect, useRef, useState } from 'react';
import { FOCUS_EASE, FOCUS_MS, fullBox } from './postLayout';
import { srcShapes } from './photoMemory';
import type { FullScreen } from './FullBox';

/**
 * One photo of a post, drawn the same everywhere: the post's own, each of a carousel's and a thread's neighbours. A
 * box with the photo's shape covering the post (or inside it with Fit), sized by CSS against the post
 * (`container-type: size`), so it is right before any measuring; a photo wider than the post pans slowly inside it.
 * Full screen only scales it (never resized: phones would draw it again on every frame, owner 2026-12-13).
 */
export const PhotoFrame: React.FC<{
    src?: string;
    alt?: string;
    /** Width / height, as far as it is known; the loaded picture's own wins. */
    shape?: number | null;
    fit: 'cover' | 'contain';
    /** The phone's full screen; none on a big screen, where a photo is always whole. */
    full?: FullScreen;
    /** Its pan runs (the photo on screen); else it waits at `panMs`. */
    pans?: boolean;
    panMs?: number;
    shown?: boolean;
    eager?: boolean;
    imgRef?: React.RefObject<HTMLImageElement | null>;
    onLoad?: (e: React.SyntheticEvent<HTMLImageElement>) => void;
    /** The post's own photo (`data-photo-frame`), not a neighbour's. */
    main?: boolean;
}> = ({ src, alt = '', shape, fit, full, pans = false, panMs = 0, shown = true, eager = true, imgRef, onLoad, main }) => {
    const [, redraw] = useState(0);
    const ownRef = useRef<HTMLImageElement>(null);
    const ref = imgRef ?? ownRef;
    const ratio = (src && srcShapes.get(src)) || shape || undefined;
    const cover = fit === 'cover';
    const wide = cover && !!ratio;
    const width = ratio ? `${cover ? 'max' : 'min'}(100cqw, calc(100cqh * ${ratio}))` : '100cqw';
    const on = !!full?.on, moves = !!full?.moves;
    let scale = 1;
    if (on && ratio && full!.screen.width) {
        const { width: W, height: H } = full!.screen;
        scale = fullBox(ratio, full!.screen).w / (cover ? Math.max(W, H * ratio) : Math.min(W, H * ratio));
    }

    // Full screen shows the whole photo: the pan glides back to the middle from where it was (stopping it at once made
    // the photo jump), and starts again from the middle afterwards. A photo that comes in full screen is in the middle
    // from the start: it kept its pan's place and showed moved to one side, out of its frame (owner 2026-12-29).
    const inMiddle = useRef(false);
    useLayoutEffect(() => {
        const img = ref.current;
        if (!img || !wide || inMiddle.current === on) return;
        inMiddle.current = on;
        if (on) {
            const at = moves ? getComputedStyle(img).transform : 'none';
            img.style.animation = 'none';
            if (moves && at !== 'none') {
                img.style.transition = 'none';
                img.style.transform = at;
                void img.offsetWidth;
                img.style.transition = `transform ${FOCUS_MS}ms ${FOCUS_EASE}, opacity 200ms, border-radius 200ms`;
            }
            img.style.transform = 'translateX(0px)';
        } else {
            img.style.transition = '';
            img.style.transform = '';
            img.style.animation = pans ? 'photo-pan 20s linear -10s infinite alternate' : '';
            if (!pans) { img.style.animationPlayState = 'paused'; img.style.animationDelay = `${-panMs}ms`; }
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [on, wide]);

    return (
        <div
            data-photo-frame={main ? '' : undefined}
            className="absolute pointer-events-none will-change-transform"
            style={{ left: '50%', top: '50%', width, height: ratio ? undefined : '100cqh', aspectRatio: ratio, transform: `translate(-50%, -50%) scale(${scale})`, transition: moves ? `transform ${FOCUS_MS}ms ${FOCUS_EASE}` : 'none' }}
        >
            <img
                ref={ref}
                src={src}
                alt={alt}
                loading={eager ? 'eager' : 'lazy'}
                className={`pointer-events-none block w-full h-full transition-[opacity,border-radius] duration-200 ${shown ? 'opacity-100' : 'opacity-0'} object-${fit} ${wide ? 'photo-pan' : ''}`}
                // The slow pan moves the photo (a transform, not object-position: no redraw per frame).
                style={{ ['--pan' as string]: wide ? `calc((${width} - 100cqw) / 2)` : '0px', borderRadius: on && ratio ? `${28 / scale}px` : 0, animationPlayState: pans && !on ? 'running' : 'paused', animationDelay: `${-panMs}ms` }}
                onLoad={(e) => { onLoad?.(e); redraw((n) => n + 1); }}
            />
        </div>
    );
};
