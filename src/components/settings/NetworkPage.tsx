import React, { useMemo } from 'react';
import { Icons, type IconType } from '../../constants';
import { compactNumber, type NetworkSample } from '../../services/networkPulse';
import { useNetworkPulse } from '../../hooks/useNetworkPulse';

/*
 * Settings → Network Status (owner 2026-12-31; at the top of Trends before): real numbers only, read when the page opens. Its code
 * comes then too, and nothing of it is left on leaving. Still the card Trends had: its own design is being chosen
 * (docs/history/design/network-status/).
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

const NetworkCard: React.FC<{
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

const NetworkPage: React.FC = () => {
    const pulse = useNetworkPulse();
    return <NetworkCard samples={pulse.networkDay} nowRate={pulse.networkNow} latency={pulse.latency} servers={pulse.networkHosts?.active ?? null} accounts={pulse.networkHosts?.accounts ?? null} isMeasuring={pulse.isMeasuring} measuredAt={pulse.measuredAt} />;
};
export default NetworkPage;
