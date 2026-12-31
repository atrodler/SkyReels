import React, { useEffect, useRef, useState } from 'react';
import type { Post } from '../../types';
import { useBigScreen } from '../../utils/desktop';
import { useSmallVideo } from '../../hooks/useSmallVideo';
import { TileWords } from './TileWords';
import { openInNewTab } from '../../utils/address';
import { setTileMenu } from '../../utils/tileMenu';

/** How long the pointer stays on a video before it plays: crossing the grid loads nothing. */
const WAIT_MS = 220;
const clock = (s: number) => `${Math.floor(s / 60)}:${Math.floor(s % 60).toString().padStart(2, '0')}`;

/** The video itself, silent, over the tile's picture: the time left at the top right, how far it is along the bottom. */
const Playing: React.FC<{ src: string }> = ({ src }) => {
    const video = useRef<HTMLVideoElement>(null), left = useRef<HTMLSpanElement>(null), line = useRef<HTMLSpanElement>(null);
    const [moving, setMoving] = useState(false);
    useSmallVideo(video, src, { maxBufferLength: 6, maxMaxBufferLength: 10 });
    return (
        <span data-tile-playing={moving || undefined} className={`absolute inset-0 pointer-events-none ${moving ? '' : 'opacity-0 [--tile-rest:0]'}`}>
            <video ref={video} muted loop autoPlay playsInline disableRemotePlayback className="absolute inset-0 w-full h-full object-cover"
                onTimeUpdate={(e) => {
                    const v = e.currentTarget;
                    if (!isFinite(v.duration) || !v.currentTime) return;
                    setMoving(true);
                    if (left.current) left.current.textContent = clock(Math.max(0, v.duration - v.currentTime));
                    if (line.current) line.current.style.width = `${(v.currentTime / v.duration) * 100}%`;
                }} />
            <span ref={left} className="absolute right-1.5 top-1.5 z-[12] h-[18px] px-1.5 flex items-center rounded-full bg-black/70 text-[9.5px] font-black text-white tabular-nums" />
            <span className="absolute inset-x-0 bottom-0 z-[12] h-[3px] bg-white/30"><span ref={line} className="block h-full bg-white" /></span>
        </span>
    );
};

const Live: React.FC<{ post: Post; words: boolean }> = ({ post, words }) => {
    const mark = useRef<HTMLSpanElement>(null);
    const [on, setOn] = useState(false);
    const now = useRef(post);
    now.current = post;
    const plays = !!post.videoUrl && !post.contentWarning;
    useEffect(() => {
        const tile = mark.current?.closest<HTMLElement>('.desk-tile');
        if (!tile) return;
        let timer: ReturnType<typeof setTimeout>;
        // Not while the tile is still loading (hooks/useTileReveal.ts).
        const play = () => { if (tile.matches('[data-tile-state], [data-tile-late]')) timer = setTimeout(play, WAIT_MS); else setOn(true); };
        const enter = (e: PointerEvent) => { if (!plays || e.pointerType === 'touch') return; clearTimeout(timer); timer = setTimeout(play, WAIT_MS); };
        const leave = () => { clearTimeout(timer); setOn(false); };
        const menu = (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); setTileMenu({ post: now.current, x: e.clientX, y: e.clientY }); };
        // As with any link: Ctrl (or the wheel's button) opens it in a new tab.
        const click = (e: MouseEvent) => {
            if (!(e.type === 'auxclick' ? e.button === 1 : e.ctrlKey || e.metaKey)) return;
            e.preventDefault(); e.stopPropagation();
            openInNewTab(now.current);
        };
        const noScroll = (e: MouseEvent) => { if (e.button === 1) e.preventDefault(); };
        tile.addEventListener('pointerenter', enter);
        tile.addEventListener('pointerleave', leave);
        tile.addEventListener('contextmenu', menu);
        tile.addEventListener('click', click, true);
        tile.addEventListener('auxclick', click);
        tile.addEventListener('mousedown', noScroll);
        return () => {
            clearTimeout(timer);
            tile.removeEventListener('pointerenter', enter);
            tile.removeEventListener('pointerleave', leave);
            tile.removeEventListener('contextmenu', menu);
            tile.removeEventListener('click', click, true);
            tile.removeEventListener('auxclick', click);
            tile.removeEventListener('mousedown', noScroll);
        };
    }, [plays]);
    return <>{on && plays && <Playing src={post.videoUrl!} />}<TileWords post={post} words={words} /><span ref={mark} hidden /></>;
};

/** Big screens: a tile of any grid comes alive (owner 2026-12-27, idea 9). Its video plays under the mouse, the right button
 *  has the post's actions, and what the post says comes up over its picture (`words={false}`: the tile shows it already). Goes right after the tile's picture; draws nothing on a phone. */
export const LiveTile: React.FC<{ post: Post; words?: boolean }> = ({ post, words = true }) => (useBigScreen() ? <Live post={post} words={words} /> : null);
