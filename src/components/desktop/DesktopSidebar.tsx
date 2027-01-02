import React from 'react';
import { Icons, type IconType } from '../../constants';
import type { User } from '../../types';
import { signedInUser } from '../../services/atp';
import { RoundLogo, SignInBox } from '../app/SignIn';
import { askToSignIn } from '../../services/signIn';
import { useStoreSetters } from '../../store/useAppStore';
import { SIDEBAR_COMPACT, SIDEBAR_FULL } from './layout';

type SidebarPlace = 'home' | 'profile' | 'messages' | 'explore' | 'feeds' | 'trends' | 'people' | '';

const GROUPS: { title?: string; rows: { id: string; label: string; icon: IconType }[] }[] = [
    { rows: [{ id: 'home', label: 'Home', icon: Icons.Home }, { id: 'notifications', label: 'Notifications', icon: Icons.Bell }] },
    { title: 'Personal', rows: [{ id: 'profile', label: 'Profile', icon: Icons.User }, { id: 'messages', label: 'Messages', icon: Icons.MessageCircle }, { id: 'myfeeds', label: 'My Feeds', icon: Icons.Grid }] },
    { title: 'Discover', rows: [{ id: 'explore', label: 'Explore', icon: Icons.Compass }, { id: 'feeds', label: 'Feeds', icon: Icons.Hash }, { id: 'trends', label: 'Trends', icon: Icons.TrendingUp }, { id: 'people', label: 'People', icon: Icons.Users }, { id: 'search', label: 'Search', icon: Icons.Search }] },
    { title: 'Library', rows: [{ id: 'Saved', label: 'Saved', icon: Icons.Bookmark }, { id: 'Likes', label: 'Likes', icon: Icons.Heart }, { id: 'Lists', label: 'Lists', icon: Icons.List }, { id: 'History', label: 'History', icon: Icons.History }] },
];

/** What there is without an account (docs/specs/signed-out.md). */
const PUBLIC_GROUPS = [{ rows: GROUPS[0].rows.filter((r) => r.id === 'home') }, ...GROUPS.filter((g) => g.title === 'Discover')];

/** The pages that can also be a column at the right (hooks/usePageColumns.ts). */
const MOVES = new Set(['profile', 'messages', 'explore', 'feeds', 'trends', 'people', 'search']);

/** A row's height: 36 px, less on a short screen (a notebook's browser) so that every row fits without scrolling. */
const ROW = 'clamp(21px, calc((100dvh - 196px) / 16.6), 36px)';

/**
 * The menu of big screens (docs/specs/desktop.md): the side menu's rows, always in sight, plus what the dock and the
 * bell do on a phone. Two widths, chosen with the small arrow on its edge: with names or only icons. Every icon stays
 * exactly where it is in both; the names come and go and the page takes the room.
 */
const DesktopSidebar: React.FC<{
    isGuest?: boolean;
    compact: boolean;
    onCompactChange: (compact: boolean) => void;
    /** With its names it lies over the page: there is no room for them beside it. */
    isOver: boolean;
    place: SidebarPlace;
    /** Their column is open: their rows are lit too, beside the page's (both stay). */
    openRows: string[];
    /** The small button of a page's row: it opens in the other place, the page or a column. */
    onMove?: (id: string) => void;
    user: User | null;
    unreadMessages: number;
    unreadNotifications: number;
    /** A row, 'new' (New post) or 'settings'. */
    onSelect: (id: string) => void;
}> = ({ isGuest, compact, onCompactChange, isOver, place, openRows, onMove, user, unreadMessages, unreadNotifications, onSelect }) => {
    const { setIsAccountsOpen } = useStoreSetters();
    const me = user || signedInUser();
    const fade = `transition-opacity duration-200 ${compact ? 'opacity-0' : 'opacity-100'}`;
    const count = (id: string) => (id === 'messages' ? unreadMessages : id === 'notifications' ? unreadNotifications : 0);
    /** With only icons, the name shows beside the icon under the mouse. */
    const tip = (label: string) => compact && (
        <span aria-hidden="true" className="absolute left-[62px] z-10 px-2.5 h-7 flex items-center rounded-lg bg-zinc-900 border border-white/15 text-[12px] font-bold text-white whitespace-nowrap shadow-xl pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150">{label}</span>
    );
    const row = (id: string, label: string, Icon: IconType) => {
        const n = count(id);
        const here = id === place;
        const open = openRows.includes(id);
        const moves = !!onMove && !compact && MOVES.has(id);
        const moveLabel = open ? 'Open in the page' : 'Open at the side';
        const MoveIcon = open ? Icons.Maximize2 : Icons.PanelRight;
        return (
            <div key={id} className="group/row relative">
            <button
                data-side-row={id}
                aria-label={label}
                aria-current={here ? 'page' : undefined}
                aria-expanded={id === 'notifications' ? open : open || undefined}
                onClick={() => onSelect(id)}
                className={`group relative w-full h-[var(--row)] flex-shrink-0 flex items-center border-l-2 transition-colors hover:bg-white/10 ${here ? 'bg-white/[0.08] border-white/80 text-white' : open ? 'border-transparent bg-white/[0.05] text-white' : 'border-transparent text-gray-300 hover:text-white'}`}
            >
                <span className="relative w-[58px] flex-shrink-0 flex justify-center">
                    <Icon size={18} strokeWidth={2} />
                    {n > 0 && compact && <span className="absolute -top-1 right-[15px] w-2 h-2 rounded-full bg-red-500" />}
                </span>
                <span className={`flex-1 min-w-0 truncate text-left text-[13px] font-medium tracking-wide ${fade}`}>{label}</span>
                {n > 0 && !compact && <span className={`${moves ? 'group-hover/row:opacity-0 group-focus-within/row:opacity-0' : ''} mr-3 text-[9px] font-bold text-white min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-red-500 leading-none`}>{n > 99 ? '99+' : n}</span>}
                {tip(label)}
            </button>
            {moves && (
                <button data-side-move={id} aria-label={`${label}: ${moveLabel.toLowerCase()}`} title={moveLabel} onClick={() => onMove(id)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 w-[26px] h-[min(26px,var(--row))] flex items-center justify-center rounded-full bg-zinc-900 border border-white/20 text-zinc-300 hover:text-white hover:bg-zinc-800 transition-opacity opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100">
                    <MoveIcon size={13} />
                </button>
            )}
            </div>
        );
    };
    return (
        <nav
            data-sidebar={compact ? 'compact' : 'full'}
            data-over={isOver || undefined}
            aria-label="Main menu"
            className="absolute left-3 top-3 bottom-3 z-[68] text-white desk-col"
            style={{ width: compact ? SIDEBAR_COMPACT : SIDEBAR_FULL, '--row': ROW } as React.CSSProperties}
        >
            <div className="absolute inset-0 rounded-[28px] desk-glass border border-white/10" />
            <div className="relative h-full flex flex-col py-2">
                {isGuest ? (
                    <div data-app-name className="mx-[7px] h-[50px] flex-shrink-0 flex items-center gap-[11px] pl-[7px]">
                        <RoundLogo size={36} />
                        <span className={`min-w-0 flex flex-col gap-[2px] whitespace-nowrap ${fade}`}>
                            <span className="text-[15px] font-black tracking-tight leading-tight">SkyReels</span>
                            <span className="text-[11px] text-zinc-400 leading-tight">Vertical video for Bluesky</span>
                        </span>
                    </div>
                ) : <button
                    data-account-card
                    aria-label="Accounts"
                    onClick={() => setIsAccountsOpen(true)}
                    className="group relative mx-[7px] h-[50px] flex-shrink-0 flex items-center gap-2.5 p-[4px] rounded-full border bg-white/5 border-white/10 hover:bg-white/10 transition-colors"
                >
                    <img src={me.avatarUrl} alt="" className="w-10 h-10 flex-shrink-0 rounded-full bg-gray-800 object-cover border border-white/10" />
                    <span className={`flex-1 min-w-0 flex flex-col gap-[3px] text-left pr-3 ${fade}`}>
                        <span className="text-[13.5px] font-bold truncate leading-tight">{me.displayName}</span>
                        <span className="text-[11.5px] text-zinc-400 truncate leading-tight">@{me.handle.replace(/^@/, '')}</span>
                    </span>
                </button>}
                <div className={`flex-1 min-h-0 pt-2 ${compact ? 'overflow-visible' : 'overflow-y-auto no-scrollbar'}`}>
                    {(isGuest ? PUBLIC_GROUPS : GROUPS).map((g: (typeof GROUPS)[number]) => (
                        <div key={g.title ?? 'main'}>
                            {g.title && (
                                <div className="relative h-[calc(var(--row)*0.83)] flex items-center px-4 pt-1 opacity-60 overflow-hidden">
                                    <span className="flex-shrink-0 ml-[5px] w-[20px] h-px bg-white/40" />
                                    <span className={`ml-[17px] text-[9px] leading-none font-black uppercase tracking-[0.15em] whitespace-nowrap ${fade}`}>{g.title}</span>
                                    <span data-group-line className={`flex-1 ml-2.5 mr-[5px] h-px bg-white/40 ${fade}`} />
                                </div>
                            )}
                            {g.rows.map((r) => row(r.id, r.label, r.icon))}
                        </div>
                    ))}
                </div>
                {isGuest && !compact && <div className="mx-[9px] my-2 flex-shrink-0 animate-fade-in"><SignInBox /></div>}
                {isGuest && compact && (
                    <button data-side-row="sign-in" aria-label="Sign in" onClick={() => askToSignIn()} className="group relative mx-[9px] my-2 h-[44px] flex-shrink-0 flex items-center rounded-[16px] bg-white text-black hover:bg-zinc-200 active:scale-[0.98] transition">
                        <span className="w-[44px] flex-shrink-0 flex justify-center"><Icons.LogIn size={20} strokeWidth={2.5} /></span>
                        {tip('Sign in')}
                    </button>
                )}
                {!isGuest && <button
                    data-side-row="new"
                    aria-label="New post"
                    onClick={() => onSelect('new')}
                    className="group relative mx-[9px] my-2 h-[44px] flex-shrink-0 flex items-center rounded-[16px] bg-white text-black hover:bg-zinc-200 active:scale-[0.98] transition"
                >
                    <span className="w-[44px] flex-shrink-0 flex justify-center"><Icons.Plus size={22} strokeWidth={2.5} /></span>
                    <span className={`text-[13.5px] font-bold whitespace-nowrap overflow-hidden ${fade}`}>New post</span>
                    {tip('New post')}
                </button>}
                {/* The menu's round corner is right under it: its highlight is a rounded box, like New post's. */}
                <button
                    data-side-row="settings"
                    aria-label="Settings"
                    onClick={() => onSelect('settings')}
                    className="group relative mx-[9px] h-[var(--row)] min-h-[30px] flex-shrink-0 flex items-center rounded-[16px] text-gray-300 hover:text-white hover:bg-white/10 transition-colors"
                >
                    <span className="w-[44px] flex-shrink-0 flex justify-center"><Icons.Settings size={18} strokeWidth={2} /></span>
                    <span className={`text-[13px] font-medium tracking-wide ${fade}`}>Settings</span>
                    {tip('Settings')}
                </button>
            </div>
            <button
                data-sidebar-toggle
                aria-label={compact ? 'Show names' : 'Only icons'}
                title={compact ? 'Show names' : 'Only icons'}
                onClick={() => onCompactChange(!compact)}
                className="absolute -right-3 top-[66px] w-6 h-6 flex items-center justify-center rounded-full bg-zinc-900 border border-white/20 text-zinc-300 hover:text-white hover:bg-zinc-800 shadow-lg transition-colors"
            >
                <Icons.ChevronLeft size={14} strokeWidth={2.5} className={`transition-transform duration-300 ${compact ? 'rotate-180' : ''}`} />
            </button>
        </nav>
    );
};
export default DesktopSidebar;
