import React from 'react';
import { Icons } from '../../constants';
import type { TrendCover } from '../../services/trendCovers';
import { TrendLead, TrendRow, type TrendItem } from './TrendCards';

/** The Trends tab of Explore: Bluesky's trending topics, the first one large (docs/specs/explore-feeds.md). */
export const TrendsPane: React.FC<{
    isLoading: boolean;
    trends: TrendItem[];
    /** The first topic's picture, if an article gives one. */
    cover: TrendCover | null;
    onOpenTrend: (trend: TrendItem) => void;
}> = ({ isLoading, trends, cover, onOpenTrend }) => (
    <div data-trends className="pt-[calc(52px+var(--sat))] min-h-full">
        {trends.length > 0 ? (<>
            <div className="px-3 pt-2.5 pb-1 desk:px-0 desk:pb-3"><TrendLead item={trends[0]} cover={cover} onOpen={onOpenTrend} /></div>
            <div className="desk:grid desk:grid-cols-[repeat(auto-fill,minmax(min(320px,100%),1fr))] desk:gap-3 desk:pb-4">
                {trends.slice(1).map((item, i) => <TrendRow key={item.topic} item={item} rank={i + 2} onOpen={onOpenTrend} />)}
            </div>
        </>) : isLoading ? (
            <div className="py-24 flex justify-center opacity-50"><Icons.Loader2 aria-label="Loading trends" className="animate-spin text-blue-500" size={20} /></div>
        ) : null}
    </div>
);
