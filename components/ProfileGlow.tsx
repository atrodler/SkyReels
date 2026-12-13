import React from 'react';

/**
 * The glow behind a profile's header (owner 2026-12-13, design "G1", docs/design/profile/options-7.png and
 * options-8.png): the person's own banner — or their photo when they have none, never invented colours —
 * very blurred, fading to nothing before the grid. `amount` 0..1: the profile card has none and gains it
 * as it stretches into the full profile (design "T1").
 */
export const GLOW_HEIGHT = 300;
export const GLOW_OPACITY = 0.7;

const ProfileGlow: React.FC<{ src?: string; amount?: number; className?: string; height?: number; top?: number; transition?: string }> = ({ src, amount = 1, className = '', height = GLOW_HEIGHT, top = 0, transition }) => {
    if (!src) return null;
    return (
        <div
            aria-hidden
            data-profile-glow
            className={`absolute inset-x-0 overflow-hidden pointer-events-none ${className}`}
            style={{
                top,
                height,
                opacity: GLOW_OPACITY * Math.max(0, Math.min(1, amount)),
                transition,
                WebkitMaskImage: 'linear-gradient(to bottom, #000 35%, transparent)',
                maskImage: 'linear-gradient(to bottom, #000 35%, transparent)',
            }}
        >
            <img src={src} alt="" className="absolute -inset-[15%] w-[130%] h-[130%] max-w-none object-cover" style={{ filter: 'blur(34px) saturate(1.3)' }} />
        </div>
    );
};

export default ProfileGlow;
