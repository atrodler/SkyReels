import { revealRow } from '../../hooks/useTileReveal';
import { avatarOr } from '../../utils/defaultAvatar';
import React, { useMemo } from 'react';
import { Icons, type IconType, type IconName } from '../../constants';
import { compactNumber, NetworkSample } from '../../services/networkPulse';

/*
 * Trends tab, design "A" (owner 2026-12-08, docs/history/design/trends/options-1.png + options-2.png):
 * the old look with real numbers only — actions per second now, the last 24 h chart, latency /
 * servers / accounts (smaller cards, the icon on the right, the bottom line in the icon's color),
 * and each trend with how hot it is, its posts, topic, age and who is posting.
 */

const W = 340;
const H = 92;

/** The last 24 h as an area chart: one point per hour, "now" at the right end, the peak marked. */
const DayChart: React.FC<{ samples: NetworkSample[]; nowRate: number | null }> = ({ samples, nowRate }) => {
    const points = useMemo(() => {
        const values = samples.map(s => s.all);
        if (nowRate !== null && samples.length) values.push(nowRate);
        return values;
    }, [samples, nowRate]);
    if (points.length < 2) {
        return (
            <div data-network-chart="loading" className="h-[108px] flex items-center justify-center gap-2 text-[10px] font-bold uppercase tracking-[0.15em] text-zinc-600">
                <Icons.Loader2 size={13} className="animate-spin text-blue-500" /> Reading the last 24 h
            </div>
        );
    }
    const max = Math.max(...points) * 1.08;
    // The chart always spans 24 h: hours not read yet leave a gap on the left.
    const slots = 25;
    const offset = slots - points.length;
    const xy = points.map((v, i) => [((i + offset) * W) / (slots - 1), H - (v / max) * H] as const);
    const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const area = `${line} L${W},${H} L${xy[0][0].toFixed(1)},${H} Z`;
    const peakIndex = points.indexOf(Math.max(...points));
    const [px, py] = xy[peakIndex];
    const [lx, ly] = xy[xy.length - 1];
    return (
        <svg data-network-chart={points.length} viewBox={`0 0 ${W} ${H + 16}`} className="block w-full overflow-visible" aria-label="Actions per second over the last 24 hours">
            <defs>
                <linearGradient id="network-day" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#60a5fa" stopOpacity=".35" />
                    <stop offset="1" stopColor="#60a5fa" stopOpacity="0" />
                </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map(f => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="rgba(255,255,255,.05)" strokeDasharray="2 4" />)}
            <path d={area} fill="url(#network-day)" />
            <path d={line} fill="none" stroke="#60a5fa" strokeWidth="2" strokeLinejoin="round" style={{ filter: 'drop-shadow(0 0 6px rgba(96,165,250,.55))' }} />
            <circle cx={px} cy={py} r="2.5" fill="#fff" />
            <text x={Math.min(Math.max(px, 30), W - 30)} y={py - 7} textAnchor="middle" fontSize="8.5" fill="#a1a1aa">peak {Math.round(points[peakIndex])}/s</text>
            <circle cx={lx} cy={ly} r="6" fill="#60a5fa" opacity=".25" />
            <circle cx={lx} cy={ly} r="3" fill="#60a5fa" />
            {['24h ago', '18h', '12h', '6h', 'now'].map((t, i) => (
                <text key={t} x={(i * W) / 4} y={H + 13} textAnchor={i === 0 ? 'start' : i === 4 ? 'end' : 'middle'} fontSize="8.5" fill="#52525b">{t}</text>
            ))}
        </svg>
    );
};

/** Beats only while the number of now is being measured. */
const LiveDot: React.FC<{ on: boolean; beats: boolean }> = ({ on, beats }) => (
    <div className="relative">
        <div className={`w-2 h-2 rounded-full ${on ? 'bg-emerald-500' : 'bg-amber-500'} z-10 relative`} />
        {beats && <div className={`absolute inset-0 rounded-full ${on ? 'bg-emerald-500' : 'bg-amber-500'} animate-ping opacity-75`} />}
    </div>
);

/** A small signal card: title, value, and a bottom line in the same color as the icon on the right. */
const Signal: React.FC<{ label: string; value: string; sub: string; icon: IconType; color: string }> = ({ label, value, sub, icon: Icon, color }) => (
    <div data-network-signal={label.toLowerCase()} className="bg-[#09090b] border border-white/10 rounded-xl px-2.5 py-2 relative overflow-hidden">
        <div className="flex items-center justify-between gap-1 h-[11px]">
            <span className="text-[8px] leading-none font-black text-zinc-500 tracking-[0.12em] uppercase">{label}</span>
            <Icon size={11} className={color} strokeWidth={2.5} />
        </div>
        <div className="text-[15px] font-black font-mono text-white mt-1.5 leading-none tabular-nums">{value}</div>
        <div className={`text-[7.5px] leading-none font-bold mt-1.5 tracking-wider uppercase ${color}`}>{sub}</div>
    </div>
);

export const NetworkCard: React.FC<{
    samples: NetworkSample[];
    nowRate: number | null;
    latency: number | null;
    servers: number | null;
    accounts: number | null;
    /** The number of now is being measured (a few seconds, once per visit). */
    isMeasuring: boolean;
    /** When it was measured. */
    measuredAt: number | null;
}> = ({ samples, nowRate, latency, servers, accounts, isMeasuring, measuredAt }) => {
    const average = samples.length ? samples.reduce((a, s) => a + s.all, 0) / samples.length : null;
    const change = nowRate !== null && average ? Math.round(100 * (nowRate / average - 1)) : null;
    return (
        <div className="px-1 py-1" data-network-card>
            <div className="bg-[#09090b] border border-white/10 rounded-2xl p-4 overflow-hidden relative shadow-2xl">
                <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:40px_40px] pointer-events-none" />
                <div className="absolute top-0 right-0 w-[200px] h-[200px] bg-blue-600/10 blur-[80px] rounded-full pointer-events-none" />
                <div className="relative z-10">
                    <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                            <LiveDot on={nowRate !== null} beats={isMeasuring} />
                            <span className="text-[10px] font-bold text-zinc-400 uppercase tracking-[0.15em]">Network activity · 24h</span>
                        </div>
                        <div className="flex items-center gap-1.5 bg-white/5 px-2 py-1 rounded-md border border-white/5">
                            <Icons.Activity size={10} className="text-blue-400" />
                            <span data-network-time className="text-[9px] font-mono font-bold text-blue-300">{isMeasuring || !measuredAt ? 'LIVE' : new Date(measuredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                    </div>
                    <div className="flex items-end justify-between mt-2 mb-3">
                        <div>
                            <div data-network-now className="text-[40px] font-black font-mono tracking-tighter leading-none text-white tabular-nums">{nowRate !== null ? Math.round(nowRate).toLocaleString('en') : '---'}</div>
                            <div className="text-[10px] font-bold text-zinc-600 mt-1 uppercase tracking-wide">Actions / second, now</div>
                        </div>
                        {change !== null && (
                            <div className="text-right">
                                <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">vs 24h avg</div>
                                <div className={`text-lg font-black font-mono leading-none ${change >= 0 ? 'text-emerald-400' : 'text-sky-400'}`}>{change >= 0 ? '+' : ''}{change}%</div>
                            </div>
                        )}
                    </div>
                    <div className="border-t border-white/5 pt-3"><DayChart samples={samples} nowRate={nowRate} /></div>
                </div>
            </div>
            <div className="grid grid-cols-3 gap-1.5 mt-1.5">
                <Signal label="Latency" value={latency !== null ? `${latency}ms` : '---'} sub="Your server" icon={Icons.Zap} color="text-emerald-400" />
                <Signal label="Servers" value={servers !== null ? compactNumber(servers) : '---'} sub="Active PDS" icon={Icons.Server} color="text-blue-400" />
                <Signal label="Accounts" value={accounts !== null ? compactNumber(accounts) : '---'} sub="On the relay" icon={Icons.Users} color="text-violet-400" />
            </div>
        </div>
    );
};

const CATEGORY: Record<string, [string, string]> = {
    politics: ['Politics', '#f43f5e'], 'science-tech': ['Tech & Science', '#22d3ee'], sports: ['Sports', '#22c55e'],
    culture: ['Culture', '#f59e0b'], entertainment: ['Entertainment', '#a855f7'], 'video-games': ['Games', '#84cc16'],
    pop: ['Pop', '#ec4899'], news: ['News', '#60a5fa'], other: ['Other', '#9ca3af'],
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
    postCount?: number;
    status?: string;
    category?: string;
    startedAt?: string;
    actors?: { did: string; avatar?: string; handle?: string }[];
}

export const TrendRow: React.FC<{ item: TrendItem; rank: number; onOpen: (item: TrendItem) => void }> = ({ item, rank, onOpen }) => {
    const status = item.status ? STATUS[item.status] : undefined;
    const StatusIcon = status ? Icons[status[2]] : null;
    const category = item.category ? (CATEGORY[item.category] ?? [item.category.replace(/-/g, ' '), '#9ca3af']) : null;
    const when = age(item.startedAt);
    const faces = (item.actors ?? []).filter(a => a.avatar).slice(0, 3);
    return (
        <div ref={revealRow(`trends:${item.topic}`)} data-trend={item.topic} onClick={() => onOpen(item)} className="flex items-start gap-3 px-4 py-3 border-b border-white/[0.04] transition-all group cursor-pointer active:bg-white/[0.08] [@media(hover:hover)]:hover:bg-white/[0.03]">
            <div className={`w-5 text-center font-black text-xs tabular-nums mt-0.5 ${rank <= 3 ? 'text-blue-500' : 'text-zinc-600'}`}>{rank}</div>
            <div className="flex-1 min-w-0">
                <div className="text-[14px] font-bold text-white tracking-tight truncate">{item.displayName || item.topic}</div>
                <div className="flex items-center gap-1.5 mt-1 text-[10.5px] text-zinc-500 whitespace-nowrap overflow-hidden">
                    {status && StatusIcon && (
                        <span data-trend-status={item.status} className={`inline-flex items-center gap-1 h-[18px] px-1.5 rounded-full border text-[9px] font-black uppercase tracking-wide shrink-0 ${status[1]}`}>
                            <StatusIcon size={10} strokeWidth={2.5} />{status[0]}
                        </span>
                    )}
                    {typeof item.postCount === 'number' && <span>{compactNumber(item.postCount)} posts</span>}
                    {category && <><span>·</span><span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: category[1] }} /><span className="capitalize truncate">{category[0]}</span></>}
                    {when && <><span>·</span><span>{when}</span></>}
                </div>
            </div>
            {faces.length > 0 && (
                <div className="flex mt-1 shrink-0" aria-hidden="true">
                    {faces.map((a, i) => <img key={a.did} src={avatarOr(a.avatar)} alt="" loading="lazy" className="w-5 h-5 rounded-full object-cover border-2 border-[#121214] bg-gray-800" style={{ marginLeft: i ? -7 : 0 }} />)}
                </div>
            )}
        </div>
    );
};
