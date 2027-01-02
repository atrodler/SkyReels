import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icons, type IconType } from '../../constants';
import { isSignedOut, searchUsersTypeahead } from '../../services/atp';
import type { Feed, User } from '../../types';
import { avatarOr } from '../../utils/defaultAvatar';
import { readLink } from '../../utils/address';
import { SHORTCUTS } from './shortcuts';

/** The app's places, in the order of the menu, with what else they could be called. */
const PLACES: { id: string; label: string; icon: IconType; also?: string }[] = [
    { id: 'home', label: 'Home', icon: Icons.Home }, { id: 'notifications', label: 'Notifications', icon: Icons.Bell, also: 'alerts bell' },
    { id: 'profile', label: 'My profile', icon: Icons.User, also: 'account me' }, { id: 'messages', label: 'Messages', icon: Icons.MessageCircle, also: 'chat dm' },
    { id: 'myfeeds', label: 'My feeds', icon: Icons.Grid, also: 'manage pinned' }, { id: 'explore', label: 'Explore', icon: Icons.Compass, also: 'discover' },
    { id: 'feeds', label: 'Feeds', icon: Icons.Hash, also: 'discover' }, { id: 'trends', label: 'Trends', icon: Icons.TrendingUp, also: 'trending topics' },
    { id: 'people', label: 'People', icon: Icons.Users, also: 'suggested follow' }, { id: 'search', label: 'Search', icon: Icons.Search },
    { id: 'Saved', label: 'Saved', icon: Icons.Bookmark, also: 'library bookmarks' }, { id: 'Likes', label: 'Likes', icon: Icons.Heart, also: 'library' },
    { id: 'Lists', label: 'Lists', icon: Icons.List, also: 'library starter packs' }, { id: 'History', label: 'History', icon: Icons.History, also: 'library seen' },
    { id: 'new', label: 'New post', icon: Icons.Plus, also: 'write compose create' }, { id: 'settings', label: 'Settings', icon: Icons.Settings, also: 'preferences options' },
    { id: 'accounts', label: 'Accounts', icon: Icons.Users, also: 'switch add account' }, { id: 'help', label: 'Keyboard shortcuts', icon: Icons.CircleHelp, also: 'keys help' },
];
/** The ones there are without an account. */
const PUBLIC = new Set(['home', 'explore', 'feeds', 'trends', 'people', 'search', 'settings', 'help']);
const KEYS = new Map(SHORTCUTS.flatMap((g) => g.rows).map((s) => [s.id, s.keys.split(' ')]));
const plain = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Every word written starts one of its words. */
const matches = (text: string, words: string[]) => { const has = plain(text).split(/[^\p{L}\p{N}]+/u); return words.every((w) => has.some((h) => h.startsWith(w))); };
const WAIT_MS = 160;

interface Row { key: string; title: string; about?: string; picture?: string; square?: boolean; icon?: IconType; keys?: string[]; run: () => void }
const Kbd: React.FC<{ children: string }> = ({ children }) => <kbd aria-hidden="true" className="min-w-[20px] h-5 px-1.5 inline-flex items-center justify-center rounded-md bg-white/10 border border-white/15 text-[11px] font-bold text-white font-sans">{children}</kbd>;

/** Ctrl + K (owner 2026-12-27, idea 6): go anywhere by writing. My feeds, people, the app's places, a pasted Bluesky link, and
 *  at the end the search. The first one is lit: Enter goes to it. */
const GoAnywhere: React.FC<{
    feeds: Feed[];
    onClose: () => void;
    onFeed: (feed: Feed) => void;
    onFollowing: () => void;
    onPerson: (user: User) => void;
    onPlace: (id: string) => void;
    onSearch: (text: string) => void;
    onAddress: (address: { actor: string; rkey?: string }) => void;
}> = (p) => {
    const [text, setText] = useState('');
    const [people, setPeople] = useState<User[]>([]);
    const [at, setAt] = useState(0);
    const input = useRef<HTMLInputElement>(null), list = useRef<HTMLDivElement>(null), found = useRef<HTMLDivElement>(null);
    /** As tall as what was found (owner 2027-01-02); the change is animated. */
    const [height, setHeight] = useState<number>();
    const written = text.trim();

    useEffect(() => {
        if (!written || readLink(written)) { setPeople([]); return; }
        let gone = false;
        const timer = setTimeout(() => { searchUsersTypeahead(written.replace(/^@/, ''), 4).then((found) => { if (!gone) setPeople(found); }).catch(() => {}); }, WAIT_MS);
        return () => { gone = true; clearTimeout(timer); };
    }, [written]);

    const groups = useMemo(() => {
        const words = plain(written).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
        const link = readLink(written);
        if (link) return [{ title: 'Link', rows: [{ key: 'link', icon: Icons.Link, title: link.rkey ? 'Open this post' : 'Open this profile', about: `@${link.actor}`, run: () => p.onAddress(link) }] as Row[] }];
        const feeds: Row[] = [
            ...(!isSignedOut() && matches('Following', words) ? [{ key: 'following', icon: Icons.Users, title: 'Following', about: 'Posts from people you follow', run: p.onFollowing }] : []),
            ...p.feeds.filter((f) => f.name && f.uri?.startsWith('at://') && matches(f.name, words)).map((f) => ({ key: f.uri, picture: f.avatar, square: true, icon: Icons.Hash, title: f.name!, about: f.description?.split('\n')[0] || (f.creatorHandle ? `@${f.creatorHandle.replace(/^@/, '')}` : ''), run: () => p.onFeed(f) })),
        ].slice(0, words.length ? 5 : 6);
        return [
            { title: isSignedOut() ? 'Feeds' : 'My feeds', rows: feeds },
            { title: 'People', rows: people.map((u): Row => ({ key: u.id, picture: avatarOr(u.avatarUrl), title: u.displayName || u.handle, about: u.handle.replace(/^@/, ''), run: () => p.onPerson(u) })) },
            { title: 'Go to', rows: PLACES.filter((x) => (!isSignedOut() || PUBLIC.has(x.id)) && matches(`${x.label} ${x.also ?? ''}`, words)).map((x): Row => ({ key: x.id, icon: x.icon, title: x.label, keys: KEYS.get(x.id), run: () => p.onPlace(x.id) })) },
            { title: '', rows: written ? [{ key: 'search', icon: Icons.Search, title: `Search “${written}” in Bluesky`, run: () => p.onSearch(written) }] as Row[] : [] },
        ].filter((g) => g.rows.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [written, people, p.feeds]);
    const rows = groups.flatMap((g) => g.rows);
    useLayoutEffect(() => setHeight(found.current?.offsetHeight), [groups]);
    const lit = Math.min(at, rows.length - 1);
    useEffect(() => setAt(0), [written]);
    useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }); }, [lit]);

    const now = useRef({ rows, lit, close: p.onClose });
    now.current = { rows, lit, close: p.onClose };
    useEffect(() => {
        const before = document.activeElement as HTMLElement | null;
        input.current?.focus();
        const onKey = (e: KeyboardEvent) => {
            const { rows, lit, close } = now.current;
            if (e.key === 'Escape') close();
            else if (e.key === 'ArrowDown') setAt((lit + 1) % rows.length);
            else if (e.key === 'ArrowUp') setAt((lit + rows.length - 1) % rows.length);
            else if (e.key === 'Enter' && !e.isComposing) { close(); rows[lit]?.run(); }
            else if (e.key !== 'Tab') { e.stopPropagation(); return; }
            e.preventDefault(); e.stopImmediatePropagation();
        };
        window.addEventListener('keydown', onKey, true);
        return () => { window.removeEventListener('keydown', onKey, true); if (document.activeElement === document.body) before?.focus?.(); };
    }, []);

    return (
        <div className="absolute inset-0 z-[410] flex justify-center items-center p-6 bg-black/50 animate-fade-in" onClick={p.onClose}>
            {/* The room of the tallest one, in the middle of the window: the box hangs from its top, so the field never moves. */}
            <div className="w-full max-w-[600px] h-[min(680px,100%)]">
            <div role="dialog" aria-modal="true" aria-label="Go anywhere" data-go-anywhere onClick={(e) => e.stopPropagation()}
                className="w-full max-h-full flex flex-col rounded-[26px] overflow-hidden bg-[#0d0d0f]/95 border border-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.65)] text-white">
                <label className="flex items-center gap-3 h-[62px] px-5 flex-shrink-0 border-b border-white/10">
                    <Icons.Search size={20} className="flex-shrink-0" />
                    <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="Go to a feed, a person or a section" aria-label="Go to" role="combobox" aria-expanded="true" aria-controls="go-list" aria-activedescendant={rows[lit] ? `go-${lit}` : undefined}
                        autoComplete="off" spellCheck={false} className="flex-1 min-w-0 bg-transparent outline-none text-[18px] font-semibold placeholder:text-zinc-500 placeholder:font-medium" />
                    <Kbd>Esc</Kbd>
                </label>
                <div ref={list} id="go-list" role="listbox" aria-label="Places" style={{ height }} className="min-h-0 overflow-y-auto no-scrollbar transition-[height] duration-200 ease-out motion-reduce:transition-none">
                    <div ref={found} className="px-2 pt-1 pb-2.5">
                    {groups.map((g) => (
                        <div key={g.title} role="group" aria-label={g.title || 'Search'} className={g.title ? '' : 'border-t border-white/10 mt-2 pt-1.5'}>
                            {g.title && <div className="text-[10px] font-black uppercase tracking-[0.15em] text-zinc-400 px-3.5 pt-3 pb-1.5">{g.title}</div>}
                            {g.rows.map((r) => {
                                const i = rows.indexOf(r);
                                return (
                                    <div key={r.key} id={`go-${i}`} role="option" aria-selected={i === lit} data-go={r.key} onClick={() => { p.onClose(); r.run(); }} onPointerMove={() => { if (i !== at) setAt(i); }}
                                        className={`flex items-center gap-3 min-h-[46px] px-3.5 py-1.5 rounded-[14px] cursor-pointer ${i === lit ? 'bg-white/[0.12]' : ''}`}>
                                        {r.picture ? <img src={r.picture} alt="" className={`w-8 h-8 object-cover bg-zinc-800 flex-shrink-0 ${r.square ? 'rounded-[10px]' : 'rounded-full'}`} />
                                            : r.icon && <span className="w-8 flex-shrink-0 flex justify-center text-zinc-300"><r.icon size={18} /></span>}
                                        <span className="flex-1 min-w-0"><span className="block truncate text-[14px] font-bold">{r.title}</span>{r.about && <span className="block truncate text-[11.5px] text-zinc-400 mt-px">{r.about}</span>}</span>
                                        {i === lit ? <Kbd>↵</Kbd> : r.keys && <span className="flex gap-1">{r.keys.map((k) => <Kbd key={k}>{k.toUpperCase()}</Kbd>)}</span>}
                                    </div>
                                );
                            })}
                        </div>
                    ))}
                    </div>
                </div>
            </div>
            </div>
        </div>
    );
};
export default GoAnywhere;
