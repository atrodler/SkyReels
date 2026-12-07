import React, { useEffect, useRef, useState } from 'react';
import { Icons } from '../constants';
import { EXPLORE_TOPICS, MIX_ID } from '../services/exploreTopics';
import { useOpeningSlide } from '../hooks/useOpeningSlide';
import { useSheetDrag } from '../hooks/useSheetDrag';

/*
 * Explore's topics (owner 2026-12-07, design "V3", docs/design/explore/options-3.png):
 * a glass bar floating over the content right above the dock (the dock itself is
 * untouched), shaped like the tabs pill at the top: the chosen topic with its name,
 * the others only an icon, then a button to choose which topics show.
 */

const MIX = { id: MIX_ID, label: 'Mix', icon: 'Shuffle' };

export const ExploreTopicBar: React.FC<{
    topic: string;
    shown: string[];
    onChoose: (id: string) => void;
    onEdit: () => void;
    hidden?: boolean;
}> = ({ topic, shown, onChoose, onEdit, hidden }) => {
    const topics = [MIX, ...EXPLORE_TOPICS.filter(t => shown.includes(t.id))];
    return (
        <div
            data-explore-topics
            data-no-tab-swipe
            className={`absolute left-0 right-0 bottom-3 z-30 flex justify-center px-3 pointer-events-none transition-[opacity,transform] duration-300 ${hidden ? 'opacity-0 translate-y-4' : 'opacity-100 translate-y-0'}`}
        >
            <div role="tablist" aria-label="Explore topics" className={`max-w-full h-[42px] rounded-full bg-black/50 backdrop-blur-xl border border-white/10 flex items-center gap-0.5 px-1 overflow-x-auto no-scrollbar shadow-[0_8px_30px_rgba(0,0,0,0.45)] ${hidden ? '' : 'pointer-events-auto'}`}>
                {topics.map(t => {
                    const Icon = Icons[t.icon] ?? Icons.Hash;
                    const on = t.id === topic;
                    return (
                        <button
                            key={t.id}
                            type="button"
                            role="tab"
                            aria-selected={on}
                            aria-label={t.label}
                            onClick={() => onChoose(t.id)}
                            className={`h-[32px] shrink-0 rounded-full flex items-center justify-center gap-1.5 text-[12px] font-bold transition-colors duration-200 active:scale-95 ${on ? 'px-3 bg-white text-black' : 'w-[34px] text-gray-300'}`}
                        >
                            <Icon size={on ? 13 : 15} strokeWidth={2.25} />{on && t.label}
                        </button>
                    );
                })}
                <span className="w-px h-5 bg-white/15 mx-0.5 shrink-0" />
                <button type="button" onClick={onEdit} aria-label="Choose topics" className="w-[34px] h-[32px] shrink-0 flex items-center justify-center text-gray-300 active:scale-95">
                    <Icons.SlidersHorizontal size={15} strokeWidth={2.25} />
                </button>
            </div>
        </div>
    );
};

/** Which topics show in the bar (this device). Mix always stays. */
export const ExploreTopicsSheet: React.FC<{
    isOpen: boolean;
    shown: string[];
    onChange: (ids: string[]) => void;
    onClose: () => void;
}> = ({ isOpen, shown, onChange, onClose }) => {
    const [isRendered, setIsRendered] = useState(isOpen);
    const [isAnimating, setIsAnimating] = useState(false);
    const sheetRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (isOpen) { setIsRendered(true); return; }
        setIsAnimating(false);
        const timer = setTimeout(() => setIsRendered(false), 400);
        return () => clearTimeout(timer);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(sheetRef, isRendered, onClose);
    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    if (!isRendered) return null;
    const toggle = (id: string) => {
        const next = shown.includes(id) ? shown.filter(x => x !== id) : EXPLORE_TOPICS.map(t => t.id).filter(x => x === id || shown.includes(x));
        if (next.length) onChange(next); // at least one topic stays
    };
    return (
        <div className="fixed inset-0 z-[300] flex flex-col justify-end" role="dialog" aria-label="Explore topics">
            <div className={`absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-300 ${isAnimating ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
            <div
                ref={sheetRef}
                className={`relative w-full max-w-md mx-auto bg-[#0a0a0a]/60 backdrop-blur-3xl saturate-150 rounded-t-[35px] border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] px-3 pb-[calc(16px+env(safe-area-inset-bottom))] transform transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                <div className="w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-3" />
                <div className="px-1 mb-2.5">
                    <div className="text-[13px] font-bold text-white">Topics</div>
                    <div className="text-[11px] text-gray-500 leading-snug">Explore mixes photos and videos from community feeds about these. Mix uses all of the ones you pick.</div>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                    {EXPLORE_TOPICS.map(t => {
                        const Icon = Icons[t.icon] ?? Icons.Hash;
                        const on = shown.includes(t.id);
                        return (
                            <button
                                key={t.id}
                                type="button"
                                role="checkbox"
                                aria-checked={on}
                                onClick={() => toggle(t.id)}
                                className={`h-[48px] rounded-xl border flex items-center gap-2.5 px-2.5 text-left transition-colors active:scale-[0.98] ${on ? 'bg-white/10 border-white/15' : 'bg-white/5 border-white/5'}`}
                            >
                                <span className={`w-[30px] h-[30px] rounded-lg flex items-center justify-center shrink-0 ${on ? 'bg-white text-black' : 'bg-white/[0.06] text-gray-400'}`}><Icon size={16} /></span>
                                <span className="flex-1 min-w-0 leading-tight">
                                    <span className={`block text-[12.5px] font-bold ${on ? 'text-white' : 'text-gray-400'}`}>{t.label}</span>
                                    <span className="block text-[10.5px] text-gray-500 truncate">{t.feeds.length} feeds</span>
                                </span>
                                {on
                                    ? <span className="w-[20px] h-[20px] rounded-full bg-blue-500 flex items-center justify-center shrink-0"><Icons.Check size={12} strokeWidth={3} className="text-white" /></span>
                                    : <span className="w-[20px] h-[20px] rounded-full border-2 border-white/20 shrink-0" />}
                            </button>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};
