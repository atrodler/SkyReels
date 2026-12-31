import React from 'react';
import type { Post } from '../../types';

/** Big screens: what a post says, over its picture while the pointer is on the tile, on a shade that rises from the bottom only
 *  (owner 2026-12-31). `.tile-shade`, `.tile-words` in src/index.css: until then neither is drawn. */
export const TileWords: React.FC<{ post: Post }> = ({ post }) => {
    const words = post.text?.trim();
    if (!words || post.contentWarning || !(post.thumbUrl || post.imageUrl)) return null;
    return <><span aria-hidden className="tile-shade" /><span aria-hidden data-tile-words className="tile-words">{words}</span></>;
};
