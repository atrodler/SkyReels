import { SheetGrip } from '../shared/SheetGrip';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useExpandableSheet, SHEET_FULL_HEIGHT } from '../../hooks/useExpandableSheet';
import { Icons, type IconType } from '../../constants';
import { useProfileLinks } from '../../hooks/useProfileLinks';
import { useProfileQuery } from '../../hooks/useQueries';
import { isPaymentLink, linkLabel, linkShortUrl } from '../../utils/profileLinks';
import { LinkIcon } from './ProfileLinkParts';

import { User } from '../../types';

interface LinksDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    user?: User | null;
    /** A mention: open that account inside SkyReels. */
    onHandleClick?: (handle: string) => void;
    /** A hashtag: search it inside SkyReels. */
    onTagClick?: (tag: string) => void;
}

const LinksDrawer: React.FC<LinksDrawerProps> = ({ isOpen, onClose, user, onHandleClick, onTagClick }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const drawerRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) {
            setIsRendered(true);
        } else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    // Owner 2026-12-16: its top stretches it to the full height; full, a drag down shrinks it back, then closes it.
    const expanded = useExpandableSheet(drawerRef, listRef, isRendered, onClose);

    // The profile links come with the full profile (the page already read it: the same query).
    const { data: full } = useProfileQuery(isRendered && !user?.profileLinks ? user?.handle || user?.id || '' : '');
    const gathered = useProfileLinks(user && !user.profileLinks && full?.profileLinks ? { ...user, profileLinks: full.profileLinks } : user);
    type Row = { key: string; title: string; detail: string; icon: IconType; color: string; badge: string; href?: string; open?: () => void };
    // The badge says what kind of thing it is (owner 2026-12-16: "From a post" only repeated the section's title).
    const linkRow = (l: { url: string; fromPost: boolean }): Row => {
        const clean = l.url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
        return {
            key: `l-${l.url}`, title: clean.split('/')[0], detail: clean, icon: l.fromPost ? Icons.Newspaper : Icons.Link,
            color: l.fromPost ? 'text-sky-400 bg-sky-500/10 border-sky-500/20' : 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
            badge: 'Link',
            href: /^https?:\/\//i.test(l.url) ? l.url : `https://${l.url}`,
        };
    };
    const emailRow = (e: { address: string }): Row => ({
        key: `e-${e.address}`, title: e.address.split('@')[1] || e.address, detail: e.address, icon: Icons.Mail,
        color: 'text-rose-400 bg-rose-500/10 border-rose-500/20', badge: 'Email', href: `mailto:${e.address}`,
    });
    // Mentions and hashtags open inside SkyReels (owner 2026-12-14): the account's card, the hashtag's search.
    const mentionRow = ({ handle: h }: { handle: string }): Row => ({
        key: `m-${h}`, title: h, detail: `@${h}`, icon: Icons.AtSign, color: 'text-blue-400 bg-blue-500/10 border-blue-500/20', badge: 'Mention',
        open: () => onHandleClick?.(h),
    });
    const tagRow = ({ tag: t }: { tag: string }): Row => ({
        key: `t-${t}`, title: `#${t}`, detail: 'Search posts with this hashtag', icon: Icons.Hash, color: 'text-violet-400 bg-violet-500/10 border-violet-500/20', badge: 'Hashtag',
        open: () => onTagClick?.(`#${t}`),
    });
    // Design "C" (owner 2026-12-20, docs/history/design/profile-links/options-1.png): the profile links first; then what is in
    // the description (its links, emails, mentions and hashtags; amber, no longer called "pinned"); then the links, emails,
    // mentions and hashtags of the latest posts (owner 2026-12-16).
    const pinned: Row[] = useMemo(() => [
        ...gathered.links.filter((l) => !l.fromPost).map(linkRow),
        ...gathered.emails.filter((e) => !e.fromPost).map(emailRow),
        ...gathered.mentions.filter((m) => !m.fromPost).map(mentionRow),
        ...gathered.tags.filter((t) => !t.fromPost).map(tagRow),
    ], [gathered, onHandleClick, onTagClick]);
    const fromPosts: Row[] = useMemo(() => [
        ...gathered.links.filter((l) => l.fromPost).map(linkRow),
        ...gathered.emails.filter((e) => e.fromPost).map(emailRow),
        ...gathered.mentions.filter((m) => m.fromPost).map(mentionRow),
        ...gathered.tags.filter((t) => t.fromPost).map(tagRow),
    ], [gathered, onHandleClick, onTagClick]);

    // Found automatically (no title): one line each, half a profile link's height (owner 2026-12-20) — the icon, the
    // address / @handle / #tag, what it is, and "open" on the right.
    const rowView = (row: Row, isPinned: boolean) => {
        const inner = (
            <>
                <div className={`w-[22px] h-[22px] rounded-md flex items-center justify-center border shrink-0 ${row.color}`}>
                    <row.icon size={12} />
                </div>
                <span className="min-w-0 truncate text-[12.5px] font-semibold text-white">{row.badge === 'Hashtag' ? row.title : row.detail}</span>
                <span className="text-[8px] uppercase tracking-wider bg-white/10 px-1.5 py-0.5 rounded text-gray-300 border border-white/5 font-bold shrink-0">{row.badge}</span>
                <span className="flex-1" />
                <span className="w-5 flex items-center justify-center text-gray-500 group-hover:text-white transition-colors shrink-0">
                    {row.href ? <Icons.ExternalLink size={12} /> : <Icons.ChevronRight size={14} />}
                </span>
            </>
        );
        const cls = `w-full h-[34px] flex items-center gap-2 px-2 rounded-[10px] border transition-all active:scale-[0.98] group ${isPinned ? 'bg-amber-400/[0.09] border-amber-300/25 hover:bg-amber-400/[0.14]' : 'bg-white/5 border-white/5 hover:bg-white/10'}`;
        return row.href
            ? <a key={row.key} data-profile-link={row.badge} data-pinned-link={isPinned || undefined} href={row.href} {...(row.href.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })} className={cls}>{inner}</a>
            : <button key={row.key} type="button" data-profile-link={row.badge} data-pinned-link={isPinned || undefined} onClick={row.open} className={cls}>{inner}</button>;
    };
    const sectionTitle = (label: string, n: number, color: string, attr: string) => (
        <div {...{ [attr]: true }} className={`flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest mb-2 ${color}`}>
            {label}<span className="ml-1 text-zinc-600">{n}</span>
        </div>
    );
    // A profile link (the official ones, owner 2026-12-20: all green): its site's icon, its title and address.
    const profileRow = (l: (typeof gathered.profile)[number]) => {
        const pay = isPaymentLink(l.url);
        return (
            <a key={l.uri} data-profile-link="Profile" data-payment-link={pay || undefined} href={l.url} target="_blank" rel="noopener noreferrer"
                className="w-full flex items-center gap-3 p-2.5 rounded-xl border transition-all active:scale-95 group bg-emerald-500/10 border-emerald-400/30 hover:bg-emerald-500/15">
                <LinkIcon link={l} size={40} className="rounded-[10px]" />
                <div className="flex-1 min-w-0 text-left">
                    <h4 className="font-bold text-[13px] tracking-tight truncate mb-0.5 text-emerald-300">{linkLabel(l)}</h4>
                    <p className="text-[11px] text-gray-500 truncate font-mono">{linkShortUrl(l.url)}</p>
                </div>
                <div className="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-gray-500 group-hover:text-white transition-colors shrink-0"><Icons.ExternalLink size={12} /></div>
            </a>
        );
    };
    const profile = gathered.profile;

    if (!isRendered) return null;

    return (
        <div className="sheet-place absolute inset-0 z-[940] flex items-end justify-center pointer-events-none">
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />
            <div
                ref={drawerRef}
                data-keeps-tab
                data-links-drawer
                data-expanded={expanded || undefined}
                style={expanded ? { height: SHEET_FULL_HEIGHT } : undefined}
                className={`sheet w-full md:max-w-md flex flex-col bg-[#121212]/80 backdrop-blur-xl border-t border-white/10 rounded-t-[30px] px-6 pb-[max(40px,calc(16px+var(--sab)))] desk:pb-4 pointer-events-auto transform transition-transform duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] shadow-2xl ${isAnimating ? 'translate-y-0' : 'translate-y-full'}`}
            >
                {/* The top: dragging it up stretches the sheet, down shrinks or closes it. A thin top with the handle close
                    to the edge, as the Share drawer (owner 2026-12-20), so the list gets the room. */}
                <div data-sheet-top className="shrink-0 pt-3 pb-3 -mx-6 px-6 cursor-grab">
                    <SheetGrip from={12} space={4} />
                </div>
                {profile.length + pinned.length + fromPosts.length === 0 ? (
                    <div className="py-10 text-center text-gray-500 font-bold uppercase tracking-widest text-xs">No links or mentions</div>
                ) : (
                    <div ref={listRef} data-profile-links className={`min-h-0 overflow-y-auto no-scrollbar ${expanded ? 'flex-1' : 'max-h-[60dvh]'}`}>
                        {profile.length > 0 && (<>
                            {sectionTitle('Profile links', profile.length, 'text-emerald-400', 'data-links-profile')}
                            <div className="space-y-2">{profile.map(profileRow)}</div>
                        </>)}
                        {pinned.length > 0 && (<>
                            <div className={profile.length ? 'mt-5' : ''}>{sectionTitle('From the description', pinned.length, 'text-amber-300', 'data-links-pinned')}</div>
                            <div className="space-y-1.5">{pinned.map((r) => rowView(r, true))}</div>
                        </>)}
                        {fromPosts.length > 0 && (<>
                            <div className={profile.length + pinned.length ? 'mt-5' : ''}>{sectionTitle('From recent posts', fromPosts.length, 'text-zinc-400', 'data-links-posts')}</div>
                            <div className="space-y-1.5">{fromPosts.map((r) => rowView(r, false))}</div>
                        </>)}
                    </div>
                )}
            </div>
        </div>
    )
};

export default LinksDrawer;
