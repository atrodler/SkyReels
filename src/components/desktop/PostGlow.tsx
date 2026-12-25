import React, { useEffect, useState } from 'react';
import { usePostOnScreen } from '../../utils/desktop';

/** Big screens: the soft light of the post on screen, behind everything (its small picture, blurred). It keeps the
 *  last picture while there is none (a text post, another page), and a new one fades in over it. The blur is done
 *  once on a tiny copy (a tenth of the screen), then stretched by the GPU: on the whole screen it was slow. */
const PostGlow: React.FC = () => {
    const post = usePostOnScreen()?.post;
    const src = post ? post.thumbUrl || post.imageUrl : undefined;
    const [layers, setLayers] = useState<string[]>([]);
    useEffect(() => { if (src) setLayers((l) => (l[l.length - 1] === src ? l : [...l.slice(-1), src])); }, [src]);
    return (
        <div aria-hidden="true" data-post-glow className="absolute inset-0 overflow-hidden pointer-events-none bg-black">
            {layers.map((s) => (
                <div key={s} className="absolute left-1/2 top-1/2 w-[10%] h-[10%] will-change-transform" style={{ transform: 'translate(-50%, -50%) scale(12)' }}>
                    <img src={s} alt="" className="w-full h-full object-cover blur-[6px] saturate-150 opacity-60 animate-fade-in" />
                </div>
            ))}
            <div className="absolute inset-0 bg-black/50" />
        </div>
    );
};
export default PostGlow;
