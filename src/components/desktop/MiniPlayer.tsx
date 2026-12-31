import React, { useEffect, useRef, useState } from 'react';
import { Icons } from '../../constants';
import { useSmallVideo } from '../../hooks/useSmallVideo';
import type { Post } from '../../types';
import { useVolume } from '../../utils/volume';
import { usePostOnScreen } from '../../utils/desktop';

/** The video being watched when another page was chosen, and where it was. */
export interface MiniVideo { post: Post; at: number; shape: number; from: number }

type Corner = 'br' | 'bl' | 'tr' | 'tl';
const KEY = 'skyreels_mini_corner';
const readCorner = (): Corner => { const c = localStorage.getItem(KEY); return c === 'bl' || c === 'tr' || c === 'tl' ? c : 'br'; };
const ROUND = 'w-[34px] h-[34px] flex items-center justify-center rounded-full bg-black/60 border border-white/20 text-white hover:bg-black/85 active:scale-90 transition';

/**
 * Big screens (owner 2026-12-27, idea 4): the video goes on in a small window while another page is open. A click goes back to
 * it where it is by then; it is dragged to any corner. A post on screen (that one again, or another) ends it.
 */
const MiniPlayer: React.FC<{
    video: MiniVideo;
    isMuted: boolean;
    onToggleMute: () => void;
    /** Something darkens the page: it waits, as the feed does. */
    waits: boolean;
    /** Over a chat's writing bar. */
    lifted: boolean;
    onBack: () => void;
    onClose: () => void;
}> = ({ video: { post, at, shape }, isMuted, onToggleMute, waits, lifted, onBack, onClose }) => {
    const ref = useRef<HTMLVideoElement>(null), line = useRef<HTMLSpanElement>(null), box = useRef<HTMLDivElement>(null);
    const [paused, setPaused] = useState(false);
    const [corner, setCorner] = useState(readCorner);
    const volume = useVolume();
    useSmallVideo(ref, post.videoUrl!, { at, maxBufferLength: 15 });
    useEffect(() => { if (ref.current) ref.current.volume = volume; }, [volume]);
    useEffect(() => {
        const v = ref.current;
        if (!v) return;
        const go = () => { if (!paused && !waits) v.play().catch(() => { /* a click plays it */ }); };
        if (paused || waits) v.pause(); else go();
        v.addEventListener('canplay', go);
        return () => v.removeEventListener('canplay', go);
    }, [paused, waits]);

    // Back on it: it goes on from here.
    const now = usePostOnScreen();
    const close = useRef(onClose);
    close.current = onClose;
    useEffect(() => {
        if (!now) return;
        const big = now.post.uri === post.uri ? now.video() : null;
        if (big && ref.current?.currentTime) big.currentTime = ref.current.currentTime;
        close.current();
    }, [now, post.uri]);

    const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
    const end = (e: React.PointerEvent) => {
        const d = drag.current, el = box.current;
        drag.current = null;
        if (!d || !el) return;
        if (!d.moved) { if (e.type === 'pointerup') onBack(); return; }
        const r = el.getBoundingClientRect(), page = document.querySelector('[data-pages]')!.getBoundingClientRect();
        const next = `${r.top + r.height / 2 < page.top + page.height / 2 ? 't' : 'b'}${r.left + r.width / 2 < page.left + page.width / 2 ? 'l' : 'r'}` as Corner;
        el.style.transform = '';
        setCorner(next);
        try { localStorage.setItem(KEY, next); } catch { /* only until the page closes */ }
    };
    const w = shape >= 1 ? 300 : Math.round(Math.max(150, Math.min(216, 340 * shape)));
    const own = { onPointerDown: (e: React.PointerEvent) => e.stopPropagation() };
    return (
        <div
            ref={box} data-mini-player data-corner={corner} role="region" aria-label={`Video by ${post.author.displayName || post.author.handle}, still playing`}
            className="absolute z-[67] rounded-[22px] overflow-hidden bg-black border border-white/25 shadow-[0_26px_80px_rgba(0,0,0,0.8)] text-white cursor-pointer touch-none select-none animate-fade-in"
            style={{
                width: w, height: Math.round(w / shape),
                ...(corner[0] === 'b' ? { bottom: lifted ? 104 : 30 } : { top: 30 + 52 }),
                ...(corner[1] === 'r' ? { right: 'calc(max(var(--stage-right), 12px) + 18px)' } : { left: 'calc(var(--stage-left) + 18px)' }),
            }}
            onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, y: e.clientY, moved: false }; }}
            onPointerMove={(e) => {
                const d = drag.current;
                if (!d) return;
                const dx = e.clientX - d.x, dy = e.clientY - d.y;
                if (!d.moved && Math.hypot(dx, dy) < 5) return;
                d.moved = true;
                e.currentTarget.style.transform = `translate(${dx}px, ${dy}px)`;
            }}
            onPointerUp={end} onPointerCancel={end}
        >
            <video ref={ref} poster={post.imageUrl} muted={isMuted} loop playsInline className="absolute inset-0 w-full h-full object-cover"
                onTimeUpdate={(e) => { const v = e.currentTarget; if (line.current && v.duration) line.current.style.width = `${(v.currentTime / v.duration) * 100}%`; }} />
            <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-transparent via-40% to-black/80 pointer-events-none" />
            <div className="absolute inset-x-2.5 top-2.5 flex justify-between">
                <button {...own} aria-label="Back to the video" title="Back to the video" onClick={onBack} className={ROUND}><Icons.Maximize size={15} strokeWidth={2.4} /></button>
                <button {...own} aria-label="Close the video" title="Close" onClick={onClose} className={ROUND}><Icons.X size={16} strokeWidth={2.4} /></button>
            </div>
            <div className="absolute inset-x-3 bottom-3.5">
                <div className="flex items-center gap-2 mb-2.5">
                    <img src={post.author.avatarUrl} alt="" className="w-[26px] h-[26px] rounded-full object-cover flex-shrink-0" />
                    <b className="flex-1 min-w-0 truncate text-[12px]">{post.author.displayName || post.author.handle}</b>
                    <button {...own} aria-label={paused ? 'Play' : 'Pause'} onClick={() => setPaused(!paused)} className={`${ROUND} flex-shrink-0`}>{paused ? <Icons.Play size={15} fill="currentColor" strokeWidth={0} className="ml-0.5" /> : <Icons.Pause size={15} fill="currentColor" strokeWidth={0} />}</button>
                    <button {...own} aria-label={isMuted ? 'Unmute' : 'Mute'} onClick={onToggleMute} className={`${ROUND} flex-shrink-0`}>{isMuted ? <Icons.VolumeX size={16} /> : <Icons.Volume2 size={16} />}</button>
                </div>
                <div className="h-[3px] rounded-full bg-white/30 overflow-hidden"><span ref={line} className="block h-full bg-white" /></div>
            </div>
        </div>
    );
};
export default MiniPlayer;
