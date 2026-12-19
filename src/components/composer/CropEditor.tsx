import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icons } from '../../constants';

/**
 * Edit a picture before posting (round 1 mockup, "Crop"): free or fixed
 * shapes, rotate 90°, flip. The result replaces the picture (a new file).
 */
type Rect = { x: number; y: number; w: number; h: number };
const SHAPES: { label: string; ratio: number | null }[] = [
    { label: 'Free', ratio: null }, { label: '1:1', ratio: 1 }, { label: '4:5', ratio: 4 / 5 },
    { label: '3:4', ratio: 3 / 4 }, { label: '16:9', ratio: 16 / 9 },
];
const MIN = 0.08;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
});
const canvasBlob = (canvas: HTMLCanvasElement, type: string) =>
    new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), type, 0.92));

const CropEditor: React.FC<{ file: File; onCancel: () => void; onDone: (file: File) => void }> = ({ file, onCancel, onDone }) => {
    const [src, setSrc] = useState('');
    const [natural, setNatural] = useState({ w: 1, h: 1 });
    const [ratio, setRatio] = useState<number | null>(null);
    const [rect, setRect] = useState<Rect>({ x: 0, y: 0, w: 1, h: 1 });
    const [box, setBox] = useState({ left: 0, top: 0, width: 0, height: 0 });
    const [busy, setBusy] = useState(false);
    const areaRef = useRef<HTMLDivElement>(null);
    const imgRef = useRef<HTMLImageElement>(null);
    const urls = useRef<string[]>([]);

    useEffect(() => {
        const u = URL.createObjectURL(file);
        urls.current.push(u);
        setSrc(u);
        return () => { urls.current.forEach((x) => URL.revokeObjectURL(x)); urls.current = []; };
    }, [file]);

    // Where the picture is drawn inside the area (it is "contained").
    const measure = () => {
        const area = areaRef.current, img = imgRef.current;
        if (!area || !img || !img.naturalWidth) return;
        const a = area.getBoundingClientRect();
        const scale = Math.min(a.width / img.naturalWidth, a.height / img.naturalHeight);
        const width = img.naturalWidth * scale, height = img.naturalHeight * scale;
        setBox({ left: (a.width - width) / 2, top: (a.height - height) / 2, width, height });
        setNatural({ w: img.naturalWidth, h: img.naturalHeight });
    };
    useLayoutEffect(() => {
        const ro = new ResizeObserver(measure);
        if (areaRef.current) ro.observe(areaRef.current);
        return () => ro.disconnect();
    }, []);

    /** The biggest centred rectangle of this shape. */
    const fitted = (r: number | null, nat = natural): Rect => {
        if (!r) return { x: 0, y: 0, w: 1, h: 1 };
        const imgRatio = nat.w / nat.h;
        let w = 1, h = imgRatio / r;
        if (h > 1) { h = 1; w = r / imgRatio; }
        return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
    };
    const chooseShape = (r: number | null) => { setRatio(r); setRect(fitted(r)); };

    // Rotate / flip: redraw the picture, then start again from the whole picture.
    const transform = async (kind: 'rotate' | 'flip') => {
        const img = await loadImage(src);
        const c = document.createElement('canvas');
        const rotate = kind === 'rotate';
        c.width = rotate ? img.naturalHeight : img.naturalWidth;
        c.height = rotate ? img.naturalWidth : img.naturalHeight;
        const ctx = c.getContext('2d')!;
        if (rotate) { ctx.translate(c.width, 0); ctx.rotate(Math.PI / 2); }
        else { ctx.translate(c.width, 0); ctx.scale(-1, 1); }
        ctx.drawImage(img, 0, 0);
        const blob = await canvasBlob(c, 'image/png');
        const u = URL.createObjectURL(blob);
        urls.current.push(u);
        setSrc(u);
        const nat = { w: c.width, h: c.height };
        setNatural(nat);
        setRect(fitted(ratio, nat));
    };

    // Dragging: inside = move, a corner = resize (keeping the shape when one is chosen).
    const drag = useRef<{ mode: string; x: number; y: number; start: Rect } | null>(null);
    const onDown = (mode: string) => (e: React.PointerEvent) => {
        e.stopPropagation();
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        drag.current = { mode, x: e.clientX, y: e.clientY, start: rect };
    };
    const onMove = (e: React.PointerEvent) => {
        const d = drag.current;
        if (!d || !box.width) return;
        const dx = (e.clientX - d.x) / box.width, dy = (e.clientY - d.y) / box.height;
        const s = d.start;
        if (d.mode === 'move') {
            setRect({ ...s, x: clamp(s.x + dx, 0, 1 - s.w), y: clamp(s.y + dy, 0, 1 - s.h) });
            return;
        }
        const left = d.mode.includes('l'), top = d.mode.includes('t');
        // The opposite corner stays put.
        const ax = left ? s.x + s.w : s.x, ay = top ? s.y + s.h : s.y;
        let w = clamp(left ? s.w - dx : s.w + dx, MIN, left ? ax : 1 - ax);
        let h = clamp(top ? s.h - dy : s.h + dy, MIN, top ? ay : 1 - ay);
        if (ratio) {
            const k = natural.w / natural.h / ratio; // h = w * k (in fractions)
            h = w * k;
            const maxH = top ? ay : 1 - ay;
            if (h > maxH) { h = maxH; w = h / k; }
        }
        setRect({ x: left ? ax - w : ax, y: top ? ay - h : ay, w, h });
    };
    const onUp = () => { drag.current = null; };

    const done = async () => {
        setBusy(true);
        try {
            const img = await loadImage(src);
            const c = document.createElement('canvas');
            const sx = Math.round(rect.x * img.naturalWidth), sy = Math.round(rect.y * img.naturalHeight);
            c.width = Math.max(1, Math.round(rect.w * img.naturalWidth));
            c.height = Math.max(1, Math.round(rect.h * img.naturalHeight));
            c.getContext('2d')!.drawImage(img, sx, sy, c.width, c.height, 0, 0, c.width, c.height);
            const type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
            const blob = await canvasBlob(c, type);
            const name = file.name.replace(/\.[^.]+$/, '') + (type === 'image/png' ? '.png' : '.jpg');
            onDone(new File([blob], name, { type }));
        } catch (e) {
            console.error('Editing the picture failed', e);
            setBusy(false);
        }
    };

    const px = { left: box.left + rect.x * box.width, top: box.top + rect.y * box.height, width: rect.w * box.width, height: rect.h * box.height };
    const corner = (pos: string, cls: string, border: string) => (
        <span onPointerDown={onDown(pos)} className={`absolute w-8 h-8 touch-none ${cls}`} data-crop-handle={pos}>
            <span className={`absolute w-4 h-4 border-white ${border}`} />
        </span>
    );

    return (
        <div className="absolute inset-0 z-[180] bg-black flex flex-col animate-fade-in" data-crop-editor onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
            <div className="flex items-center justify-between px-4 h-[56px] flex-shrink-0">
                <button onClick={onCancel} className="text-[15px] text-white/70">Cancel</button>
                <span className="text-[15px] font-black text-white">Edit image</span>
                <button onClick={done} disabled={busy} className="h-8 px-4 rounded-full bg-white text-black text-[14px] font-bold disabled:opacity-50">Done</button>
            </div>
            <div ref={areaRef} className="flex-1 relative mx-4 my-2 select-none touch-none overflow-hidden">
                {src && <img ref={imgRef} src={src} onLoad={measure} alt="" draggable={false} className="absolute inset-0 w-full h-full object-contain pointer-events-none" />}
                {box.width > 0 && (
                    <>
                        {/* Darken outside the crop */}
                        <div className="absolute pointer-events-none" style={{ ...px, boxShadow: '0 0 0 9999px rgba(0,0,0,0.6)' }} />
                        <div className="absolute border-2 border-white touch-none cursor-move" style={px} onPointerDown={onDown('move')} data-crop-rect>
                            <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                                {Array.from({ length: 9 }, (_, i) => <span key={i} className="border border-white/25" />)}
                            </div>
                            {corner('tl', '-top-2 -left-2', 'top-1.5 left-1.5 border-t-4 border-l-4')}
                            {corner('tr', '-top-2 -right-2', 'top-1.5 right-1.5 border-t-4 border-r-4')}
                            {corner('bl', '-bottom-2 -left-2', 'bottom-1.5 left-1.5 border-b-4 border-l-4')}
                            {corner('br', '-bottom-2 -right-2', 'bottom-1.5 right-1.5 border-b-4 border-r-4')}
                        </div>
                    </>
                )}
            </div>
            <div className="flex justify-center gap-1.5 py-3 flex-shrink-0" role="radiogroup" aria-label="Shape">
                {SHAPES.map((s) => (
                    <button key={s.label} role="radio" aria-checked={ratio === s.ratio} onClick={() => chooseShape(s.ratio)}
                        className={`h-8 px-3 rounded-full text-[12px] font-bold ${ratio === s.ratio ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'}`}>{s.label}</button>
                ))}
            </div>
            <div className="flex justify-center gap-8 pb-6 pt-1 text-zinc-300 flex-shrink-0" style={{ paddingBottom: 'calc(24px + env(safe-area-inset-bottom))' }}>
                <button onClick={() => transform('rotate')} aria-label="Rotate" className="w-10 h-10 flex items-center justify-center"><Icons.RotateCw size={22} /></button>
                <button onClick={() => transform('flip')} aria-label="Flip" className="w-10 h-10 flex items-center justify-center"><Icons.FlipHorizontal2 size={22} /></button>
            </div>
        </div>
    );
};

export default CropEditor;
