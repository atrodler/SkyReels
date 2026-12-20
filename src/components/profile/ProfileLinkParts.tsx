import React, { useRef, useState } from 'react';
import { Icons } from '../../constants';
import type { ProfileLink } from '../../types';
import { isPaymentLink, linkLabel, linkShortUrl } from '../../utils/profileLinks';

/** A profile link's site icon (the one Bluesky stored with it); none, or not loading: a link sign. */
export const LinkIcon: React.FC<{ link: Pick<ProfileLink, 'url' | 'icon'>; size: number; className?: string }> = ({ link, size, className = '' }) => {
    const [failed, setFailed] = useState(false);
    const pay = isPaymentLink(link.url);
    return link.icon && !failed
        ? <img src={link.icon} alt="" onError={() => setFailed(true)} className={`shrink-0 rounded-[5px] object-cover bg-white/10 ${className}`} style={{ width: size, height: size }} />
        : <span className={`shrink-0 rounded-[5px] flex items-center justify-center ${pay ? 'bg-emerald-400/20 text-emerald-300' : 'bg-white/10 text-gray-300'} ${className}`} style={{ width: size, height: size }}>
            <Icons.Link size={Math.round(size * 0.6)} />
        </span>;
};

const LONG_PRESS_MS = 450;

/**
 * Design "A" (owner 2026-12-20, docs/history/design/profile-links/options-1.png): the profile links under the bio,
 * each a small chip (icon + title), in a row that scrolls sideways; payment pages green. A tap opens the link
 * outside the app; a long press shows its whole address instead.
 */
export const ProfileLinkChips: React.FC<{ links: ProfileLink[] }> = ({ links }) => {
    const [peek, setPeek] = useState<string | null>(null);
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pressed = useRef(false);
    if (!links.length) return null;
    const start = (uri: string) => {
        pressed.current = false;
        timer.current = setTimeout(() => { pressed.current = true; setPeek(uri); }, LONG_PRESS_MS);
    };
    const end = () => { if (timer.current) clearTimeout(timer.current); timer.current = null; setTimeout(() => setPeek(null), 1600); };
    const shown = links.find((l) => l.uri === peek);
    return (
        <div className="relative">
            <div data-profile-link-chips data-no-tab-swipe className="flex gap-1.5 overflow-x-auto no-scrollbar" onClick={(e) => e.stopPropagation()}>
                {links.map((l) => {
                    const pay = isPaymentLink(l.url);
                    return (
                        <a
                            key={l.uri}
                            data-profile-link-chip={pay ? 'payment' : 'link'}
                            href={l.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={linkShortUrl(l.url)}
                            onPointerDown={() => start(l.uri)}
                            onPointerUp={end}
                            onPointerLeave={end}
                            onPointerCancel={end}
                            onContextMenu={(e) => e.preventDefault()}
                            onClick={(e) => { if (pressed.current) { e.preventDefault(); pressed.current = false; } }}
                            className={`h-[28px] pl-1 pr-2.5 rounded-full border flex items-center gap-1.5 shrink-0 text-[11.5px] font-bold max-w-[220px] select-none [-webkit-touch-callout:none] active:scale-95 transition-transform ${pay ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300' : 'bg-white/10 border-white/15 text-white'}`}
                        >
                            <LinkIcon link={l} size={20} className="rounded-full" />
                            <span className="truncate">{linkLabel(l)}</span>
                        </a>
                    );
                })}
            </div>
            {shown && (
                <div data-profile-link-peek className="absolute left-0 right-0 -top-9 z-20 flex justify-center pointer-events-none">
                    <span className="max-w-full truncate px-3 h-[28px] leading-[28px] rounded-full bg-black/85 backdrop-blur-md border border-white/15 text-[11.5px] text-white font-mono">{linkShortUrl(shown.url)}</span>
                </div>
            )}
        </div>
    );
};

