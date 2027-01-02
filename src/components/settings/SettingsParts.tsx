import React from 'react';
import { Icons } from '../../constants';
import type { ReplyAudience } from '../../services/preferences';

// Building blocks shared by every Settings page.

/** A choice's option: `label` is its full name (pill, screen readers),
 *  `short` fits next to its icon, `caption` explains it once chosen (not needed where the names say it all). */
export type Option = { value: string; label: string; short: string; icon: string; caption?: string };
/** `icon: 'text'` shows `short` itself instead of an icon (e.g. "5+"). */

/** One row. Everything shown here really works: it is either stored on
 *  Bluesky (and shared with the official app), stored on this device, or
 *  clearly opens bsky.app. */
export interface SettingItem {
    id: string;
    label: string;
    icon: string;
    description?: string;
    kind: 'toggle' | 'choice' | 'page' | 'action' | 'link';
    value?: unknown;
    options?: Option[];
    /** Other words a search finds it with. */
    keywords?: string;
    /** Its page is the one in sight (the list at the left of a big window). */
    current?: boolean;
    /** Toggle → new boolean; choice → option value; page/action/link → true. */
    // Method syntax: each row's handler takes its own kind of value (boolean, an option's value...).
    onSelect?(value: unknown): void;
    danger?: boolean;
    /** Waiting for the stored value. */
    loading?: boolean;
    /** Lighter look for menus: icon without its box, shorter row. */
    plain?: boolean;
    /** Shown instead of `label` (which stays the accessible name), e.g. with a @handle. */
    labelNode?: React.ReactNode;
    /** A choice that is always open (no chevron; its header does nothing). */
    alwaysOpen?: boolean;
    /** Not possible with the way you signed in (services/accountAccess.ts): the row is greyed, a small arrow says it
     *  is done elsewhere, and a tap opens that page (bsky.app). Owner 2026-12-19. */
    elsewhere?: string;
    /** A page row with its own switch at the right (owner 2026-12-20, "In-app Notifications ›"): a tap on the name
     *  opens the page, a tap on the switch turns it on or off. */
    toggle?: { value: boolean; onToggle(on: boolean): void };
}


/** Who can reply: Settings (default for new posts) and a post's own menu. */
export const REPLY_AUDIENCE_OPTIONS: (Option & { value: ReplyAudience })[] = [
    { value: 'everybody', label: 'Everybody', short: 'Everyone', icon: 'Globe', caption: 'Anyone on Bluesky can reply to your new posts.' },
    { value: 'followers', label: 'Your followers', short: 'Followers', icon: 'Users', caption: 'Only your followers can reply to your new posts.' },
    { value: 'following', label: 'People you follow', short: 'Following', icon: 'UserCheck', caption: 'Only people you follow can reply to your new posts.' },
    { value: 'mentioned', label: 'Mentioned users', short: 'Mentioned', icon: 'AtSign', caption: 'Only people mentioned in a post can reply to it.' },
    { value: 'nobody', label: 'Nobody', short: 'Nobody', icon: 'Ban', caption: 'Nobody can reply to your new posts.' },
];

const Toggle: React.FC<{ on: boolean; disabled?: boolean }> = ({ on, disabled }) => (
    <div className={`w-[36px] h-[20px] rounded-full relative transition-all duration-300 border ${disabled ? 'opacity-40' : ''} ${on ? 'bg-blue-600 border-blue-500' : 'bg-zinc-800 border-zinc-600 [@media(hover:hover)]:group-hover:border-zinc-500'}`}>
        <div className={`absolute top-[1.5px] w-[15px] h-[15px] bg-white rounded-full shadow-sm transition-all duration-300 ${on ? 'translate-x-[17px]' : 'translate-x-[1.5px]'}`} />
    </div>
);

export const SettingRow: React.FC<{ item: SettingItem; isLast: boolean; expanded: boolean; onExpand: (id: string | null) => void }> = ({ item, isLast, expanded, onExpand }) => {
    const Icon = Icons[item.icon] || Icons.Settings;
    const disabled = !!item.loading;
    const selected = item.options?.find(o => o.value === item.value);

    const handleClick = () => {
        if (item.elsewhere) { window.open(item.elsewhere, '_blank', 'noopener'); return; }
        if (disabled) return;
        if (item.kind === 'toggle') item.onSelect?.(!item.value);
        else if (item.kind === 'choice') { if (!item.alwaysOpen) onExpand(expanded ? null : item.id); }
        else item.onSelect?.(true);
    };

    if (item.kind === 'page' && item.toggle && !item.elsewhere) {
        const { value, onToggle } = item.toggle;
        return (
            <div data-setting={item.id} className={`${!isLast ? 'border-b border-white/5' : ''} flex items-center`}>
                <button onClick={() => item.onSelect?.(true)} className="flex-1 min-w-0 flex items-center gap-3 pl-3.5 pr-2 py-2.5 text-left group [@media(hover:hover)]:hover:bg-white/5 active:bg-white/10 transition-colors">
                    <div className="w-7 h-7 rounded-[10px] flex items-center justify-center flex-shrink-0 transition-colors border shadow-sm bg-white/5 border-white/5 text-gray-400 [@media(hover:hover)]:group-hover:text-white">
                        <Icon size={15} strokeWidth={2} />
                    </div>
                    <div className="flex flex-col min-w-0">
                        <span className="flex items-center gap-0.5 text-[12.5px] font-bold text-gray-200 [@media(hover:hover)]:group-hover:text-white leading-tight tracking-tight">
                            <span className="truncate">{item.label}</span>
                            <Icons.ChevronRight size={14} strokeWidth={2.5} className="flex-shrink-0 text-gray-500" />
                        </span>
                        {item.description && <span className="text-[10px] text-gray-500 leading-tight truncate mt-0.5">{item.description}</span>}
                    </div>
                </button>
                <button
                    onClick={() => onToggle(!value)}
                    disabled={disabled}
                    aria-pressed={value}
                    aria-label={`Turn ${item.label} on or off`}
                    data-setting-toggle
                    className="flex-shrink-0 self-stretch pl-3 pr-3.5 flex items-center group disabled:cursor-wait"
                >
                    <Toggle on={value} disabled={disabled} />
                </button>
            </div>
        );
    }

    const titleColor = item.danger ? 'text-red-500' : 'text-gray-200 [@media(hover:hover)]:group-hover:text-white';
    const iconStyle = item.danger ? 'bg-red-500/10 border-red-500/20 text-red-500' : item.current ? 'bg-white border-white text-black' : 'bg-white/5 border-white/5 text-gray-400 [@media(hover:hover)]:group-hover:text-white';

    return (
        <div data-setting={item.id} data-elsewhere={item.elsewhere ? '' : undefined} className={`${!isLast ? 'border-b border-white/5' : ''} ${item.current ? 'bg-white/[0.08]' : expanded && !item.elsewhere ? 'bg-white/[0.025]' : ''} ${item.elsewhere ? 'opacity-40' : ''} transition-colors`}>
            <button
                onClick={handleClick}
                disabled={disabled}
                aria-expanded={item.kind === 'choice' && !item.alwaysOpen && !item.elsewhere ? expanded : undefined}
                title={item.elsewhere ? 'Done on bsky.app' : undefined}
                aria-pressed={item.kind === 'toggle' ? !!item.value : undefined}
                aria-current={item.current ? 'page' : undefined}
                aria-label={item.labelNode ? item.label : undefined}
                className={`w-full flex items-center justify-between px-3.5 ${item.plain ? 'h-[42px]' : 'py-2.5'} [@media(hover:hover)]:hover:bg-white/5 transition-colors active:bg-white/10 text-left group cursor-pointer disabled:cursor-wait`}
            >
                <div className="flex items-center gap-3 min-w-0 flex-1 mr-3">
                    {item.plain ? (
                        <Icon size={18} strokeWidth={2} className={`flex-shrink-0 transition-colors ${item.danger ? 'text-red-500' : 'text-gray-400 [@media(hover:hover)]:group-hover:text-white'}`} />
                    ) : (
                        <div className={`w-7 h-7 rounded-[10px] flex items-center justify-center flex-shrink-0 transition-colors border shadow-sm ${iconStyle}`}>
                            <Icon size={15} strokeWidth={2} />
                        </div>
                    )}
                    <div className="flex flex-col min-w-0">
                        <span className={`${item.plain ? 'text-[12px]' : 'text-[12.5px]'} font-bold ${titleColor} truncate leading-tight tracking-tight`}>{item.labelNode ?? item.label}</span>
                        {(item.elsewhere || item.description) && <span className="text-[10px] text-gray-500 leading-tight truncate mt-0.5">{item.elsewhere ? 'On bsky.app' : item.description}</span>}
                    </div>
                </div>
                <div className="flex-shrink-0">
                    {item.elsewhere ? (
                        <Icons.ArrowUpRight size={14} strokeWidth={2.5} className="text-gray-400" data-elsewhere-arrow />
                    ) : item.kind === 'toggle' ? (
                        <Toggle on={!!item.value} disabled={disabled} />
                    ) : item.kind === 'choice' && item.alwaysOpen ? null : item.kind === 'choice' ? (
                        <div className="flex items-center gap-1.5">
                            <span className={`text-[10px] font-bold ${expanded ? 'text-gray-500' : 'text-blue-400'} bg-white/5 border border-white/10 px-2 py-0.5 rounded-md truncate max-w-[110px] transition-all [@media(hover:hover)]:group-hover:border-white/20`}>
                                {disabled ? '…' : (selected?.label ?? '—')}
                            </span>
                            <Icons.ChevronDown size={12} className={`text-gray-500 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                        </div>
                    ) : item.kind === 'link' ? (
                        <Icons.ExternalLink size={13} className={item.danger ? 'text-red-500/50' : 'text-gray-600 [@media(hover:hover)]:group-hover:text-white'} />
                    ) : (
                        <div className={`w-5 h-5 rounded-full flex items-center justify-center ${item.danger ? 'text-red-500/50' : 'text-gray-600 [@media(hover:hover)]:group-hover:text-white'} transition-colors`}>
                            <Icons.ChevronRight size={14} strokeWidth={2.5} />
                        </div>
                    )}
                </div>
            </button>
            {item.kind === 'choice' && expanded && !item.elsewhere && (
                // Segmented box: the chosen option grows to show its name next to
                // its icon, the others show only their icon; a line below explains it.
                <div className="px-3.5 pb-2.5 -mt-0.5 animate-slide-down">
                    <div role="listbox" aria-label={item.label} className="flex gap-[3px] p-[3px] rounded-[12px] bg-black/70 border border-white/[0.06]">
                        {item.options!.map(option => {
                            const isSelected = option.value === item.value;
                            const OptionIcon = Icons[option.icon] || Icons.Circle;
                            return (
                                <button
                                    key={option.value}
                                    role="option"
                                    aria-selected={isSelected}
                                    aria-label={option.label}
                                    title={option.label}
                                    onClick={() => { if (!isSelected) item.onSelect?.(option.value); }}
                                    style={{ flexGrow: isSelected ? 2.2 : 1 }}
                                    className={`basis-0 min-w-0 h-[34px] rounded-[9px] flex items-center justify-center overflow-hidden transition-[flex-grow,background-color,color] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${isSelected ? 'bg-white/[0.13] text-white shadow-[0_1px_2px_rgba(0,0,0,.6)]' : 'text-gray-400 [@media(hover:hover)]:hover:bg-white/[0.04] [@media(hover:hover)]:hover:text-gray-200 active:bg-white/[0.08]'}`}
                                >
                                    {option.icon === 'text' ? (
                                        <span aria-hidden="true" className={`text-[11px] font-bold whitespace-nowrap transition-colors duration-300 ${isSelected ? 'text-white' : ''}`}>{option.short}</span>
                                    ) : <>
                                    <OptionIcon size={15} strokeWidth={2} className={`flex-shrink-0 transition-colors duration-300 ${isSelected ? 'text-blue-400' : ''}`} />
                                    <span aria-hidden="true" className={`text-[11px] font-bold whitespace-nowrap overflow-hidden transition-[max-width,opacity,margin] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${isSelected ? 'max-w-[90px] opacity-100 ml-1.5' : 'max-w-0 opacity-0 ml-0'}`}>{option.short}</span>
                                    </>}
                                </button>
                            );
                        })}
                    </div>
                    {selected?.caption && (
                        <div className="mt-1.5 px-1 text-[10.5px] text-gray-500 flex items-center gap-1.5">
                            <Icons.Check size={13} strokeWidth={3} className="text-blue-400 flex-shrink-0" />
                            <span className="truncate">{selected.caption}</span>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
};

/** The one look of every small title in Settings (owner 2027-01-01): a blue icon and the name in capitals, not fully white.
 *  It never says again what the header already says. `as="span"`: the name of a field, inside its label. */
export const SectionTitle: React.FC<{ title: string; icon: string; as?: 'h3' | 'span'; className?: string }> = ({ title, icon, as: Name = 'h3', className = 'px-2 pt-[3px] mb-1' }) => {
    const TitleIcon = Icons[icon] || Icons.List;
    return (
        <span data-settings-title className={`flex items-center gap-1.5 opacity-60 ${className}`}>
            <TitleIcon size={10} className="flex-shrink-0 text-blue-400" />
            <Name className="text-[9px] font-black text-blue-100 uppercase tracking-[0.15em]">{title}</Name>
        </span>
    );
};

/** A list's title when the header already says what it holds: "3 accounts"; empty, "Accounts". */
export const countOf = (n: number | undefined, one: 'account' | 'post') => n ? `${n} ${one}${n === 1 ? '' : 's'}` : one === 'account' ? 'Accounts' : 'Posts';

/** A card of rows; without a title when the header's name is enough. */
export const Section: React.FC<{ title?: string; icon?: string; children: React.ReactNode }> = ({ title, icon = 'List', children }) => {
    return (
        <div className="animate-slide-up">
            {title && <SectionTitle title={title} icon={icon} />}
            <div className="bg-white/5 rounded-xl overflow-hidden border border-white/5 shadow-sm">{children}</div>
        </div>
    );
};

export const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <p className="px-2 text-[10.5px] leading-snug text-gray-500">{children}</p>
);

