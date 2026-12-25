import React from 'react';
import type { IconType } from '../../constants';

/** Big screens: tabs in one glass pill, every one with its name (on a phone only the active one has room for it). */
export const SegmentTabs: React.FC<{ label: string; tabs: { id: string; label: string; icon: IconType }[]; active: string; onChange: (id: string) => void }> = ({ label, tabs, active, onChange }) => (
    <div role="tablist" aria-label={label} className="h-[40px] p-1 flex items-center rounded-full bg-black/60 backdrop-blur-2xl border border-white/20 shadow-xl">
        {tabs.map((t) => (
            <button
                key={t.id}
                role="tab"
                aria-selected={t.id === active}
                aria-label={t.label}
                onClick={() => onChange(t.id)}
                className={`h-full px-3.5 rounded-full flex items-center gap-1.5 text-[12.5px] font-bold whitespace-nowrap transition-colors ${t.id === active ? 'bg-white text-black' : 'text-white/70 hover:text-white'}`}
            >
                <t.icon size={15} strokeWidth={2.25} />{t.label}
            </button>
        ))}
    </div>
);
