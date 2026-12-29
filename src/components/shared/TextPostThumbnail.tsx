import React, { useMemo } from 'react';
import { Icons } from '../../constants';
import { useProfileAccent } from '../profile/ProfileGlow';
import type { User } from '../../types';

interface TextPostThumbnailProps {
   text: string;
   className?: string;
}

export const TextPostThumbnail: React.FC<TextPostThumbnailProps> = ({ text, className = '' }) => {
   const baseHue = useMemo(() => {
      const hues = [250, 280, 320, 200, 180, 340];
      const hash = text.split('').reduce((acc, char) => char.charCodeAt(0) + ((acc << 5) - acc), 0);
      return hues[Math.abs(hash) % hues.length];
   }, [text]);

   return (
      <div
         className={`w-full h-full p-4 flex flex-col justify-between relative overflow-hidden group-hover:scale-[1.02] transition-transform duration-500 bg-[#121212] ${className}`}
      >
         {/* Dynamic Ambient Background */}
         <div
            className="absolute inset-0 opacity-40 transition-opacity duration-700 group-hover:opacity-60"
            style={{
               background: `linear-gradient(135deg, hsl(${baseHue}, 40%, 15%), hsl(${(baseHue + 60) % 360}, 30%, 8%))`
            }}
         />

         <div aria-hidden className="text-grain absolute inset-0" />

         {/* Glass highlight */}
         <div className="absolute top-0 left-0 right-0 h-1/2 bg-gradient-to-b from-white/5 to-transparent pointer-events-none" />

         <div className="relative z-10 flex-1 flex flex-col">
            <Icons.Quote size={14} className="text-white/30 mb-2 fill-white/20" />
            <p className="text-[12px] font-bold text-white leading-snug tracking-tight line-clamp-5 drop-shadow-md">
               {text}
            </p>
         </div>

         <div className="relative z-10 mt-auto flex justify-between items-end pt-2">
            <div className="flex gap-1">
               <div className="w-1 h-1 rounded-full bg-white/30" />
               <div className="w-1 h-1 rounded-full bg-white/20" />
               <div className="w-1 h-1 rounded-full bg-white/10" />
            </div>
            <Icons.Type size={12} className="text-white/40 group-hover:text-white/70 transition-colors" />
         </div>
      </div>
   );
};

/**
 * A text post in a profile's grid (owner 2026-12-14, design "T3 · Paper", docs/history/design/profile/options-10-grid.png):
 * a light card with the text in black, so text posts stand out among the photos; the quote mark in the
 * profile's colour (`accent`, `useProfileAccent`).
 */
export const PaperTextThumbnail: React.FC<{ text: string; accent: string; mini?: boolean; under?: boolean; children?: React.ReactNode }> = ({ text, accent, mini, under, children }) => (
   <div data-text-tile className={`absolute inset-0 flex flex-col overflow-hidden ${mini ? 'p-1.5' : under ? 'px-2.5 pt-[22px] pb-6' : 'p-3'}`} style={{ background: 'linear-gradient(160deg, #fbf8f1, #ece6d9)' }}>
      <div aria-hidden className="text-grain-dark absolute inset-0" />
      <Icons.Quote size={mini ? 9 : 18} className={`flex-shrink-0 ${mini ? 'mb-0.5' : 'mb-1'}`} style={{ color: accent, fill: accent }} strokeWidth={0} />
      <p className={mini
         ? 'text-[6px] font-extrabold text-[#141414] leading-[1.2] line-clamp-4 break-words'
         : `font-extrabold text-[#141414] leading-[1.2] tracking-tight break-words ${under ? 'text-[12px] line-clamp-5' : 'text-[13px] line-clamp-6'}`}>{text}</p>
      {children}
   </div>
);

/**
 * The same paper card for a post outside its author's profile (Library, History, Search; owner 2026-12-18:
 * "se deberían ver así de bien en todos lados"): the quote mark in the author's colour. `under`: room for
 * Search's chips above and below the text.
 */
export const AuthorPaperText: React.FC<{ text: string; author: Pick<User, 'avatarUrl' | 'handle'>; mini?: boolean; under?: boolean; children?: React.ReactNode }> = ({ text, author, mini, under, children }) => (
   <PaperTextThumbnail text={text} accent={useProfileAccent(author)} mini={mini} under={under}>{children}</PaperTextThumbnail>
);
