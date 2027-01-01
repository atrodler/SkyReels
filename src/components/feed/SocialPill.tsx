import React from 'react';
import { User } from '../../types';
import { Icons } from '../../constants';
import type { AiSign } from '../../services/aiMarks';
import type { PostSocial } from '../../services/atp';
import { compactNumber } from '../../services/mappers';

export const firstName = (u: User) => (u.displayName || '').trim().split(/\s+/)[0] || u.handle.split('.')[0];
/** "A", "A and B", "A, B and 3 others you follow". */
const namesLine = (people: User[], count: number) => {
    const [a, b] = people;
    const others = count - (b ? 2 : 1);
    if (!b || count <= 1) return <><b className="font-bold">{firstName(a)}</b>{others > 0 ? ` and ${others} ${others === 1 ? 'other' : 'others'} you follow` : ''}</>;
    if (others <= 0) return <><b className="font-bold">{firstName(a)}</b> and <b className="font-bold">{firstName(b)}</b></>;
    return <><b className="font-bold">{firstName(a)}</b>, <b className="font-bold">{firstName(b)}</b> and {others} {others === 1 ? 'other' : 'others'} you follow</>;
};

/** Under a post: who of my follows liked it → who of my follows follow its author → the author's followers. A tap
 *  opens those people (or the Followers drawer). Under a profile's bio too (`place`), over its cover on a dark tint. */
export const SocialPill: React.FC<{ social: PostSocial; interactive: boolean; onOpen: () => void; place?: 'profile' | 'cover' }> = ({ social, interactive, onOpen, place }) => {
    const faces = social.kind === 'followers' ? [] : social.people.slice(0, 3);
    return (
        <button
            type="button"
            data-social-pill={social.kind}
            onClick={(e) => { e.stopPropagation(); onOpen(); }}
            className={`${place ? '-mt-0.5 self-start' : 'mt-2'} inline-flex min-w-0 max-w-full items-center gap-1.5 h-[22px] ${faces.length ? 'pl-1' : 'pl-2'} pr-2.5 rounded-full ${place === 'cover' ? 'bg-black/35 border-white/15' : 'bg-white/5 border-white/5'} backdrop-blur-md border text-[10px] font-medium text-white active:scale-95 transition-transform ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
        >
            {faces.length > 0 ? (
                <span className="flex -space-x-1.5 shrink-0">
                    {faces.map((u) => <img key={u.id} src={u.avatarUrl} alt="" className="w-4 h-4 rounded-full object-cover border border-black/60 bg-zinc-800" />)}
                </span>
            ) : <Icons.Users size={10} className="shrink-0" />}
            <span className="truncate">
                {social.kind !== 'followers' ? <>{social.kind === 'liked' ? 'Liked' : 'Followed'} by {namesLine(social.people, social.count)}</>
                    : <>{social.following ? 'You follow · ' : ''}<b className="font-bold">{social.count.toLocaleString('en-US')}</b> {social.count === 1 ? 'follower' : 'followers'}</>}
            </span>
        </button>
    );
};

/** My post's views, beside the social pill (owner 2026-12-26, design "B"). A tap says what the number is (ViewsDrawer). */
export const ViewsPill: React.FC<{ count: number; interactive: boolean; onOpen: () => void }> = ({ count, interactive, onOpen }) => (
    <button
        type="button"
        data-views-pill
        onClick={(e) => { e.stopPropagation(); onOpen(); }}
        className={`mt-2 inline-flex shrink-0 items-center gap-1.5 h-[22px] pl-2 pr-2.5 rounded-full bg-white/5 backdrop-blur-md border border-white/5 text-[10px] font-medium text-white whitespace-nowrap active:scale-95 transition-transform ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
    >
        <Icons.Eye size={11} className="shrink-0" />
        <span><b className="font-bold">{compactNumber(count)}</b> {count === 1 ? 'view' : 'views'}</span>
    </button>
);

/** "AI", beside the social pill (owner 2027-01-01): a shield, its file's signed mark says so; a person, its author does.
 *  The same colour in both. A tap says why (AiDrawer). */
export const AiPill: React.FC<{ sign: AiSign; interactive: boolean; onOpen: () => void }> = ({ sign, interactive, onOpen }) => {
    const Icon = sign.by === 'mark' ? Icons.ShieldCheck : Icons.User;
    return (
        <button
            type="button"
            data-ai-pill={sign.by}
            aria-label={sign.by === 'mark' ? 'Made with AI: proved by the file' : 'Made with AI: the author says so'}
            onClick={(e) => { e.stopPropagation(); onOpen(); }}
            className={`mt-2 inline-flex shrink-0 items-center gap-1 h-[22px] pl-2 pr-2.5 rounded-full bg-violet-500/30 backdrop-blur-md border border-violet-300/40 text-[10px] font-black text-violet-50 whitespace-nowrap active:scale-95 transition-transform ${interactive ? 'pointer-events-auto' : 'pointer-events-none'}`}
        >
            <Icon size={11} strokeWidth={2.5} className="shrink-0" />
            <span>AI</span>
        </button>
    );
};
