import React, { useEffect, useState } from 'react';
import { Icons } from '../constants';
import type { User } from '../types';
import type { SuggestedStarterPack } from '../services/atp';
import { useFollowMutation, useUnfollowMutation, useSuggestedPeopleQuery, useSuggestedStarterPacksQuery } from '../hooks/useQueries';

/*
 * Explore's People section (owner 2026-12-15, design "X1", docs/design/round-12-15/explore-people.png): a 4th icon in
 * the Search header's pill. Accounts Bluesky suggests to me, then starter packs, both Bluesky's own suggestions
 * (`getSuggestedPeople` / `getSuggestedStarterPacks` in services/atp.ts). A person opens their card; a pack opens
 * its people (ListInfoDrawer, with Follow all).
 */

const FIRST_PEOPLE = 5;
const FIRST_PACKS = 4;

const SectionTitle: React.FC<{ title: string; more?: boolean; open: boolean; onToggle: () => void }> = ({ title, more, open, onToggle }) => (
    <div className="flex items-center justify-between px-4 mt-4 mb-1.5">
        <span className="text-[11px] font-black uppercase tracking-widest text-zinc-400">{title}</span>
        {more && <button onClick={onToggle} className="text-[11px] font-bold text-blue-400 active:opacity-60">{open ? 'Show less' : 'See all'}</button>}
    </div>
);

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
    return (
        <div data-suggested-person={user.handle} onClick={onOpen} className="flex items-center gap-3 px-3 py-2.5 cursor-pointer active:bg-white/5">
            <img src={user.avatarUrl} alt="" className="w-[42px] h-[42px] rounded-full object-cover bg-zinc-900 flex-shrink-0" />
            <div className="flex-1 min-w-0">
                <div className="text-[13px] font-bold text-white truncate">{user.displayName || user.handle}</div>
                <div className="text-[11px] text-zinc-500 truncate">@{user.handle}</div>
                {user.description && <div className="text-[11.5px] text-zinc-300 truncate mt-0.5">{user.description.replace(/\s+/g, ' ')}</div>}
            </div>
            <button onClick={toggle} disabled={busy} data-follow
                className={`h-8 rounded-full text-[12px] font-bold flex items-center flex-shrink-0 active:scale-95 ${followUri ? 'px-3 bg-white/10 border border-white/10 text-zinc-300' : 'px-3.5 bg-white text-black'}`}>
                {followUri ? 'Following' : 'Follow'}
            </button>
        </div>
    );
};

const PackCard: React.FC<{ pack: SuggestedStarterPack; onOpen?: () => void }> = ({ pack, onOpen }) => (
    <div data-suggested-pack={pack.name} onClick={onOpen} className="rounded-2xl bg-white/[0.05] border border-white/10 p-3 flex flex-col min-w-0 cursor-pointer active:scale-[0.98] transition-transform">
        <div className="flex -space-x-2 mb-2.5 h-7">
            {pack.faces.map((src, i) => <img key={i} src={src} alt="" className="w-7 h-7 rounded-full object-cover border-2 border-[#111] bg-zinc-900" />)}
        </div>
        <div className="text-[13px] font-bold text-white leading-tight line-clamp-2">{pack.name}</div>
        <div className="text-[10.5px] text-zinc-500 mt-0.5 truncate">by {pack.creatorName}{pack.count ? ` · ${pack.count} people` : ''}</div>
        <div className="flex-1" />
        <div className="mt-2.5 h-7 rounded-full bg-white/10 text-[11px] font-bold text-white flex items-center justify-center gap-1"><Icons.Package size={12} />Open</div>
    </div>
);

const Skeleton = () => (
    <div className="mx-3 rounded-2xl bg-white/[0.04] border border-white/10 divide-y divide-white/5">
        {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-3 py-2.5">
                <div className="w-[42px] h-[42px] rounded-full bg-white/10 animate-pulse" />
                <div className="flex-1 flex flex-col gap-1.5"><div className="h-3 w-28 rounded bg-white/10 animate-pulse" /><div className="h-2.5 w-20 rounded bg-white/5 animate-pulse" /></div>
            </div>
        ))}
    </div>
);

export const ExplorePeople: React.FC<{ enabled: boolean; onUserClick?: (u: User) => void; onOpenPack?: (list: any) => void }> = ({ enabled, onUserClick, onOpenPack }) => {
    const people = useSuggestedPeopleQuery(enabled);
    const packs = useSuggestedStarterPacksQuery(enabled);
    const [allPeople, setAllPeople] = useState(false);
    const [allPacks, setAllPacks] = useState(false);
    const peopleList = people.data ?? [];
    const packList = (packs.data ?? []).filter((p) => p.listUri);
    const shownPeople = allPeople ? peopleList : peopleList.slice(0, FIRST_PEOPLE);
    const shownPacks = allPacks ? packList : packList.slice(0, FIRST_PACKS);
    const failed = people.isError && packs.isError;

    return (
        <div data-explore-people className="pt-[52px] pb-6">
            <section data-suggested-people>
                <SectionTitle title="Suggested accounts" more={peopleList.length > FIRST_PEOPLE} open={allPeople} onToggle={() => setAllPeople((v) => !v)} />
                {people.isPending && enabled ? <Skeleton /> : shownPeople.length > 0 ? (
                    <div className="mx-3 rounded-2xl bg-white/[0.04] border border-white/10 divide-y divide-white/5 overflow-hidden">
                        {shownPeople.map((u) => <PersonRow key={u.id} user={u} onOpen={() => onUserClick?.(u)} />)}
                    </div>
                ) : !people.isPending && <div className="mx-4 text-[12px] text-zinc-500">{people.isError ? "Couldn't load suggestions." : 'No suggestions right now.'}</div>}
            </section>
            {(packs.isPending || packList.length > 0) && (
                <section data-suggested-packs>
                    <SectionTitle title="Starter packs" more={packList.length > FIRST_PACKS} open={allPacks} onToggle={() => setAllPacks((v) => !v)} />
                    {packs.isPending ? (
                        <div className="mx-3 grid grid-cols-2 gap-2">{[0, 1].map((i) => <div key={i} className="h-[132px] rounded-2xl bg-white/[0.05] animate-pulse" />)}</div>
                    ) : (
                        <div className="mx-3 grid grid-cols-2 gap-2">
                            {shownPacks.map((p) => (
                                <PackCard key={p.uri} pack={p} onOpen={() => onOpenPack?.({
                                    id: p.listUri, uri: p.listUri, name: p.name, purpose: 'reference',
                                    count: p.count, creatorHandle: p.creatorHandle, description: p.description,
                                })} />
                            ))}
                        </div>
                    )}
                </section>
            )}
            {failed && (
                <div className="flex justify-center mt-4">
                    <button onClick={() => { people.refetch(); packs.refetch(); }} className="h-8 px-4 rounded-full bg-white/10 text-[12px] font-bold text-white">Try again</button>
                </div>
            )}
        </div>
    );
};
