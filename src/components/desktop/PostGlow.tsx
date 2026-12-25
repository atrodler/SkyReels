import React, { useEffect, useRef, useState } from 'react';
import { usePostOnScreen } from '../../utils/desktop';

const W = 96, H = 54;

/** The picture's colours, painted once: blurred, darkened, no filter left for the browser to work out on each frame. */
const paint = (canvas: HTMLCanvasElement, img: HTMLImageElement) => {
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx || !img.naturalWidth) return;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    // A little bigger than the canvas (cover), so the blur brings no dark edges in.
    const scale = Math.max((W * 1.2) / img.naturalWidth, (H * 1.2) / img.naturalHeight);
    const w = img.naturalWidth * scale, h = img.naturalHeight * scale;
    ctx.globalAlpha = 0.3;
    ctx.filter = 'blur(5px) saturate(1.5)';
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
};

const Light: React.FC<{ img: HTMLImageElement }> = ({ img }) => {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => { if (ref.current) paint(ref.current, img); }, [img]);
    return <canvas ref={ref} width={W} height={H} className="absolute inset-0 w-full h-full animate-fade-in" />;
};

/** Big screens: the soft light of the post on screen, behind everything. It keeps the last picture while there is none
 *  (a text post, another page), and a new one fades in over it. */
const PostGlow: React.FC = () => {
    const post = usePostOnScreen()?.post;
    const src = post ? post.thumbUrl || post.imageUrl : undefined;
    const [layers, setLayers] = useState<HTMLImageElement[]>([]);
    useEffect(() => {
        if (!src) return;
        let alive = true;
        const img = new Image();
        img.onload = () => { if (alive) setLayers((l) => (l[l.length - 1]?.src === img.src ? l : [...l.slice(-1), img])); };
        img.src = src;
        return () => { alive = false; };
    }, [src]);
    // Once the new one covers it, the old one goes.
    useEffect(() => {
        if (layers.length < 2) return;
        const timer = setTimeout(() => setLayers((l) => l.slice(-1)), 1000);
        return () => clearTimeout(timer);
    }, [layers]);
    return (
        <div aria-hidden="true" data-post-glow className="absolute inset-0 overflow-hidden pointer-events-none bg-black">
            {layers.map((img) => <Light key={img.src} img={img} />)}
        </div>
    );
};
export default PostGlow;
