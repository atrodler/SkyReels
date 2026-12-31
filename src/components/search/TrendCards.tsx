import React, { useState } from 'react';
import { Icons, type IconName } from '../../constants';
import { avatarOr } from '../../utils/defaultAvatar';
import { compactNumber } from '../../services/networkPulse';
import type { TrendCover } from '../../services/trendCovers';

/* Trends, design "B1" (owner 2026-12-31, docs/history/design/network-status/trends-3.png): the first topic large, the others in rows. */

const CATEGORY: Record<string, [string, string]> = {
    politics: ['Politics', '#f43f5e'], 'science-tech': ['Tech & Science', '#22d3ee'], sports: ['Sports', '#22c55e'],
    culture: ['Culture', '#f59e0b'], entertainment: ['Entertainment', '#a855f7'], 'video-games': ['Games', '#84cc16'],
    pop: ['Pop', '#ec4899'], news: ['News', '#60a5fa'], business: ['Business', '#38bdf8'], other: ['Other', '#9ca3af'],
};
const STATUS: Record<string, [string, string, IconName]> = {
    hot: ['Hot', 'text-rose-300 bg-rose-500/15 border-rose-400/25', 'Flame'],
    trending: ['Rising', 'text-emerald-300 bg-emerald-500/15 border-emerald-400/25', 'TrendingUp'],
    saturating: ['Peaking', 'text-amber-300 bg-amber-500/15 border-amber-400/25', 'Flame'],
    cooling: ['Cooling', 'text-sky-300 bg-sky-500/10 border-sky-400/20', 'TrendingDown'],
    stale: ['Fading', 'text-zinc-400 bg-white/5 border-white/10', 'Minus'],
};

const age = (iso?: string) => {
    const t = iso ? Date.parse(iso) : NaN;
    if (isNaN(t)) return '';
    const h = (Date.now() - t) / 3.6e6;
    return h < 1 ? `${Math.max(1, Math.round(h * 60))}m` : h < 48 ? `${Math.round(h)}h` : `${Math.round(h / 24)}d`;
};

export interface TrendItem {
    topic: string;
    displayName?: string;
    /** Bluesky's own sentence about it. */
    description?: string;
    link?: string;
    postCount?: number;
    status?: string;
    category?: string;
    startedAt?: string;
    actors?: { did: string; avatar?: string; handle?: string }[];
}

const categoryOf = (item: TrendItem) => item.category ? (CATEGORY[item.category] ?? [item.category.replace(/-/g, ' '), '#9ca3af']) : null;

const Facts: React.FC<{ item: TrendItem }> = ({ item }) => {
    const category = categoryOf(item), when = age(item.startedAt);
    return (
        <div className="flex items-center gap-2.5 text-[11px] text-zinc-400 whitespace-nowrap min-w-0">
            {category && <span className="flex items-center gap-1.5 min-w-0"><span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: category[1] }} /><span className="capitalize truncate">{category[0]}</span></span>}
            {typeof item.postCount === 'number' && <span>{compactNumber(item.postCount)} posts</span>}
            {when && <span>{when}</span>}
        </div>
    );
};

const Faces: React.FC<{ item: TrendItem }> = ({ item }) => {
    const faces = (item.actors ?? []).filter(a => a.avatar).slice(0, 3);
    return faces.length > 0 ? (
        <div data-trend-faces className="flex shrink-0" aria-hidden="true">
            {faces.map((a, i) => <img key={a.did} src={avatarOr(a.avatar)} alt="" loading="lazy" className="w-[22px] h-[22px] rounded-full object-cover border-2 border-[#121214] bg-gray-800" style={{ marginLeft: i ? -7 : 0 }} />)}
        </div>
    ) : null;
};

/** The first topic, large: over its article's cover, or on its category's colour when there is none. */
export const TrendLead: React.FC<{ item: TrendItem; cover: TrendCover | null; onOpen: (item: TrendItem) => void }> = ({ item, cover, onOpen }) => {
    const status = item.status ? STATUS[item.status] : undefined;
    const StatusIcon = status ? Icons[status[2]] : null;
    const colour = categoryOf(item)?.[1] ?? '#60a5fa';
    // A cover that doesn't load is no cover.
    const [failed, setFailed] = useState('');
    const picture = cover && failed !== cover.image ? cover : null;
    return (
        <button data-trend={item.topic} data-trend-lead onClick={() => onOpen(item)}
            style={picture ? undefined : { background: `radial-gradient(120% 130% at 0% 0%, ${colour}40, transparent 62%), rgb(255 255 255 / 0.04)` }}
            className={`relative w-full text-left rounded-[22px] border border-white/10 overflow-hidden p-4 flex flex-col justify-between gap-6 active:scale-[0.99] transition-transform ${picture ? 'min-h-[268px] desk:min-h-[300px] bg-zinc-900' : ''}`}>
            {picture && (<>
                <img data-trend-cover src={picture.image} alt="" onError={() => setFailed(picture.image)} className="absolute inset-0 w-full h-full object-cover" />
                <span className="absolute inset-0 bg-[linear-gradient(rgb(0_0_0/0.35),rgb(0_0_0/0.05)_28%,rgb(0_0_0/0.72)_60%,rgb(0_0_0/0.92)_90%)]" />
            </>)}
            <span className="relative flex items-center justify-between w-full min-h-[22px]">
                {status && StatusIcon ? (
                    <span data-trend-status={item.status} className={`inline-flex items-center gap-1 h-[21px] px-2 rounded-full border text-[10px] font-extrabold ${status[1]} ${picture ? 'bg-black/60!' : ''}`}><StatusIcon size={11} strokeWidth={2.6} />{status[0]}</span>
                ) : <span />}
                <Faces item={item} />
            </span>
            <span className="relative block w-full">
                <span className="block text-[22px] font-extrabold leading-[1.2] tracking-tight text-white">{item.displayName || item.topic}</span>
                {item.description && <span className="mt-1.5 text-[13.5px] leading-[1.4] text-zinc-200 line-clamp-3">{item.description}</span>}
                <span className="flex items-end justify-between gap-3 mt-2">
                    <Facts item={item} />
                    {picture && <span data-trend-outlet className="flex items-center gap-1.5 shrink-0 h-[22px] px-2.5 rounded-full bg-black/60 text-[11px] text-zinc-200"><Icons.Newspaper size={11} />{picture.outlet}</span>}
                </span>
            </span>
        </button>
    );
};

export const TrendRow: React.FC<{ item: TrendItem; rank: number; onOpen: (item: TrendItem) => void }> = ({ item, rank, onOpen }) => {
    const status = item.status ? STATUS[item.status] : undefined;
    const StatusIcon = status ? Icons[status[2]] : null;
    return (
        <button data-trend={item.topic} onClick={() => onOpen(item)} className="w-full text-left flex items-start gap-3 px-4 py-3 border-b border-white/[0.05] desk:p-3.5 desk:rounded-2xl desk:border desk:border-white/[0.07] desk:bg-white/[0.03] transition-colors active:bg-white/[0.08] [@media(hover:hover)]:hover:bg-white/[0.06]">
            <span className="w-5 shrink-0 flex flex-col items-center gap-1 pt-0.5">
                <span className="text-[13px] font-bold tabular-nums text-zinc-400 leading-tight">{rank}</span>
                {status && StatusIcon && <span role="img" aria-label={status[0]} title={status[0]} data-trend-status={item.status} className={status[1].split(' ')[0]}><StatusIcon size={14} strokeWidth={2.6} /></span>}
            </span>
            <span className="flex-1 min-w-0">
                <span className="block text-[14.5px] font-bold text-white tracking-tight leading-[1.3]">{item.displayName || item.topic}</span>
                {item.description && <span className="mt-0.5 mb-1.5 text-[12.5px] leading-[1.4] text-zinc-400 line-clamp-3">{item.description}</span>}
                <Facts item={item} />
            </span>
            <Faces item={item} />
        </button>
    );
};
