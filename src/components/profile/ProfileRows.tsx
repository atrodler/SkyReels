/** The rows of the profile's Feeds, Lists and Starter packs tabs. Split from ProfileTab.tsx 2026-12-19, unchanged. */
import { revealRow } from '../../hooks/useTileReveal';
import React from 'react';
import { Icons } from '../../constants';
import { type StarterPackInfo, type LibraryList } from '../../services/atp';
import type { Feed } from '../../types';

/** A feed in the Feeds tab: a tap opens its details (FeedInfoModal: Save, Pin to Home, like, share...). */
export const FeedRow: React.FC<{ feed: Feed; onOpen?: () => void }> = ({ feed, onOpen }) => (
    <button ref={revealRow(`profile:${feed.uri}`)} onClick={onOpen} data-profile-feed={feed.name} className="w-full bg-white/5 border border-white/5 rounded-2xl p-3 flex items-center gap-3 text-left active:scale-[0.98] hover:bg-white/10 transition-all">
        {feed.avatar ? (
            <img src={feed.avatar} className="w-10 h-10 rounded-xl object-cover border border-white/5 flex-shrink-0" alt="" />
        ) : (
            <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-blue-500/10 text-blue-400 border border-blue-500/20 flex-shrink-0">
                <Icons.Hash size={18} strokeWidth={2.5} />
            </div>
        )}
        <div className="flex-1 min-w-0">
            <h3 className="font-bold text-sm truncate text-white">{feed.name}</h3>
            {feed.description && <p className="text-[10.5px] text-gray-500 line-clamp-1">{feed.description}</p>}
        </div>
        <Icons.ChevronRight size={16} className="text-white/30 flex-shrink-0" />
    </button>
);

/** A list in the Lists tab: a tap opens it (ListInfoDrawer: its accounts, Save / Pin or Mute / Block). */
export const ListRow: React.FC<{ list: LibraryList; onOpen?: () => void }> = ({ list, onOpen }) => (
    <button ref={revealRow(`profile:${list.uri}`)} onClick={onOpen} data-profile-list={list.name} className="w-full bg-white/5 border border-white/5 rounded-2xl p-3 flex items-center gap-3 text-left active:scale-[0.98] hover:bg-white/10 transition-all">
        {list.avatar ? (
            <img src={list.avatar} className="w-10 h-10 rounded-xl object-cover flex-shrink-0" alt="" />
        ) : (
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${list.purpose === 'mod' ? 'bg-red-500/10 text-red-400' : 'bg-white/5 text-gray-400'}`}>
                {list.purpose === 'mod' ? <Icons.ShieldAlert size={18} /> : <Icons.List size={18} />}
            </div>
        )}
        <div className="flex-1 min-w-0">
            <h3 className="font-bold text-white text-sm truncate">{list.name}</h3>
            <p className="text-[10.5px] text-gray-500 truncate">{list.purpose === 'mod' ? 'Moderation list' : 'Curated list'} · {list.count} {list.count === 1 ? 'person' : 'people'}{list.description ? ` · ${list.description}` : ''}</p>
        </div>
        <Icons.ChevronRight size={16} className="text-white/30 flex-shrink-0" />
    </button>
);

/** A starter pack in the Starter packs tab, in the Lists tab's row look: people in it and how many
 *  joined Bluesky with it (Bluesky's own counts). */
export const StarterPackRow: React.FC<{ pack: StarterPackInfo; onOpen?: () => void }> = ({ pack, onOpen }) => (
    <button ref={revealRow(`profile:${pack.uri}`)} onClick={onOpen} disabled={!onOpen} data-profile-starter-pack={pack.name} className="w-full bg-white/5 border border-white/5 rounded-2xl p-3 flex items-center gap-3 text-left active:scale-[0.98] hover:bg-white/10 transition-all">
        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 bg-blue-500/15 text-blue-300">
            <Icons.Package size={18} />
        </div>
        <div className="flex-1 min-w-0">
            <h3 className="font-bold text-white text-sm truncate">{pack.name}</h3>
            <p className="text-[10.5px] text-gray-500 truncate">
                {pack.count} {pack.count === 1 ? 'person' : 'people'}
                {pack.joinedAllTime > 0 ? ` · ${pack.joinedAllTime} joined${pack.joinedWeek > 0 ? ` (${pack.joinedWeek} this week)` : ''}` : ''}
                {pack.description ? ` · ${pack.description}` : ''}
            </p>
        </div>
        {onOpen && <Icons.ChevronRight size={16} className="text-white/30 flex-shrink-0" />}
    </button>
);

/*
 * Profile → Replies, design "B · Thread" (owner 2026-12-08, docs/history/design/profile-replies/options-1.png):
 * the post being answered first — its author's photo with a thin line down to the reply, its text in
 * grey (2 lines) and a thumbnail of its photo/video on the right when it has one (▶ on videos, 1/n for
 * several photos); "in X's thread" when that post is itself a reply. Then the reply, with its author's
 * photo, white text, replies and likes. A tap on the reply opens the thread at it (post + comments
 * drawer, the reply highlighted); a tap on the post answered opens that post; a photo opens its card.
 */
