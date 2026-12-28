import React, { useRef, useState } from 'react';
import { Icons } from '../../constants';
import { EDGE, readWidth, saveWidth } from './layout';

/**
 * The gap between two columns, to drag (docs/specs/desktop.md): the sizes are written straight to the columns while
 * the pointer moves (no React draw per frame) and kept once it is released. A double click = the size it came with;
 * with the keyboard, ← →. A column's pin is the grip itself (owner 2026-12-28): a click on it pins, a drag from it resizes.
 */
export const ColumnHandle: React.FC<{
    label: string;
    /** Its column's width now, and the widest it can be. */
    width: () => number;
    min: number;
    max: () => number;
    initial: number;
    /** 1: its column is on the left (it grows to the right); -1: on the right. */
    side: 1 | -1;
    onDrag: (px: number) => void;
    onDone: (px: number) => void;
    /** Which of the columns at the right it is (useDesktopFrame). */
    slot?: 0 | 1;
    /** Its column's pin (option B, owner 2026-12-27): a pinned one never gives its place to another. */
    pin?: { on: boolean; toggle: () => void };
    className?: string;
    style?: React.CSSProperties;
}> = ({ slot, pin, label, width, min, max, initial, side, onDrag, onDone, className = '', style }) => {
    const drag = useRef<{ x: number; from: number; now: number; frame: number; /** Pressed on the pin and not moved yet: still a click. */ isClick: boolean } | null>(null);
    const clamp = (px: number) => Math.round(Math.max(min, Math.min(max(), px)));
    const end = () => {
        const d = drag.current;
        if (!d) return;
        drag.current = null;
        cancelAnimationFrame(d.frame);
        document.documentElement.removeAttribute('data-resizing');
        if (d.now !== d.from) onDone(d.now);
    };
    const release = () => { const isClick = drag.current?.isClick; end(); if (isClick) pin?.toggle(); };
    return (
        <div
            role="separator"
            aria-orientation="vertical"
            aria-label={label}
            tabIndex={0}
            data-column-handle
            data-slot={slot}
            className={`group flex justify-center flex-shrink-0 w-3 cursor-col-resize touch-none outline-offset-0 items-center ${className}`}
            style={style}
            onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.currentTarget.setPointerCapture(e.pointerId);
                const from = width();
                drag.current = { x: e.clientX, from, now: from, frame: 0, isClick: !!(e.target as Element).closest('[data-column-pin]') };
                document.documentElement.setAttribute('data-resizing', '');
            }}
            onPointerMove={(e) => {
                const d = drag.current;
                if (!d || (d.isClick && Math.abs(e.clientX - d.x) < 4)) return;
                d.isClick = false;
                d.now = clamp(d.from + (e.clientX - d.x) * side);
                cancelAnimationFrame(d.frame);
                d.frame = requestAnimationFrame(() => onDrag(d.now));
            }}
            onPointerUp={release}
            onPointerCancel={end}
            onDoubleClick={() => onDone(clamp(initial))}
            onKeyDown={(e) => {
                const step = e.key === 'ArrowRight' ? 16 : e.key === 'ArrowLeft' ? -16 : 0;
                if (!step) return;
                e.preventDefault();
                onDone(clamp(width() + step * side));
            }}
        >
            {!pin?.on && <span aria-hidden="true" className={`w-1 h-10 rounded-full bg-white/15 group-hover:bg-white/60 group-active:bg-white transition-colors duration-150 ${pin ? 'group-hover:opacity-0' : ''}`} />}
            {pin && (
                <button
                    data-column-pin={pin.on ? 'on' : 'off'} aria-pressed={pin.on} aria-label={pin.on ? 'Unpin this column' : 'Pin this column'}
                    title={pin.on ? 'Unpin · drag to resize' : 'Pin: another column never takes its place · drag to resize'}
                    // The pointer's clicks are the handle's (it follows the pointer, to resize): this is the keyboard's.
                    onClick={(e) => { if (e.detail === 0) pin.toggle(); }}
                    className={`absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[14px] h-11 p-0 flex items-center justify-center rounded-full cursor-pointer transition-[opacity,background-color,color] duration-150 ${pin.on ? 'bg-white text-black' : 'bg-zinc-700 text-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 hover:bg-zinc-600'}`}
                >
                    <Icons.Pin size={10} strokeWidth={2.6} className="flex-shrink-0" />
                </button>
            )}
        </div>
    );
};

/** Two columns side by side; `sized` has its own width, the other takes the rest. With a `label` they are two sections
 *  of the app (the conversations and a chat) and the edge between them can be dragged; without one, two parts of the same
 *  page, always as they come (owner 2026-12-25). With `stack` they go one above the other where there is no room for both. */
export const SplitColumns: React.FC<{
    id: string;
    /** The edge to drag. */
    label?: string;
    first: React.ReactNode;
    second: React.ReactNode;
    sized: 'first' | 'second';
    initial: number;
    min: number;
    /** What the other column always keeps. */
    rest: number;
    stack?: boolean;
    /** For both columns. */
    columnClass?: string;
    className?: string;
}> = ({ id, label, first, second, sized, initial, min, rest, stack, columnClass = '', className = '' }) => {
    const ref = useRef<HTMLDivElement>(null);
    const column = useRef<HTMLDivElement>(null);
    const [px, setPx] = useState(() => (label ? readWidth(id, initial) : initial));
    const css = (w: number) => `clamp(${min}px, ${w}px, calc(100% - ${rest + EDGE}px))`;
    const cell = (which: 'first' | 'second', content: React.ReactNode) => (
        <div
            ref={which === sized ? column : undefined}
            data-split-column={which}
            className={`${columnClass} ${which === sized ? 'split-sized flex-shrink-0' : 'flex-1'} min-w-0`}
            style={which === sized ? { width: css(px) } : undefined}
        >
            {content}
        </div>
    );
    return (
        <div ref={ref} data-split={id} className={`split ${stack ? 'split-stack' : ''} ${className}`}>
            <div className="split-row flex min-h-full h-full">
                {cell('first', first)}
                {!label ? <div className="split-gap flex-shrink-0 w-3" /> : <ColumnHandle
                    label={label}
                    width={() => column.current?.offsetWidth ?? px}
                    min={min}
                    max={() => (ref.current?.clientWidth ?? 0) - rest - EDGE}
                    initial={initial}
                    side={sized === 'first' ? 1 : -1}
                    onDrag={(w) => { if (column.current) column.current.style.width = `${w}px`; }}
                    onDone={(w) => { if (column.current) column.current.style.width = css(w); setPx(w); saveWidth(id, w); }}
                />}
                {cell('second', second)}
            </div>
        </div>
    );
};
