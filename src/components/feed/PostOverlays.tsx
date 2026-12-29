import React, { useRef } from 'react';
import { Icons } from '../../constants';
import { useDesktop } from '../../utils/desktop';
import { VolumeButton } from '../desktop/VolumeButton';
import { ThreadDots, PhotoDots } from './ImageGallery';

/** The first-visit hint: "Swipe Up" with two chevrons. */
export const SwipeHint: React.FC = () => (
    <div className="absolute inset-0 z-40 pointer-events-none flex flex-col justify-center items-center">
        <div className="absolute top-[65%] flex flex-col items-center gap-3 animate-fade-in transition-opacity duration-500">
            <div className="w-12 h-12 rounded-full bg-black/60 backdrop-blur-md border border-white/20 flex flex-col items-center justify-center animate-bounce-slow text-white shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
                <Icons.ChevronUp size={24} className="opacity-90 -mb-1" />
                <Icons.ChevronUp size={24} className="opacity-50 -mt-3" />
            </div>
            <span className="text-white font-bold text-sm tracking-widest uppercase drop-shadow-[0_2px_4px_rgba(0,0,0,0.8)]">Swipe Up</span>
        </div>
    </div>
);

/** The light's colours in a tiny picture, stretched: turned and scaled by the graphics chip, never drawn again. */
const drawColours = (canvas: HTMLCanvasElement | null) => {
    const pen = canvas?.getContext('2d');
    if (!canvas || !pen) return;
    const half = canvas.width / 2;
    const wheel = pen.createConicGradient(-Math.PI / 2, half, half);
    ['#3b82f6', '#8b5cf6', '#3730a3', '#0ea5e9', '#3b82f6'].forEach((colour, i) => wheel.addColorStop(i / 4, colour));
    pen.fillStyle = wheel;
    pen.fillRect(0, 0, canvas.width, canvas.height);
};
/** One turn of the colours (`--animate-plasma-swirl`, src/index.css). */
const SWIRL_MS = 5000;
const fade = (side: string) => `linear-gradient(to ${side}, transparent, #000 56px, #000 calc(100% - 56px), transparent)`;
const SOFT_EDGES = { maskImage: `${fade('right')}, ${fade('bottom')}`, maskComposite: 'intersect' } as React.CSSProperties;

/** Full screen's coloured light: the soft glow behind the post (`behind`) or the thin border over it. They keep
 *  the full-screen box's size and only fade (owner 2026-12-13: layers resized every frame flickered). The turning colours
 *  are as wide as the box's diagonal; until 2026-12-29 they were four times the box each, one blurred on every frame:
 *  too much for a phone's graphics memory, so the photo itself flickered (owner, Android app). */
export const FocusAura: React.FC<{ kind: 'behind' | 'border'; style: React.CSSProperties; transition: string; isFocused: boolean }> = ({ kind, style, transition, isFocused }) => {
    const across = Math.ceil(Math.hypot(parseFloat(String(style.width)) || 0, parseFloat(String(style.height)) || 0));
    // Every light turns in step with the others (`animation-delay` from one clock), started again each time full screen
    // opens: moving through a carousel or a thread, the next one's colours go on where this one's were.
    const start = useRef({ on: false, turn: 0, delay: 0 });
    if (start.current.on !== isFocused) start.current = isFocused ? { on: true, turn: start.current.turn + 1, delay: performance.now() % SWIRL_MS } : { ...start.current, on: false };
    const { turn, delay } = start.current;
    const colours = (
        <div className="absolute left-1/2 top-1/2" style={{ width: across, height: across, margin: `${-across / 2}px 0 0 ${-across / 2}px` }}>
            {turn > 0 && <canvas key={turn} ref={drawColours} width={128} height={128} className="block w-full h-full animate-plasma-swirl" style={{ animationPlayState: isFocused ? 'running' : 'paused', animationDelay: `${-delay}ms` }} />}
        </div>
    );
    return (
        <div
            data-aura={kind}
            className={`absolute ${kind === 'behind' ? 'z-0' : 'z-20'} transition-opacity pointer-events-none`}
            style={{ ...style, transition, opacity: isFocused ? 1 : 0, visibility: isFocused ? 'visible' : 'hidden' }}
        >
            {kind === 'behind' ? (
                <div className="absolute inset-[-34px] overflow-hidden opacity-40" style={SOFT_EDGES}>{colours}</div>
            ) : (
                <div
                    className="absolute inset-[-3px] rounded-[31px]"
                    style={{ padding: '3px', overflow: 'hidden', WebkitMask: 'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)', WebkitMaskComposite: 'xor', maskComposite: 'exclude' } as React.CSSProperties}
                >
                    {colours}
                </div>
            )}
        </div>
    );
};

/** A thread's pill: always the same element (only its dots change), so it never redraws when the post changes;
 *  with several photos, the thread's dots, a thin line, then the photos' (design "D1"). */
export const ThreadPill: React.FC<{ count: number; index: number; photos: number; photoIndex: number; inHeader: boolean; isFocused: boolean }> = ({ count, index, photos, photoIndex, inHeader, isFocused }) => {
    const where = inHeader ? 'header' : 'under-header';
    return (
        <div
            data-thread-dots={photos ? undefined : where}
            data-gallery-counter={photos ? where : undefined}
            aria-label={photos ? `Photo ${Math.min(photoIndex, photos - 1) + 1} of ${photos}` : `Post ${index + 1} of ${count} in this thread`}
            className={`absolute left-1/2 -translate-x-1/2 z-[55] flex items-center ${photos ? 'gap-1.5' : 'gap-1'} rounded-full bg-black/45 backdrop-blur-xl border border-white/15 text-white pointer-events-none transition-opacity duration-300 ${inHeader ? 'h-7 px-2.5' : 'h-6 px-2.5'} ${isFocused ? 'opacity-0' : 'opacity-100'}`}
            style={{ top: `calc(${inHeader ? 13 : 51}px + var(--sat))` }}
        >
            <span data-thread-dots-in-gallery={photos ? true : undefined} className="flex"><ThreadDots count={count} index={index} /></span>
            {photos > 0 && <><span className="w-px h-3 bg-white/25 mx-0.5" /><PhotoDots count={photos} index={Math.min(photoIndex, photos - 1)} /></>}
        </div>
    );
};

/** Covered by the account's moderation settings: the reason and "Show". */
export const ContentWarningCover: React.FC<{ warning: string; onShow: () => void }> = ({ warning, onShow }) => (
    <div data-testid="content-warning" className="absolute inset-0 z-[45] flex flex-col items-center justify-center gap-3 px-10 text-center bg-black/60 backdrop-blur-3xl" onClick={(e) => e.stopPropagation()}>
        <Icons.EyeOff size={34} className="text-white/80" />
        <div className="text-white font-bold text-[17px]">{warning}</div>
        <div className="text-white/60 text-[13px] leading-snug">Your moderation settings cover this post.</div>
        <button onClick={(e) => { e.stopPropagation(); onShow(); }} className="mt-1 px-5 h-10 rounded-full bg-white/15 border border-white/20 text-white text-[14px] font-bold active:scale-95 transition-transform">Show</button>
    </div>
);

/** The big red heart of a double tap. */
export const HeartBurst: React.FC = () => (
    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
        <div className="animate-heart-beat">
            <svg width="130" height="130" viewBox="0 0 24 24" fill="#ef4444" stroke="none" style={{ filter: 'drop-shadow(0 0 15px rgba(239, 68, 68, 0.8)) drop-shadow(0 0 35px rgba(239, 68, 68, 0.4))' }}>
                <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
            </svg>
        </div>
    </div>
);

const PAUSED_BUTTON = 'w-10 h-10 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center text-white/80 hover:bg-black/60 transition-colors border border-white/10';

/** A paused video's Play and Mute, under the menu button; on a big screen Mute has the volume too. */
export const PausedControls: React.FC<{ hidden: boolean; isMuted: boolean; onPlay: () => void; onToggleMute: () => void }> = ({ hidden, isMuted, onPlay, onToggleMute }) => {
    const desktop = useDesktop();
    return (
        <div className={`absolute top-[calc(55px+var(--sat))] desk:top-3 left-[12px] flex flex-col gap-2 z-[60] ${hidden ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'} animate-slide-down origin-top`}>
            <button aria-label="Play" onClick={(e) => { e.stopPropagation(); onPlay(); }} className={PAUSED_BUTTON}><Icons.Play size={18} className="ml-0.5" filled /></button>
            {desktop
                ? <VolumeButton isMuted={isMuted} onToggleMute={onToggleMute} />
                : <button aria-label={isMuted ? 'Unmute' : 'Mute'} onClick={(e) => { e.stopPropagation(); onToggleMute(); }} className={PAUSED_BUTTON}>{isMuted ? <Icons.VolumeX size={18} /> : <Icons.Volume2 size={18} />}</button>}
        </div>
    );
};
