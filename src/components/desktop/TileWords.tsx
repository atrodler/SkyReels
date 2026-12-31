import React from 'react';
import type { Post } from '../../types';

/** Big screens: what a post says, over its picture while the pointer is on the tile, on a shade that rises from the bottom only
 *  (owner 2026-12-31). A text post's card says it already, and a picture may have no words: only the shade. `.tile-shade`, `.tile-words`
 *  in src/index.css: until then neither is drawn. */
export const TileWords: React.FC<{ post: Post; words?: boolean }> = ({ post, words = true }) => {
    if (post.contentWarning) return null;
    const text = words && (post.thumbUrl || post.imageUrl) ? post.text?.trim() : '';
    return <><span aria-hidden className="tile-shade" />{text && <span aria-hidden data-tile-words className="tile-words">{text}</span>}</>;
};
