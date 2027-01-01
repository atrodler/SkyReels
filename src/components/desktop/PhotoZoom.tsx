import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icons } from '../../constants';
import { setPhotoZoom, type ZoomedPhoto } from '../../utils/photoZoom';

/** How close: 1 is the whole photo in the window. What a click goes to, one step of the buttons, and the wheel's pace. */
const CLICK = 2.5, STEP = 1.5, WHEEL = 0.0022;
const ROUND = 'w-9 h-9 flex items-center justify-center rounded-full hover:bg-white/15 active:scale-90 transition disabled:opacity-30 disabled:pointer-events-none';

/**
 * A photo looked at closely (big screens, owner 2026-12-27): the whole window for it, in its biggest size. The wheel (or two
 * fingers) goes closer to where the pointer is, dragging moves it, a click goes in and out; the small copy says which part
 * is on screen.
 */
const PhotoZoom: React.FC<{ photo: ZoomedPhoto }> = ({ photo }) => {
    const [win, setWin] = useState({ w: window.innerWidth, h: window.innerHeight });
    const [size, setSize] = useState<{ w: number; h: number } | null>(null);
    const [view, setView] = useState({ z: 1, x: 0, y: 0, glide: false });
    const [failed, setFailed] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const fit = size ? Math.min(win.w / size.w, win.h / size.h) : 1;
    const whole = size ? { w: size.w * fit, h: size.h * fit } : { w: 0, h: 0 };
    // Twice its own pixels at most, and always room to look closer.
    const max = Math.max(4, 2 / fit);
    const close = () => setPhotoZoom(null);

    const keep = (z: number, x: number, y: number) => {
        const mx = Math.max(0, (whole.w * z - win.w) / 2), my = Math.max(0, (whole.h * z - win.h) / 2);
        return { z, x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)) };
    };
    /** Closer or farther, with the point under the pointer staying where it is. */
    const zoom = (to: (z: number) => number, at?: { x: number; y: number }, glide = true) => setView((v) => {
        const z = Math.min(max, Math.max(1, to(v.z)));
        const px = at ? at.x - win.w / 2 : 0, py = at ? at.y - win.h / 2 : 0;
        return { ...keep(z, px - (px - v.x) * (z / v.z), py - (py - v.y) * (z / v.z)), glide };
    });
    const now = useRef({ zoom, keep, z: view.z });
    now.current = { zoom, keep, z: view.z };

    // Opens already closer, at the point asked for.
    const started = useRef(false);
    useLayoutEffect(() => {
        if (!size || started.current) return;
        started.current = true;
        zoom(() => (photo.at ? 1.4 : 2), photo.at, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [size]);
    useEffect(() => {
        const onSize = () => { setWin({ w: window.innerWidth, h: window.innerHeight }); setView({ z: 1, x: 0, y: 0, glide: false }); };
        window.addEventListener('resize', onSize);
        return () => window.removeEventListener('resize', onSize);
    }, []);
    useEffect(() => {
        const el = root.current;
        // Not React's: that one can't stop the browser's own zoom.
        const onWheel = (e: WheelEvent) => { e.preventDefault(); now.current.zoom((z) => z * Math.exp(-e.deltaY * (e.ctrlKey ? 4 : 1) * WHEEL), { x: e.clientX, y: e.clientY }, false); };
        const onKey = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const by = { ArrowLeft: [120, 0], ArrowRight: [-120, 0], ArrowUp: [0, 120], ArrowDown: [0, -120] }[e.key];
            if (by) setView((v) => ({ ...now.current.keep(v.z, v.x + by[0], v.y + by[1]), glide: true }));
            else if (e.key === '+' || e.key === '=') now.current.zoom((z) => z * STEP);
            else if (e.key === '-') now.current.zoom((z) => z / STEP);
            else if (e.key === '0') now.current.zoom(() => 1);
            else if (e.key === 'Escape' || e.key.toLowerCase() === 'z') close();
            else return;
            e.preventDefault(); e.stopImmediatePropagation();
        };
        el?.addEventListener('wheel', onWheel, { passive: false });
        window.addEventListener('keydown', onKey, true);
        root.current?.focus();
        return () => { el?.removeEventListener('wheel', onWheel); window.removeEventListener('keydown', onKey, true); };
    }, []);

    // One finger or the mouse moves it; two fingers go closer.
    const fingers = useRef(new Map<number, { x: number; y: number }>());
    const moved = useRef(false);
    const onMove = (e: React.PointerEvent) => {
        const last = fingers.current.get(e.pointerId);
        if (!last) return;
        const next = { x: e.clientX, y: e.clientY };
        if (Math.hypot(next.x - last.x, next.y - last.y) < 3 && !moved.current) return;
        moved.current = true;
        const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
        fingers.current.set(e.pointerId, next);
        if (other) {
            const gap = (p: { x: number; y: number }) => Math.hypot(p.x - other.x, p.y - other.y) || 1;
            zoom((z) => z * (gap(next) / gap(last)), { x: (next.x + other.x) / 2, y: (next.y + other.y) / 2 }, false);
        } else setView((v) => ({ ...keep(v.z, v.x + next.x - last.x, v.y + next.y - last.y), glide: false }));
    };
    const onUp = (e: React.PointerEvent) => {
        const mine = fingers.current.delete(e.pointerId);
        if (!mine || moved.current || e.type === 'pointercancel') return;
        // A click: on the photo, closer or back to whole; beside it, out.
        const inside = Math.abs(e.clientX - win.w / 2 - view.x) <= (whole.w * view.z) / 2 && Math.abs(e.clientY - win.h / 2 - view.y) <= (whole.h * view.z) / 2;
        if (!inside) close();
        else zoom((z) => (z > 1.05 ? 1 : CLICK), { x: e.clientX, y: e.clientY });
    };

    /** The part on screen, in the small copy. */
    const part = (() => {
        const w = Math.min(1, win.w / (whole.w * view.z || 1)), h = Math.min(1, win.h / (whole.h * view.z || 1));
        return { w, h, x: 0.5 - w / 2 - view.x / (whole.w * view.z || 1), y: 0.5 - h / 2 - view.y / (whole.h * view.z || 1) };
    })();
    const shape = size ? size.w / size.h : 1;
    const stop = { onPointerDown: (e: React.PointerEvent) => e.stopPropagation() };
    return (
        <div
            ref={root} data-photo-zoom data-media-viewer role="dialog" aria-modal="true" aria-label="Photo, closer" tabIndex={-1}
            className={`fixed inset-0 z-[1000] bg-black/95 overflow-hidden outline-none touch-none select-none animate-fade-in ${view.z > 1.01 ? 'cursor-grab active:cursor-grabbing' : 'cursor-zoom-in'}`}
            onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); if (!fingers.current.size) moved.current = false; fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); }}
            onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
        >
            <img
                src={photo.src} alt={photo.alt || ''} draggable={false}
                onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth || 1, h: e.currentTarget.naturalHeight || 1 })}
                onError={() => setFailed(true)}
                className="absolute left-1/2 top-1/2 max-w-none pointer-events-none"
                style={{ width: whole.w, height: whole.h, opacity: size ? 1 : 0, transform: `translate(-50%, -50%) translate(${view.x}px, ${view.y}px) scale(${view.z})`, transition: view.glide ? 'transform 200ms cubic-bezier(0.32, 0.72, 0, 1)' : 'none' }}
            />
            {failed && <p className="absolute inset-x-0 top-1/2 -mt-3 text-center text-sm text-white/60">This photo couldn't be loaded</p>}
            {!size && !failed && <div className="absolute left-1/2 top-1/2 w-8 h-8 -ml-4 -mt-4 rounded-full border-2 border-white/20 border-t-white animate-spin" />}
            <button {...stop} aria-label="Close" onClick={close} className="absolute right-5 top-5 w-11 h-11 flex items-center justify-center rounded-full bg-black/70 border border-white/15 text-white hover:bg-zinc-800"><Icons.X size={20} /></button>
            <div {...stop} className="absolute left-1/2 bottom-6 -translate-x-1/2 h-11 px-1 flex items-center gap-1 rounded-full bg-black/75 border border-white/15 text-white text-[13px] font-bold cursor-default">
                <button aria-label="Farther" disabled={view.z <= 1} onClick={() => zoom((z) => z / STEP)} className={ROUND}><Icons.Minus size={18} /></button>
                <span data-zoom-level className="w-[52px] text-center tabular-nums">{Math.round(view.z * 100)}%</span>
                <button aria-label="Closer" disabled={view.z >= max} onClick={() => zoom((z) => z * STEP)} className={ROUND}><Icons.Plus size={18} /></button>
                <span className="w-px h-5 bg-white/20 mx-1" />
                <button onClick={() => zoom(() => 1)} disabled={view.z <= 1} className="h-9 px-3.5 rounded-full hover:bg-white/15 disabled:opacity-30">Fit</button>
            </div>
            {size && view.z > 1.01 && (
                <div aria-hidden="true" data-zoom-map className="absolute right-6 bottom-6 rounded-[12px] overflow-hidden border border-white/40 pointer-events-none shadow-xl" style={shape >= 1 ? { width: 168, height: 168 / shape } : { height: 168, width: 168 * shape }}>
                    <img src={photo.src} alt="" className="w-full h-full object-cover" />
                    <div className="absolute border-2 border-white rounded-[4px] shadow-[0_0_0_400px_rgba(0,0,0,0.5)]" style={{ left: `${part.x * 100}%`, top: `${part.y * 100}%`, width: `${part.w * 100}%`, height: `${part.h * 100}%` }} />
                </div>
            )}
        </div>
    );
};
export default PhotoZoom;
