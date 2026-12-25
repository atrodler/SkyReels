import React, { useEffect, useState } from 'react';
import { usePostOnScreen } from '../../utils/desktop';

/** Big screens: the soft light of the post on screen, behind everything (its small picture, blurred). It keeps the
 *  last picture while there is none (a text post, another page), and a new one fades in over it. */
const PostGlow: React.FC = () => {
    const post = usePostOnScreen()?.post;
    const src = post ? post.thumbUrl || post.imageUrl : undefined;
    const [layers, setLayers] = useState<string[]>([]);
    useEffect(() => { if (src) setLayers((l) => (l[l.length - 1] === src ? l : [...l.slice(-1), src])); }, [src]);
    return (
        <div aria-hidden="true" data-post-glow className="absolute inset-0 overflow-hidden pointer-events-none bg-black">
            {layers.map((s) => (
                <img key={s} src={s} alt="" className="absolute -inset-[10%] w-[120%] h-[120%] max-w-none object-cover blur-[70px] saturate-150 opacity-60 animate-fade-in" />
            ))}
            <div className="absolute inset-0 bg-black/50" />
        </div>
    );
};
export default PostGlow;
