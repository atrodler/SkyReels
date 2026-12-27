import React from 'react';
import type { Tick } from '../../utils/verification';
import { handleServer } from '../../constants';
import { useHideVerificationBadges } from '../../hooks/usePreferences';

interface UserHandleProps {
  handle: string;
  /** The blue tick: only what Bluesky says about them (`tickOf`, src/utils/verification.ts). */
  tick?: Tick;
  variant?: 'default' | 'content' | 'comment';
  timestamp?: string;
  /** 20 px high, 10 px text, and the name may shorten with "…" (search results, owner 2026-12-10). */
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

const UserHandle: React.FC<UserHandleProps> = ({ handle, tick, variant = 'default', timestamp, size }) => {
  const sm = size === 'sm';
  const cleanHandle = handle.replace('@', '');
  const hostServer = handleServer(cleanHandle);
  
  const hideBadges = useHideVerificationBadges();
  const hasTick = !!tick && !hideBadges;

  const textClass = `${sm ? 'text-[10px] truncate' : 'text-[11px]'} font-bold leading-none tracking-wide text-white drop-shadow-sm pb-px`;
  
  // Theme logic for the pill container
  let themeClasses = "bg-[#1a1a1a] border-white/10 shadow-md";
  if (variant === 'content') {
    // More transparent for multimedia overlay - subtle presence
    themeClasses = "bg-black/25 backdrop-blur-md border-white/10 shadow-none";
  } else if (variant === 'comment') {
    // Darker for comment lists - improved focus on text against dark gray background
    themeClasses = "bg-black/60 border-white/10 shadow-sm";
  }

  const pillContainerClass = `${sm ? 'h-5 max-w-full' : 'h-[22px]'} inline-flex items-center rounded-full border ${themeClasses} transition-colors group-hover:border-white/30 overflow-hidden select-none cursor-pointer`;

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

  const timeString = timestamp ? formatTimeShort(timestamp) : null;

  if (hostServer) {
    const username = cleanHandle.replace(`.${hostServer}`, '');
    
    return (
      <div data-username-pill className={`inline-flex items-center relative group${sm ? ' max-w-full min-w-0' : ''}`}>
        <div className={pillContainerClass}>
            <div className={`${sm ? 'pl-2 pr-1.5 min-w-0' : 'pl-2.5 pr-1.5'} h-full flex items-center justify-center`}>
                <span className={textClass}>{username}</span>
            </div>
            
            <div className="h-full w-[1px] bg-white/10"></div>

            <div className={`${sm ? 'pl-1.5 pr-2 flex-shrink-0' : 'pl-1.5 pr-2.5'} h-full flex items-center justify-center`}>
                <span className={`${sm ? 'text-[10px]' : 'text-[11px]'} font-bold leading-none tracking-wide text-emerald-400 pb-px`}>{hostServer}</span>
            </div>
            {hasTick && <TickSegment />}
        </div>
        
        {timeString && (
            <span className="ml-2 text-[11px] font-medium text-white/60 drop-shadow-md tracking-wide">
                {timeString}
            </span>
        )}
      </div>
    );
  }

  return (
    <div data-username-pill className={`inline-flex items-center relative group${sm ? ' max-w-full min-w-0' : ''}`}>
        <div className={pillContainerClass}>
            <div className={`${sm ? 'px-2 min-w-0' : 'pl-2.5 pr-2.5'} h-full flex items-center justify-center`}>
                <span className={textClass}>{cleanHandle}</span>
            </div>
            {hasTick && <TickSegment />}
        </div>

        {timeString && (
            <span className="ml-2 text-[11px] font-medium text-white/60 drop-shadow-md tracking-wide">
                {timeString}
            </span>
        )}
    </div>
  );
};

export default React.memo(UserHandle);
