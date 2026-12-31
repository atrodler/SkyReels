import React from 'react';
import { useDesktop } from '../../utils/desktop';
import { SplitColumns } from '../desktop/Columns';
import { Icons } from '../../constants';
import { NetworkCard, TrendRow, type TrendItem } from './NetworkPulse';
import type { useNetworkPulse } from '../../hooks/useNetworkPulse';

/** The Trends tab of Explore: the network card and Bluesky's trending topics. Split from SearchTab.tsx
 *  2026-12-19, unchanged; its numbers come from hooks/useNetworkPulse.ts. */
export const TrendsPane: React.FC<{
    pulse: ReturnType<typeof useNetworkPulse>;
    isLoading: boolean;
    trends: TrendItem[];
    onOpenTrend: (trend: TrendItem) => void;
}> = ({ pulse, isLoading, trends, onOpenTrend }) => {
    const desktop = useDesktop();
    const network = <NetworkCard samples={pulse.networkDay} nowRate={pulse.networkNow} latency={pulse.latency} servers={pulse.networkHosts?.active ?? null} accounts={pulse.networkHosts?.accounts ?? null} isMeasuring={pulse.isMeasuring} measuredAt={pulse.measuredAt} />;
    const topics = (
            <div className="flex-1 flex flex-col mt-2 desk:mt-0">
                <div data-trends-band className={`sticky top-[calc(51px+var(--sat))] z-30 ${desktop ? 'bg-[#0a0a0a]/80' : 'bg-black/60'} backdrop-blur-3xl border-b border-white/10 px-4 py-3 flex items-center justify-between shadow-lg`}>
                    <div className="flex items-center gap-2">
                        <h3 className="text-[11px] font-black text-white uppercase tracking-[0.2em]">Trending Topics</h3>
                        <span className="flex items-center gap-1 bg-blue-500/10 text-blue-400 border border-blue-500/20 px-1.5 py-0.5 rounded-full text-[8px] font-black"><span className="w-1 h-1 bg-blue-500 animate-pulse pulse-thrice rounded-full shadow-[0_0_5px_#3b82f6]" />LIVE</span>
                    </div>
                </div>
                <div className="flex flex-col bg-[#121214] desk:bg-white/[0.03] desk:rounded-br-2xl desk:overflow-hidden min-h-full">
                    {isLoading ? (
                        <div className="py-20 flex flex-col items-center justify-center gap-3 opacity-50"><Icons.Loader2 className="animate-spin text-blue-500" size={20} /><span className="text-[9px] font-black uppercase tracking-[0.2em]">Syncing Protocol Pulse...</span></div>
                    ) : trends.length > 0 ? (
                        <>
                            {trends.map((item, idx) => (
                                <TrendRow key={item.topic ?? idx} item={item} rank={idx + 1} onOpen={onOpenTrend} />
                            ))}
                        </>
                    ) : null}
                </div>
            </div>
    );
    // A big screen: the topics on the left, the servers on the right (owner 2026-12-25).
    if (desktop) return (
        <SplitColumns id="trends" sized="second" initial={400} min={300} rest={300} stack className="pt-[calc(52px+var(--sat))]"
            first={topics} second={<div className="sticky top-[calc(52px+var(--sat))] pt-3">{network}</div>} />
    );
    return <div className="pt-[calc(52px+var(--sat))] flex flex-col min-h-full">{network}{topics}</div>;
};
