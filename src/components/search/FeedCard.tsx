/** A feed in the Feeds tab of Explore. Split from SearchTab.tsx 2026-12-19, unchanged. */
import { Icons } from '../../constants';
import type { Feed } from '../../types';
import React, { useState } from 'react';

export const FeedCard: React.FC<{
    feed: Feed,
    isAdded?: boolean,
    onClick?: () => void,
    onInfo?: (feed: Feed) => void,
    onToggleSave?: (uri: string) => void
}> = ({ feed, isAdded, onClick, onInfo, onToggleSave }) => {
    const Icon = Icons[feed.icon as string] || Icons.Hash;
    const [isProcessing, setIsProcessing] = useState(false);

    const handleToggle = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (isProcessing || !onToggleSave) return;
        setIsProcessing(true);
        await onToggleSave(feed.uri);
        setIsProcessing(false);
    };

    return (
        <div
            data-feed-card
            onClick={onClick}
            className={`relative flex items-center gap-3 p-2.5 rounded-xl border transition-[transform,background-color,border-color] group cursor-pointer active:scale-[0.98] ${isAdded ? 'bg-white/5 border-white/10' : 'bg-black/20 border-white/5 hover:bg-white/10'}`}
        >
            {feed.avatar ? (
                <img src={feed.avatar} alt={feed.name} className={`w-9 h-9 rounded-xl object-cover border flex-shrink-0 ${isAdded ? 'border-blue-500/30' : 'border-white/10'}`} />
            ) : (
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 transition-colors border ${isAdded ? 'bg-blue-500/10 text-blue-400 border-blue-500/20' : 'bg-white/5 text-gray-400 border-white/5 group-hover:text-white'}`}>
                    <Icon size={18} strokeWidth={2} />
                </div>
            )}
            <div className="min-w-0 flex-1">
                <h3 className={`text-[13px] font-bold truncate leading-tight ${isAdded ? 'text-white' : 'text-gray-200'}`}>
                    {feed.name}
                </h3>
                {feed.description && (
                    <p className="text-[10px] text-gray-400 truncate leading-tight mt-0.5">
                        {feed.description}
                    </p>
                )}
                <div className="flex items-center gap-1.5 mt-1 text-[9px] font-medium text-gray-600 uppercase tracking-wide">
                    <span className="min-w-0 truncate text-blue-400">@{feed.creatorHandle || 'System'}</span>
                    {feed.subscribers && (
                        <>
                            <span className="flex-shrink-0 w-0.5 h-0.5 bg-gray-600 rounded-full" />
                            <span className="flex-shrink-0 whitespace-nowrap">{feed.subscribers} likes</span>
                        </>
                    )}
                </div>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
                <button
                    onClick={(e) => { e.stopPropagation(); onInfo?.(feed); }}
                    className="p-2 rounded-lg transition-colors active:scale-95 text-gray-600 hover:text-white hover:bg-white/10"
                    title="Feed Info"
                >
                    <Icons.Info size={18} />
                </button>

                <button
                    onClick={handleToggle}
                    disabled={isProcessing}
                    className={`w-9 h-9 rounded-lg flex items-center justify-center transition-all active:scale-95 border ${isAdded ? 'bg-blue-600 text-white border-blue-500 shadow-lg shadow-blue-900/20' : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white border-white/5'}`}
                >
                    {isProcessing ? (
                        <Icons.Loader2 size={16} className="animate-spin" />
                    ) : (
                        <Icons.Bookmark size={18} filled={isAdded} className={isAdded ? "fill-white" : ""} />
                    )}
                </button>
            </div>
        </div>
    );
};
