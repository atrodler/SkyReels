import React, { useEffect, useState } from 'react';
import { followLabel } from '../../utils/followLabel';
import { useDesktop } from '../../utils/desktop';
import { SplitColumns } from '../desktop/Columns';
import { Icons } from '../../constants';
import type { User } from '../../types';
import type { SuggestedStarterPack, LibraryList } from '../../services/atp';
import { useFollowMutation, useUnfollowMutation, useSuggestedPeopleQuery, useSuggestedStarterPacksQuery } from '../../hooks/useQueries';

/*
 * Explore's People section (owner 2026-12-15, design "X1"; look "V1-A" since 2026-12-16, docs/history/design/explore-people/): a 4th icon in
 * the Search header's pill. Accounts Bluesky suggests to me, then starter packs, both Bluesky's own suggestions
 * (`getSuggestedPeople` / `getSuggestedStarterPacks` in services/atp.ts). A person opens their card; a pack opens
 * its people (ListInfoDrawer, with Follow all).
 */

const FIRST_PEOPLE = 5;
const FIRST_PACKS = 4;
/** A big screen has room for more. */
const FIRST_PEOPLE_WIDE = 16;
const FIRST_PACKS_WIDE = 10;

const SectionTitle: React.FC<{ title: string; icon: React.ReactNode; more?: boolean; open: boolean; onToggle: () => void }> = ({ title, icon, more, open, onToggle }) => (
    <div className="flex items-center justify-between px-4 mt-4 mb-2">
        <span className="flex items-center gap-[7px] text-[13px] font-extrabold text-white">{icon}{title}</span>
        {more && <button onClick={onToggle} className="text-[11px] font-bold text-blue-400 active:opacity-60">{open ? 'Show less' : 'See all'}</button>}
    </div>
);

/** One rounded glass box per person (design "V1-A", owner 2026-12-16, docs/history/design/explore-people/options-2.png). */
const BOX = 'rounded-[18px] border border-white/[0.08] bg-white/[0.04]';

/** "Followed by X and N more" (people I follow who follow them, Bluesky's `viewer.knownFollowers`), or
 *  "Follows you"; nothing when Bluesky sends neither. */
const WhyLine: React.FC<{ user: User }> = ({ user }) => {
    const known = user.viewer?.knownFollowers;
    const people = (known?.followers ?? []).filter((f) => f?.did);
    if (known && (known.count ?? 0) > 0 && people.length) {
        const first = people[0];
        return (
            <div data-known-followers className="flex items-center gap-[5px] mt-[3px] min-w-0">
                <span className="flex flex-shrink-0">
                    {people.slice(0, 3).map((f, i) => f.avatar
                        ? <img key={f.did} src={f.avatar} alt="" className={`w-3.5 h-3.5 rounded-full object-cover border-[1.5px] border-[#0b0b0d] bg-zinc-800 ${i ? '-ml-[5px]' : ''}`} />
                        : <span key={f.did} className={`w-3.5 h-3.5 rounded-full border-[1.5px] border-[#0b0b0d] bg-zinc-700 ${i ? '-ml-[5px]' : ''}`} />)}
                </span>
                <span className="text-[10px] text-zinc-400 truncate">
                    Followed by <b className="text-zinc-300 font-bold">{first.displayName || first.handle}</b>{known.count! > 1 ? ` and ${known.count! - 1} more` : ''}
                </span>
            </div>
        );
    }
    if (user.viewer?.followedBy) {
        return <div className="mt-[3px]"><span data-follows-you className="text-[9.5px] font-bold text-zinc-300 bg-white/[0.08] rounded-md px-1.5 py-0.5">Follows you</span></div>;
    }
    return null;
};

const PersonRow: React.FC<{ user: User; onOpen: () => void }> = ({ user, onOpen }) => {
    const [followUri, setFollowUri] = useState(user.viewer?.following);
    const [busy, setBusy] = useState(false);
    const follow = useFollowMutation();
    const unfollow = useUnfollowMutation();
    useEffect(() => setFollowUri(user.viewer?.following), [user.viewer?.following]);
    const toggle = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (busy) return;
        setBusy(true);
        try {
            if (followUri) { await unfollow.mutateAsync(followUri); setFollowUri(undefined); }
            else { const res = await follow.mutateAsync(user.id); setFollowUri(res?.uri || 'pending'); }
        } catch (err) { console.error('Follow error', err); }
        finally { setBusy(false); }
    };
    const bio = user.description?.replace(/\s+/g, ' ').trim();
    return (
        <div data-suggested-person={user.handle} onClick={onOpen} className={`flex gap-2.5 px-2.5 py-[9px] cursor-pointer active:bg-white/[0.07] transition-colors ${BOX}`}>
            <img src={user.avatarUrl} alt="" className="w-10 h-10 rounded-full object-cover bg-zinc-900 flex-shrink-0" />
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0 leading-tight">
                        <div className="text-[13px] font-extrabold text-white truncate">{user.displayName || user.handle}</div>
                        <div className="text-[10.5px] font-semibold text-blue-400 truncate">@{user.handle}</div>
                    </div>
                    <button onClick={toggle} disabled={busy} data-follow
                        className={`h-7 rounded-full text-[12px] font-extrabold flex items-center flex-shrink-0 active:scale-95 transition-transform ${followUri ? 'px-3 bg-white/10 border border-white/10 text-zinc-300' : 'px-3.5 bg-white text-black'}`}>
                        {followLabel(!!followUri, user)}
                    </button>
                </div>
                {bio && <div className="text-[11.5px] text-zinc-300 leading-[1.35] mt-[3px] line-clamp-2 break-words">{bio}</div>}
                <WhyLine user={user} />
            </div>
        </div>
    );
};

/** A starter pack: a cover made of its people's faces over their own colours, blurred; how many people and
 *  how many joined this week; who made it. */
const PackCard: React.FC<{ pack: SuggestedStarterPack; onOpen?: () => void }> = ({ pack, onOpen }) => (
    <div data-suggested-pack={pack.name} onClick={onOpen} className={`p-1.5 min-w-0 cursor-pointer active:scale-[0.98] transition-transform ${BOX}`}>
        <div className="relative h-[78px] rounded-[14px] overflow-hidden bg-zinc-900">
            {pack.faces[0] && <img src={pack.faces[0]} alt="" className="absolute -inset-[20%] w-[140%] h-[140%] max-w-none object-cover blur-[18px] saturate-150 opacity-75" />}
            <div className="absolute inset-0 flex items-center justify-center">
                {pack.faces.length ? pack.faces.map((src, i) => (
                    <img key={i} src={src} alt="" className={`w-[33px] h-[33px] rounded-full object-cover border-2 border-black/35 bg-zinc-800 ${i ? '-ml-[9px]' : ''}`} />
                )) : <Icons.Package size={22} className="text-zinc-500" />}
            </div>
        </div>
        <div className="px-1 pt-[7px] pb-1">
            <div className="text-[13px] font-extrabold text-white truncate">{pack.name}</div>
            <div className="text-[10.5px] text-zinc-400 mt-0.5">
                {pack.count} {pack.count === 1 ? 'person' : 'people'}{pack.joinedWeek > 0 && <> · <span className="text-green-300">+{pack.joinedWeek} this week</span></>}
            </div>
            <div className="text-[10px] text-zinc-500 mt-px truncate">by {pack.creatorName}</div>
        </div>
    </div>
);

const Skeleton = () => (
    <div className="mx-2 flex flex-col gap-1.5">
        {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className={`flex items-center gap-2.5 px-2.5 py-[9px] ${BOX}`}>
                <div className="w-10 h-10 rounded-full bg-white/10 animate-pulse" />
                <div className="flex-1 flex flex-col gap-1.5"><div className="h-3 w-28 rounded bg-white/10 animate-pulse" /><div className="h-2.5 w-20 rounded bg-white/5 animate-pulse" /></div>
            </div>
        ))}
    </div>
);

export const ExplorePeople: React.FC<{ enabled: boolean; onUserClick?: (u: User) => void; onOpenPack?: (list: LibraryList) => void }> = ({ enabled, onUserClick, onOpenPack }) => {
    const desktop = useDesktop();
    const firstPeople = desktop ? FIRST_PEOPLE_WIDE : FIRST_PEOPLE, firstPacks = desktop ? FIRST_PACKS_WIDE : FIRST_PACKS;
    const people = useSuggestedPeopleQuery(enabled);
    const packs = useSuggestedStarterPacksQuery(enabled);
    const [allPeople, setAllPeople] = useState(false);
    const [allPacks, setAllPacks] = useState(false);
    const peopleList = people.data ?? [];
    const packList = (packs.data ?? []).filter((p) => p.listUri);
    const shownPeople = allPeople ? peopleList : peopleList.slice(0, firstPeople);
    const shownPacks = allPacks ? packList : packList.slice(0, firstPacks);
    const failed = people.isError && packs.isError;

    const accounts = (
            <section data-suggested-people>
                <SectionTitle title="Suggested accounts" icon={<Icons.Users size={14} />} more={peopleList.length > firstPeople} open={allPeople} onToggle={() => setAllPeople((v) => !v)} />
                {people.isPending && enabled ? <Skeleton /> : shownPeople.length > 0 ? (
                    <div className="mx-2 flex flex-col gap-1.5 desk:grid desk:grid-cols-[repeat(auto-fill,minmax(320px,1fr))] desk:gap-2">
                        {shownPeople.map((u) => <PersonRow key={u.id} user={u} onOpen={() => onUserClick?.(u)} />)}
                    </div>
                ) : !people.isPending && <div className="mx-4 text-[12px] text-zinc-500">{people.isError ? "Couldn't load suggestions." : 'No suggestions right now.'}</div>}
            </section>
    );
    const starterPacks = (packs.isPending || packList.length > 0) && (
                <section data-suggested-packs>
                    <SectionTitle title="Starter packs" icon={<Icons.Package size={14} />} more={packList.length > firstPacks} open={allPacks} onToggle={() => setAllPacks((v) => !v)} />
                    {packs.isPending ? (
                        <div className="mx-2 grid grid-cols-2 gap-2">{[0, 1].map((i) => <div key={i} className={`h-[140px] animate-pulse ${BOX}`} />)}</div>
                    ) : (
                        <div className="mx-2 grid grid-cols-2 desk:grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
                            {shownPacks.map((p) => (
                                <PackCard key={p.uri} pack={p} onOpen={() => onOpenPack?.({
                                    id: p.listUri, uri: p.listUri!, name: p.name, purpose: 'reference',
                                    count: p.count, creatorHandle: p.creatorHandle, description: p.description,
                                })} />
                            ))}
                        </div>
                    )}
                </section>
    );
    return (
        <div data-explore-people className="pt-[52px] pb-6">
            {/* A big screen: the accounts on the left, the starter packs on the right (owner 2026-12-25). */}
            {desktop && starterPacks
                ? <SplitColumns id="people" label="Resize the starter packs" sized="second" initial={400} min={300} rest={300} stack first={accounts} second={starterPacks} />
                : <>{accounts}{starterPacks}</>}
            {failed && (
                <div className="flex justify-center mt-4">
                    <button onClick={() => { people.refetch(); packs.refetch(); }} className="h-8 px-4 rounded-full bg-white/10 text-[12px] font-bold text-white">Try again</button>
                </div>
            )}
        </div>
    );
};
