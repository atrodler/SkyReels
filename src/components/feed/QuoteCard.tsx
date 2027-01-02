import React from 'react';
import { Icons } from '../../constants';
import { Post, QuoteTarget } from '../../types';
import { useProfileQuery } from '../../hooks/useQueries';

// The quote design "Q1" (owner 2026-12-16, docs/history/design/quotes/batch-2.png, docs/specs/feed.md "Quotes"):
// under the quoter's name a glass card with what the quoted post says (never its @handle again: the arrow
// line above already names it), its picture when it isn't the big one, and a ">" when it opens.

const GLASS = 'bg-white/10 backdrop-blur-md border border-white/[0.12]';
const short = (handle?: string) => (handle ?? '').split('.')[0];

/** "↩ Replying to @x": the quoted post answers someone. Only the account's id is in the post, so the
 *  handle is looked up (while the post is on screen). */
const ReplyingTo: React.FC<{ did: string; live: boolean }> = ({ did, live }) => {
    const { data } = useProfileQuery(live ? did : '');
    return <><Icons.Reply size={11} className="stroke-[2.4]" />{data?.handle ? `Replying to @${short(data.handle)}` : 'Replying to a post'}</>;
};

/** The card of a quoted post. */
export const QuoteCard: React.FC<{ quoted: Post; thumb: boolean; live: boolean; interactive: boolean; onOpen: () => void }> = ({ quoted, thumb, live, interactive, onOpen }) => {
    const top = quoted.quotedPost
        ? <><Icons.Quote size={10} className="stroke-[2.4]" />Quoting @{short(quoted.quotedPost.author?.handle)}</>
        : quoted.replyToDid ? <ReplyingTo did={quoted.replyToDid} live={live} /> : null;
    const pic = thumb ? (quoted.thumbUrl || quoted.imageUrl) : '';
    return (
        <div data-quote-card="" role="button" aria-label="Open quoted post" onClick={(e) => { e.stopPropagation(); onOpen(); }}
            className={`${GLASS} rounded-[14px] px-2.5 py-[9px] flex items-center gap-[9px] w-[92%] mb-2 cursor-pointer active:scale-[0.98] transition-transform ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}>
            {pic && (
                <span className="relative w-11 h-11 rounded-lg flex-shrink-0 bg-black bg-cover bg-center" style={{ backgroundImage: `url("${pic}")` }}>
                    {quoted.videoUrl && <span className="absolute left-1 bottom-1 w-4 h-4 rounded-full bg-black/55 flex items-center justify-center"><Icons.Play size={8} filled /></span>}
                </span>
            )}
            <div className="flex-1 min-w-0">
                {top && <div data-quote-top="" className="text-[9.5px] font-bold text-white/55 mb-0.5 flex items-center gap-1 truncate">{top}</div>}
                <div className="text-[11.5px] leading-[1.4] text-white/85 line-clamp-2 break-words">{quoted.text?.trim() || 'Open original post'}</div>
            </div>
            <Icons.ChevronRight size={14} className="text-white/45 flex-shrink-0" />
        </div>
    );
};

/** A quote of something that isn't a post we can show: a gone post (thin, not tappable), or a feed,
 *  list or starter pack. */
export const QuoteTargetCard: React.FC<{ target: QuoteTarget; interactive: boolean; onOpen?: () => void }> = ({ target, interactive, onOpen }) => {
    if (target.kind === 'gone') {
        const { Icon, label } = target.reason === 'blocked' ? { Icon: Icons.Ban, label: 'Post from a blocked account' }
            : target.reason === 'detached' ? { Icon: Icons.Link, label: 'Removed by its author' }
            : target.reason === 'signed-in-only' ? { Icon: Icons.Lock, label: 'Only for people signed in' }
            : { Icon: Icons.Trash2, label: 'Deleted post' };
        return (
            <div data-quote-gone={target.reason} className={`${GLASS} rounded-full h-7 pl-2.5 pr-3 inline-flex items-center gap-1.5 mb-2 text-[11px] font-semibold text-white/60`}>
                <Icon size={12} className="stroke-[2.4]" />{label}
            </div>
        );
    }
    const what = target.kind === 'feed' ? 'Feed' : target.kind === 'list' ? 'List' : 'Starter pack';
    const KindIcon = target.kind === 'feed' ? Icons.Hash : target.kind === 'list' ? Icons.List : Icons.Users;
    const sub = [target.by ? `${what} by @${short(target.by)}` : what, target.likes ? `${target.likes >= 1000 ? `${(target.likes / 1000).toFixed(1).replace(/\.0$/, '')}k` : target.likes} likes` : ''].filter(Boolean).join(' · ');
    return (
        <div data-quote-target={target.kind} role={onOpen ? 'button' : undefined} onClick={onOpen ? (e) => { e.stopPropagation(); onOpen(); } : undefined}
            className={`${GLASS} rounded-[14px] px-2.5 py-[9px] flex items-center gap-[9px] w-[92%] mb-2 ${onOpen ? 'cursor-pointer active:scale-[0.98] transition-transform' : ''} ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}>
            {target.avatar
                ? <img src={target.avatar} alt="" className="w-11 h-11 rounded-[10px] object-cover flex-shrink-0 bg-black" />
                : <span className="w-11 h-11 rounded-[10px] flex-shrink-0 bg-gradient-to-br from-green-500 to-sky-500 flex items-center justify-center text-white/80"><KindIcon size={18} /></span>}
            <div className="flex-1 min-w-0">
                <div className="text-[9.5px] font-bold text-white/55 mb-0.5 truncate">{sub}</div>
                <div className="text-[11.5px] leading-[1.4] text-white/85 line-clamp-2 break-words">{target.name}</div>
            </div>
            {onOpen && <Icons.ChevronRight size={14} className="text-white/45 flex-shrink-0" />}
        </div>
    );
};

/** A small round button under the name: "Open original post ›", "Reply in @x's thread ›". */
export const QuoteChip: React.FC<{ avatar?: string; icon?: React.ReactNode; label: string; interactive: boolean; onOpen: () => void; testId: string }> = ({ avatar, icon, label, interactive, onOpen, testId }) => (
    <div data-quote-chip={testId} role="button" onClick={(e) => { e.stopPropagation(); onOpen(); }}
        className={`${GLASS} rounded-full h-7 ${avatar ? 'pl-1' : 'pl-2'} pr-1.5 inline-flex items-center gap-1.5 mb-2 text-[11px] font-bold text-white/85 cursor-pointer active:scale-[0.97] transition-transform ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}>
        {avatar ? <img src={avatar} alt="" className="w-5 h-5 rounded-full object-cover" /> : icon}
        {label}
        <Icons.ChevronRight size={13} className="text-white/50" />
    </div>
);
