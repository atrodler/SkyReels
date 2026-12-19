import React, { useEffect, useRef, useState } from 'react';
import { Icons } from '../../constants';
import { onNotice, type Notice } from '../../services/notices';

/**
 * Text notices at the top right, under the top buttons (owner 2026-12-13, design "N2", smaller; up to 5 at once):
 * small glass white pills with an icon. They pop in quickly from the right (fade + slide + grow, owner 2026-12-14);
 * after a while they leave the same way back, a little slower, while rising a little, gone before they reach the top buttons. The newest is on top; the others slide down to make room.
 */
const MAX = 5;
const SHOWN_MS = 2000;
const IN_MS = 180;
const OUT_MS = 350;
const ROW = 30; // 26 px pill + 4 px gap
const RISE = 8;
/** How far to the right a notice comes from / leaves to, and how small it starts / ends. */
const SLIDE = 18;
const SMALL = 0.85;

type Item = Notice & { phase: 'in' | 'on' | 'out' };

const Notices: React.FC = () => {
    const [items, setItems] = useState<Item[]>([]);
    const timers = useRef(new Map<number, ReturnType<typeof setTimeout>[]>());

    useEffect(() => {
        const leave = (id: number) => {
            setItems((list) => list.map((i) => (i.id === id ? { ...i, phase: 'out' } : i)));
            timers.current.get(id)?.forEach(clearTimeout);
            timers.current.set(id, [setTimeout(() => {
                setItems((list) => list.filter((i) => i.id !== id));
                timers.current.delete(id);
            }, OUT_MS)]);
        };
        const off = onNotice((n) => {
            setItems((list) => {
                const showing = list.filter((i) => i.phase !== 'out');
                // A sixth one: the oldest leaves at once.
                if (showing.length >= MAX) setTimeout(() => leave(showing[showing.length - 1].id), 0);
                return [{ ...n, phase: 'in' }, ...list];
            });
            const on = setTimeout(() => setItems((list) => list.map((i) => (i.id === n.id && i.phase === 'in' ? { ...i, phase: 'on' } : i))), 20);
            const out = setTimeout(() => leave(n.id), IN_MS + SHOWN_MS);
            timers.current.set(n.id, [on, out]);
        });
        return () => { off(); timers.current.forEach((ts) => ts.forEach(clearTimeout)); timers.current.clear(); };
    }, []);

    return (
        <div data-notices className="absolute right-3 z-[1000] pointer-events-none" style={{ top: 'calc(56px + env(safe-area-inset-top, 0px))' }}>
            {items.map((n, index) => {
                const Icon = Icons[n.icon] ?? Icons.Check;
                const y = index * ROW - (n.phase === 'out' ? RISE : 0);
                const away = n.phase !== 'on';
                return (
                    <div
                        key={n.id}
                        role="status"
                        data-notice={n.phase}
                        className="absolute right-0 top-0 h-[26px] pl-2 pr-3 rounded-full bg-white/70 backdrop-blur-xl backdrop-saturate-150 border border-white/60 shadow-[0_4px_18px_rgba(0,0,0,0.3)] text-black text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap"
                        style={{
                            opacity: n.phase === 'on' ? 1 : 0,
                            transform: `translate(${away ? SLIDE : 0}px, ${y}px) scale(${away ? SMALL : 1})`,
                            transformOrigin: 'right center',
                            transition: n.phase === 'out'
                                ? `opacity ${OUT_MS}ms ease-in, transform ${OUT_MS}ms cubic-bezier(0.4, 0, 1, 1)`
                                : `opacity ${IN_MS}ms ease-out, transform ${n.phase === 'in' ? 0 : 250}ms cubic-bezier(0.32, 0.72, 0, 1)`,
                        }}
                    >
                        <Icon size={12} strokeWidth={2.75} />
                        {n.text}
                    </div>
                );
            })}
        </div>
    );
};

export default Notices;
