import React, { useEffect, useRef } from 'react';
import { Icons } from '../../constants';
import { SHORTCUTS } from './shortcuts';

const NAMES: Record<string, string> = { arrowdown: '↓', arrowup: '↑', arrowright: '→', arrowleft: '←', space: 'Space', escape: 'Esc', arrows: '↑ ↓ ← →', enter: 'Enter', '?': 'Shift + ?', 'ctrl+k': /Mac|iPad/.test(navigator.platform) ? '⌘ + K' : 'Ctrl + K' };
const Key: React.FC<{ name: string }> = ({ name }) => (
    <kbd className="min-w-[24px] h-6 px-1.5 inline-flex items-center justify-center rounded-md bg-white/10 border border-white/15 border-b-2 text-[11px] font-bold text-white font-sans whitespace-nowrap">{NAMES[name] ?? name.toUpperCase()}</kbd>
);
const Or: React.FC<{ children: string }> = ({ children }) => <span className="text-[10px] text-zinc-500">{children}</span>;

/** Shift + ?: every shortcut (owner 2026-12-26). Closed with Escape, the same keys, its X or a click outside. */
const ShortcutsDialog: React.FC<{ onClose: () => void }> = ({ onClose }) => {
    const box = useRef<HTMLDivElement>(null);
    const close = useRef(onClose);
    close.current = onClose;
    useEffect(() => {
        const before = document.activeElement as HTMLElement | null;
        box.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape' && e.key !== '?') return;
            e.preventDefault();
            e.stopImmediatePropagation();
            close.current();
        };
        window.addEventListener('keydown', onKey, true);
        return () => { window.removeEventListener('keydown', onKey, true); before?.focus?.(); };
    }, []);
    return (
        <div className="absolute inset-0 z-[400] flex items-center justify-center p-6 bg-black/60 animate-fade-in" onClick={onClose}>
            <div
                ref={box}
                role="dialog"
                aria-modal="true"
                aria-label="Keyboard shortcuts"
                tabIndex={-1}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-[980px] max-h-full flex flex-col rounded-[28px] bg-[#0b0d0f] border border-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.7)] outline-none overflow-hidden"
            >
                <div className="flex items-center justify-between pl-6 pr-4 h-[60px] flex-shrink-0 border-b border-white/5">
                    <h2 className="text-[16px] font-black text-white">Keyboard shortcuts</h2>
                    <button onClick={onClose} aria-label="Close" className="w-9 h-9 flex items-center justify-center rounded-full bg-white/5 border border-white/10 text-zinc-300 hover:text-white hover:bg-white/10 active:scale-90 transition-all"><Icons.X size={17} /></button>
                </div>
                <div className="overflow-y-auto no-scrollbar px-6 py-5 columns-2 lg:columns-3 gap-8">
                    {SHORTCUTS.map((group) => (
                        <section key={group.title} className="break-inside-avoid mb-5">
                            <h3 className="text-[10px] font-black uppercase tracking-[0.15em] text-zinc-500 mb-1.5">{group.title}</h3>
                            {group.rows.map((s) => (
                                <div key={s.id} data-shortcut={s.id} className="flex items-center justify-between gap-3 min-h-[33px]">
                                    <span className="text-[12.5px] text-zinc-200 leading-tight">{s.label}</span>
                                    <span className="flex items-center gap-1.5 flex-shrink-0">
                                        {s.keys.split(' ').map((k, i) => <React.Fragment key={k}>{i > 0 && <Or>then</Or>}<Key name={k} /></React.Fragment>)}
                                        {s.also && <><Or>or</Or><Key name={s.also} /></>}
                                    </span>
                                </div>
                            ))}
                        </section>
                    ))}
                </div>
            </div>
        </div>
    );
};
export default ShortcutsDialog;
