import React from 'react';
import { waveBox } from '../../hooks/useTileReveal';

/** The empty boxes of a grid whose posts are still coming (hooks/useTileReveal.ts). `className`: the shape of each one. */
export const TileBoxes: React.FC<{ count: number; className: string | ((i: number) => string) }> = ({ count, className }) => (
    <>{Array.from({ length: count }, (_, i) => <div key={`box-${i}`} ref={waveBox} data-tile-box aria-hidden className={`tile-box ${typeof className === 'string' ? className : className(i)}`} />)}</>
);

/** How many boxes follow `count` tiles in rows of three: the row begun and two more; plenty on a big screen. */
export const boxesAfter = (count: number, big: boolean) => big ? 14 : 6 + (3 - (count % 3)) % 3;
