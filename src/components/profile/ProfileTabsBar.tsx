import React, { useLayoutEffect, useRef, useState } from 'react';
import type { IconType } from '../../constants';

/*
 * The profile's tabs (owner 2026-12-08): all show their icon, only the active one its name, on a
 * white pill. Changing tab slides the pill to the new one while the old name folds away and the new
 * one opens — snappy but fluid. Every width is set by hand (measured from hidden copies) so the
 * pill and the tabs move on the same curve and the pill always wraps its tab exactly.
 */

interface ProfileTabDef { id: string; label: string; icon: IconType }

const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
const MS = 380;
const PAD = 8;  // px-2
const GAP = 4;  // gap-1

/** Floating (owner 2026-12-13, docs/history/design/profile/options-6.png): a glass pill over the grid, right above
 *  the dock, like Explore's topic bar; as wide as its tabs (the others 30 px, icon only). */
const FLOAT_OTHER = 30;
const FLOAT_PAD = 4;

const ProfileTabsBar: React.FC<{ tabs: ProfileTabDef[]; active: string; onChange: (id: string) => void; floating?: boolean }> = ({ tabs, active, onChange, floating }) => {
    const rowRef = useRef<HTMLDivElement>(null);
    const copiesRef = useRef<HTMLDivElement>(null);
    const [rowWidth, setRowWidth] = useState(0);
    /** Width of each tab when active (icon + name), and of each name alone. */
    const [sizes, setSizes] = useState<{ tab: Record<string, number>; label: Record<string, number> } | null>(null);

    useLayoutEffect(() => {
        const row = rowRef.current, copies = copiesRef.current;
        if (!row || !copies) return;
        const measure = () => {
            setRowWidth(row.clientWidth);
            const tab: Record<string, number> = {}, label: Record<string, number> = {};
            copies.querySelectorAll<HTMLElement>('[data-copy]').forEach(el => {
                tab[el.dataset.copy!] = el.offsetWidth;
                label[el.dataset.copy!] = (el.querySelector('[data-copy-label]') as HTMLElement).offsetWidth;
            });
            setSizes({ tab, label });
        };
        measure();
        const ro = new ResizeObserver(measure);
        ro.observe(row);
        // Fonts can arrive after the first measure.
        document.fonts?.ready?.then(measure);
        return () => ro.disconnect();
    }, []);

    const ready = !!sizes && (floating || rowWidth > 0);
    const activeWidth = ready ? sizes!.tab[active] : 0;
    const pad = floating ? FLOAT_PAD : PAD, gap = floating ? 0 : GAP;
    const otherWidth = !ready ? 0 : floating ? FLOAT_OTHER : (rowWidth - 2 * PAD - GAP * (tabs.length - 1) - activeWidth) / (tabs.length - 1);
    const index = Math.max(0, tabs.findIndex(t => t.id === active));
    const pillLeft = pad + index * (otherWidth + gap);
    const move = `${MS}ms ${EASE}`;
    const floatWidth = ready && floating ? 2 * FLOAT_PAD + activeWidth + (tabs.length - 1) * FLOAT_OTHER : undefined;

    return (
        <div
            ref={rowRef}
            data-profile-tabs
            role="tablist"
            aria-label="Profile tabs"
            className={floating
                ? 'relative h-[42px] flex items-center px-1 rounded-full bg-black/55 backdrop-blur-xl border border-white/10 shadow-[0_8px_30px_rgba(0,0,0,0.45)]'
                : 'relative w-full flex items-center px-2 py-1.5 gap-1'}
            style={floating ? { width: floatWidth, transition: `width ${move}` } : undefined}
        >
            {ready && (
                <div
                    aria-hidden
                    data-tab-pill
                    className={`absolute ${floating ? 'top-[4px]' : 'top-1.5'} left-0 h-8 rounded-full bg-white shadow-lg`}
                    style={{ width: activeWidth, transform: `translateX(${pillLeft}px)`, transition: `transform ${move}, width ${move}` }}
                />
            )}
            {tabs.map(tab => {
                const isActive = tab.id === active;
                return (
                    <button
                        key={tab.id}
                        onClick={() => onChange(tab.id)}
                        aria-label={tab.label}
                        aria-pressed={isActive}
                        className={`relative h-8 flex items-center justify-center overflow-hidden rounded-full ${floating ? 'text-[12px]' : 'text-[13px]'} font-bold tracking-wide whitespace-nowrap ${ready ? '' : (isActive ? 'flex-none px-3.5 bg-white' : floating ? 'w-[30px] flex-none' : 'flex-1')} ${isActive ? 'text-black' : floating ? 'text-gray-300 hover:text-white' : 'text-gray-500 hover:text-white'}`}
                        style={ready ? { width: isActive ? activeWidth : otherWidth, flex: 'none', transition: `width ${move}, color 200ms ease-out` } : undefined}
                    >
                        <tab.icon size={floating ? 15 : 16} strokeWidth={isActive ? 2.5 : 2} className="flex-shrink-0" />
                        <span
                            data-tab-label
                            aria-hidden={!isActive}
                            className="overflow-hidden"
                            style={{
                                maxWidth: isActive ? (sizes?.label[tab.id] ?? 'none') : 0,
                                marginLeft: isActive ? 6 : 0,
                                opacity: isActive ? 1 : 0,
                                transition: `max-width ${move}, margin-left ${move}, opacity ${isActive ? `${MS}ms` : '120ms'} ease-out`,
                            }}
                        >
                            {tab.label}
                        </span>
                    </button>
                );
            })}
            {/* Hidden copies of each tab as the active one, to measure. */}
            <div ref={copiesRef} aria-hidden className="absolute left-0 top-0 flex invisible pointer-events-none">
                {tabs.map(tab => (
                    <div key={tab.id} data-copy={tab.id} className={`flex-none h-8 ${floating ? 'px-3 text-[12px]' : 'px-3.5 text-[13px]'} flex items-center gap-1.5 font-bold tracking-wide whitespace-nowrap`}>
                        <tab.icon size={floating ? 15 : 16} strokeWidth={2.5} /><span data-copy-label>{tab.label}</span>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default ProfileTabsBar;
