import React from 'react';
import BotIcon from '../icons/BotIcon';
import type { Tick } from '../../utils/verification';
import { useHandleServer } from '../../hooks/useHandleServer';
import { useHideVerificationBadges } from '../../hooks/usePreferences';

interface UserHandleProps {
  handle: string;
  /** Whose it is: tells a server's name ("ana | eurosky.social") from a domain of their own, shown whole. */
  did: string | undefined;
  /** The blue tick: only what Bluesky says about them (`tickOf`, src/utils/verification.ts). */
  tick?: Tick;
  /** The robot: its owner marked the account as automated (`isAutomated`). */
  isBot?: boolean;
  /** It lies on a photo or a cover: a post, a profile with its cover. `'flat'`: the same colour without a blur of its own, for
   *  lists (comments, replies): there is only a plain dark behind, and one blur per row left them blank or blinking on phones. */
  overPicture?: boolean | 'flat';
  timestamp?: string;
  /** 20 px high, 11 px text (search results, owner 2026-12-10). */
  size?: 'sm';
}

const CHECK_PATH = "M20 6L9 17l-5-5";
const SEAL_PATH = "M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z";

const formatTimeShort = (ts: string) => {
    if (!ts) return '';
    
    // Already written as "10m ago"
    if (typeof ts === 'string' && ts.includes('ago')) {
        let short = ts.replace(' ago', '');
        short = short.replace(' hours', 'h').replace(' hour', 'h');
        short = short.replace(' minutes', 'm').replace(' minute', 'm');
        short = short.replace(' days', 'd').replace(' day', 'd');
        short = short.replace(' weeks', 'w').replace(' week', 'w');
        short = short.replace(' months', 'mo').replace(' month', 'mo');
        short = short.replace(' years', 'y').replace(' year', 'y');
        return short;
    }

    // Handle ISO Date Strings
    const date = new Date(ts);
    if (!isNaN(date.getTime())) {
        const now = new Date();
        const diff = (now.getTime() - date.getTime()) / 1000;
        
        if (diff < 60) return 'now';
        if (diff < 3600) return `${Math.floor(diff / 60)}m`;
        if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
        if (diff < 604800) return `${Math.floor(diff / 86400)}d`;
        if (diff < 31536000) return `${Math.floor(diff / 604800)}w`;
        return `${Math.floor(diff / 31536000)}y`;
    }

    return ts;
};

const UserHandle: React.FC<UserHandleProps> = ({ handle, did, tick, isBot, overPicture, timestamp, size }) => {
  const sm = size === 'sm';
  const cleanHandle = handle.replace('@', '');
  const hostServer = useHandleServer(cleanHandle, did);
  
  const hideBadges = useHideVerificationBadges();
  const hasTick = !!tick && !hideBadges;

  const textClass = `${sm ? 'text-[11px]' : 'text-[12px]'} truncate font-bold leading-none tracking-wide text-white drop-shadow-sm pb-px`;
  
  // It stands out the same everywhere (owner 2026-12-30: in profiles it was much blacker than over a post): over a picture,
  // glass a bit darker than it; over the app's own dark surfaces, a bit lighter. Not black/40: big screens turn that one
  // into their panels' near black (index.css).
  const themeClasses = overPicture ? `bg-black/35 border-white/10 ${overPicture === 'flat' ? '' : 'backdrop-blur-md'}` : 'bg-white/[0.13] border-white/10';

  // Where there is no room a long name shortens with "…" down to 5em, then the server's; the signs stay whole.
  const pillContainerClass = `${sm ? 'h-5' : 'h-[22px]'} max-w-full min-w-0 inline-flex items-center rounded-full border ${themeClasses} transition-colors group-hover:border-white/30 overflow-hidden select-none cursor-pointer`;

  // A trusted source has Bluesky's wavy seal, white with the tick in blue (owner 2026-12-27); the segment is the same.
  const isSource = tick === 'source';
  const TickSegment = () => (
      <div data-tick={tick} role="img" aria-label={isSource ? 'Trusted source' : 'Verified'} className={`h-full ${isSource ? 'px-[5px]' : 'px-1.5'} bg-blue-600 flex items-center justify-center flex-shrink-0`}>
          {isSource ? (
              <svg width="14" height="14" viewBox="0 0 24 24" className="text-blue-600">
                  <path d={SEAL_PATH} fill="#fff" />
                  <path d="m8.5 12.1 2.4 2.4 4.6-4.8" fill="none" stroke="currentColor" strokeWidth="2.9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
          ) : (
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className="text-white">
                  <path d={CHECK_PATH} />
              </svg>
          )}
      </div>
  );

  // Grey: the owner says so, it is neither a prize nor a warning (owner 2026-12-27, option 1). Always before the tick: the pill ends in it.
  const BotSegment = () => (
      <div data-bot role="img" aria-label="Automated account" className="h-full px-1.5 bg-zinc-600 text-white flex items-center justify-center flex-shrink-0">
          <BotIcon size={12} />
      </div>
  );

  const timeString = timestamp ? formatTimeShort(timestamp) : null;

  if (hostServer) {
    const username = cleanHandle.replace(`.${hostServer}`, '');
    
    return (
      <div data-username-pill className="inline-flex max-w-full min-w-0 items-center relative group">
        <div className={pillContainerClass}>
            <div style={username.length > 12 ? { minWidth: '5em' } : { flexShrink: 0 }} className={`${sm ? 'pl-2 pr-1.5' : 'pl-2.5 pr-1.5'} shrink-[1000] text-[12px] h-full flex items-center justify-center`}>
                <span className={textClass}>{username}</span>
            </div>
            
            <div className="h-full w-[1px] flex-shrink-0 bg-white/10"></div>

            <div className={`${sm ? 'pl-1.5 pr-2' : 'pl-1.5 pr-2.5'} min-w-0 h-full flex items-center justify-center`}>
                <span className={`${sm ? 'text-[11px]' : 'text-[12px]'} truncate font-bold leading-none tracking-wide text-emerald-400 pb-px`}>{hostServer}</span>
            </div>
            {isBot && <BotSegment />}
            {hasTick && <TickSegment />}
        </div>
        
        {timeString && (
            <span className="ml-2 flex-shrink-0 text-[11px] font-medium text-white/60 drop-shadow-md tracking-wide">
                {timeString}
            </span>
        )}
      </div>
    );
  }

  return (
    <div data-username-pill className="inline-flex max-w-full min-w-0 items-center relative group">
        <div className={pillContainerClass}>
            <div className={`${sm ? 'px-2' : 'px-2.5'} min-w-0 h-full flex items-center justify-center`}>
                <span className={textClass}>{cleanHandle}</span>
            </div>
            {isBot && <BotSegment />}
            {hasTick && <TickSegment />}
        </div>

        {timeString && (
            <span className="ml-2 flex-shrink-0 text-[11px] font-medium text-white/60 drop-shadow-md tracking-wide">
                {timeString}
            </span>
        )}
    </div>
  );
};

export default React.memo(UserHandle);
