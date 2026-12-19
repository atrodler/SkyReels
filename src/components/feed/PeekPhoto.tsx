import React, { useState } from 'react';
import { srcShapes, rememberPhoto } from './photoMemory';

/** A thread's neighbour photo while the post slides (owner 2026-12-16): drawn like the photo it becomes — the same
 *  size and the same point of its slow pan, held still — so it carries on from there once it settles, like a
 *  carousel's photos. `panMs` is where its pan was left (0 = its start). */
export const PeekPhoto: React.FC<{ src: string; shape?: number; panMs: number }> = ({ src, shape, panMs }) => {
    const [known, setKnown] = useState<number | undefined>(srcShapes.get(src) ?? shape);
    if (!known) return <img src={src} alt="" className="block w-full h-full object-cover" onLoad={(e) => { rememberPhoto(e.currentTarget); setKnown(srcShapes.get(src)); }} />;
    const width = `max(100cqw, calc(100cqh * ${known}))`;
    return (
        <div className="absolute pointer-events-none" style={{ left: '50%', top: '50%', width, aspectRatio: `${known}`, transform: 'translate(-50%, -50%)' }}>
            <img src={src} alt="" className="block w-full h-full object-cover photo-pan"
                style={{ ['--pan' as string]: `calc((${width} - 100cqw) / 2)`, animationPlayState: 'paused', animationDelay: `${-panMs}ms` }}
                onLoad={(e) => { rememberPhoto(e.currentTarget); const k = srcShapes.get(src); if (k && Math.abs(k - known) > 0.01) setKnown(k); }} />
        </div>
    );
};
