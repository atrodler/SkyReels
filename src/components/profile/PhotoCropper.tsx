import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icons } from '../../constants';
import { fitImage } from '../../utils/fitImage';

/** Bluesky's limit for a profile photo and a cover (the lexicon's `maxSize` of `avatar` and `banner`). */
const MAX_BYTES = 1_000_000;
/** The saved picture's largest width, as Bluesky's app: a square photo, a cover three times as wide as it is tall. */
const SHAPES = { photo: { ratio: 1, out: 1000 }, cover: { ratio: 3, out: 3000 } } as const;
const MAX_ZOOM = 4;

interface PhotoCropperProps {
    file: Blob;
    /** What it is for: its shape. */
    shape?: keyof typeof SHAPES;
    onCancel: () => void;
    /** The cut picture, ready to upload, and an address to show it until it is saved. */
    onUse: (photo: Blob, preview: string) => void;
}

/**
 * Move and scale (owner 2026-12-20, design A, `docs/history/design/edit-profile/photo-1.png`): the chosen photo
 * behind a circle (a cover, 2026-12-28: behind a wide frame); drag it, pinch it or use the slider. "Use" cuts that part.
 */
const PhotoCropper: React.FC<PhotoCropperProps> = ({ file, shape = 'photo', onCancel, onUse }) => {
    const { ratio, out: OUT_MAX } = SHAPES[shape];
    const [src, setSrc] = useState('');
    const [natural, setNatural] = useState<{ w: number; h: number } | null>(null);
    const [zoom, setZoom] = useState(1);
    const [offset, setOffset] = useState({ x: 0, y: 0 });
    const [size, setSize] = useState(280);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const areaRef = useRef<HTMLDivElement>(null);
    const imgRef = useRef<HTMLImageElement>(null);
    const pointers = useRef(new Map<number, { x: number; y: number }>());
    const pinch = useRef<{ dist: number; zoom: number } | null>(null);

    useEffect(() => {
        const url = URL.createObjectURL(file);
        setSrc(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);
    // The circle: as wide as the screen allows, up to 320 px (a cover, up to 640). `size` is its height.
    useLayoutEffect(() => {
        const el = areaRef.current;
        if (el) setSize(shape === 'cover' ? Math.min(640, el.clientWidth - 24) / ratio : Math.max(160, Math.min(320, el.clientWidth - 48, el.clientHeight - 200)));
    }, [shape, ratio]);
    const width = size * ratio;

    const base = natural ? Math.max(width / natural.w, size / natural.h) : 1;
    const scale = base * zoom;
    const clamp = (o: { x: number; y: number }, z = zoom) => {
        if (!natural) return o;
        const s = base * z;
        const mx = Math.max(0, (natural.w * s - width) / 2);
        const my = Math.max(0, (natural.h * s - size) / 2);
        return { x: Math.max(-mx, Math.min(mx, o.x)), y: Math.max(-my, Math.min(my, o.y)) };
    };
    const zoomTo = (z: number) => { const next = Math.max(1, Math.min(MAX_ZOOM, z)); setZoom(next); setOffset((o) => clamp(o, next)); };

    const onPointerDown = (e: React.PointerEvent) => {
        e.currentTarget.setPointerCapture?.(e.pointerId);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.current.size === 2) {
            const [a, b] = [...pointers.current.values()];
            pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
        }
    };
    const onPointerMove = (e: React.PointerEvent) => {
        const prev = pointers.current.get(e.pointerId);
        if (!prev) return;
        const now = { x: e.clientX, y: e.clientY };
        pointers.current.set(e.pointerId, now);
        if (pointers.current.size === 2 && pinch.current) {
            const [a, b] = [...pointers.current.values()];
            zoomTo(pinch.current.zoom * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, pinch.current.dist));
        } else if (pointers.current.size === 1) {
            setOffset((o) => clamp({ x: o.x + now.x - prev.x, y: o.y + now.y - prev.y }));
        }
    };
    const onPointerUp = (e: React.PointerEvent) => {
        pointers.current.delete(e.pointerId);
        if (pointers.current.size < 2) pinch.current = null;
    };

    const use = async () => {
        const img = imgRef.current;
        if (!img || !natural || busy) return;
        setBusy(true);
        setError('');
        try {
            // The part inside the frame, in the photo's own pixels.
            const w = width / scale, h = size / scale;
            const sx = natural.w / 2 - offset.x / scale - w / 2;
            const sy = natural.h / 2 - offset.y / scale - h / 2;
            const outW = Math.max(ratio, Math.min(OUT_MAX, Math.round(w))), outH = Math.round(outW / ratio);
            const canvas = document.createElement('canvas');
            canvas.width = outW;
            canvas.height = outH;
            const ctx = canvas.getContext('2d');
            if (!ctx) throw new Error('No canvas');
            ctx.fillStyle = '#fff';
            ctx.fillRect(0, 0, outW, outH);
            ctx.drawImage(img, sx, sy, w, h, 0, 0, outW, outH);
            const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
            if (!blob) throw new Error('No picture');
            const fitted = await fitImage(blob, MAX_BYTES);
            onUse(fitted, URL.createObjectURL(fitted));
        } catch {
            setError("Couldn't use this photo. Try another one.");
            setBusy(false);
        }
    };

    // Solid (`bg-[#000]`): `bg-black` here would be taken for a drawer's see-through veil (src/index.css).
    return (
        <div data-photo-cropper className="absolute inset-0 z-30 bg-[#000] flex flex-col pointer-events-auto select-none">
            <div className="h-[60px] flex items-center justify-between px-4 shrink-0 relative z-10">
                <button type="button" onClick={onCancel} className="text-[15px] font-medium text-white/80">Cancel</button>
                <span className="absolute left-1/2 -translate-x-1/2 text-[13px] font-bold uppercase tracking-wider text-white">Move and scale</span>
                <button type="button" onClick={use} disabled={!natural || busy} className="bg-white text-black text-[14px] font-bold px-5 py-1.5 rounded-full disabled:opacity-50 min-w-[64px] flex justify-center">
                    {busy ? <Icons.Loader2 size={16} className="animate-spin" /> : 'Use'}
                </button>
            </div>
            <div
                ref={areaRef}
                data-crop-area
                className="relative flex-1 min-h-0 overflow-hidden touch-none cursor-grab"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
            >
                {src && (
                    <img
                        ref={imgRef}
                        src={src}
                        alt=""
                        draggable={false}
                        onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                        className="absolute left-1/2 top-1/2 max-w-none pointer-events-none"
                        style={natural ? { width: natural.w * scale, height: natural.h * scale, transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))` } : { opacity: 0 }}
                    />
                )}
                {/* The circle or frame: what is outside it is dimmed. */}
                <div
                    data-crop-circle
                    className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 ${shape === 'cover' ? 'rounded-xl' : 'rounded-full'} border-2 border-white/80 pointer-events-none`}
                    style={{ width, height: size, boxShadow: '0 0 0 9999px rgba(0,0,0,0.72)' }}
                />
            </div>
            <div className="shrink-0 pb-[calc(24px+env(safe-area-inset-bottom))] pt-3 px-10 space-y-4">
                <div className="text-center text-[12.5px] text-zinc-300">{error || 'Drag to move · pinch to zoom'}</div>
                <div className="flex items-center gap-3 text-zinc-400">
                    <Icons.ZoomOut size={16} />
                    <input type="range" aria-label="Zoom" min={1} max={MAX_ZOOM} step={0.01} value={zoom} onChange={(e) => zoomTo(Number(e.target.value))} className="flex-1 accent-white" />
                    <Icons.ZoomIn size={16} />
                </div>
            </div>
        </div>
    );
};

export default PhotoCropper;
