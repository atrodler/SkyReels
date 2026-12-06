import React from 'react';

/*
 * The SkyReels icon suite (owner 2026-12-06, docs/design/share/logos-2.png),
 * all drawn from the login page's cloud (lucide "cloud") as vectors:
 *   main  — blue → violet tile with the cloud as an outline (app icon, login page, favicon)
 *   black — black tile, white cloud      (solid or outline)
 *   white — white tile, black cloud      (solid or outline)
 *   cloud — the cloud alone, in the text color (`currentColor`; solid or outline)
 * Below 30 px the outline gets thicker so it stays visible.
 * The app icons in public/ and android/ come from scripts/make-icons.mjs: keep both in sync.
 */

export const CLOUD_PATH = 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z';
export const LOGO_GRADIENT: [string, string] = ['#3b82f6', '#7c3aed'];

export type LogoVariant = 'main' | 'black' | 'white' | 'cloud';

const lineWidth = (size: number) => (size >= 60 ? 1.6 : size >= 30 ? 2 : 2.4);

export const Cloud: React.FC<{ size: number; outline?: boolean; color?: string; strokeWidth?: number; className?: string }> = ({ size, outline = false, color = 'currentColor', strokeWidth, className }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
        <path
            d={CLOUD_PATH}
            fill={outline ? 'none' : color}
            stroke={color}
            strokeWidth={outline ? (strokeWidth ?? lineWidth(size)) : 2}
            strokeLinecap="round"
            strokeLinejoin="round"
        />
    </svg>
);

interface AppLogoProps {
    size: number;
    variant?: LogoVariant;
    /** Only for black / white / cloud: the main logo is always an outline. */
    outline?: boolean;
    className?: string;
    style?: React.CSSProperties;
}

const AppLogo: React.FC<AppLogoProps> = ({ size, variant = 'main', outline = variant === 'main', className = '', style }) => {
    if (variant === 'cloud') {
        return <span role="img" aria-label="SkyReels" className={`inline-flex items-center justify-center shrink-0 ${className}`} style={{ width: size, height: size, ...style }}>
            <Cloud size={size * 0.8} outline={outline} strokeWidth={outline ? lineWidth(size) : undefined} />
        </span>;
    }
    const tile: React.CSSProperties = variant === 'main'
        ? { background: `linear-gradient(145deg, ${LOGO_GRADIENT[0]}, ${LOGO_GRADIENT[1]})`, boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.35)' }
        : variant === 'black'
            ? { background: '#0a0a0a', border: '1px solid rgba(255,255,255,0.15)' }
            : { background: '#fff' };
    return (
        <span
            role="img"
            aria-label="SkyReels"
            className={`inline-flex items-center justify-center shrink-0 ${className}`}
            style={{ width: size, height: size, borderRadius: size * 0.28, ...tile, ...style }}
        >
            <Cloud size={size * 0.56} outline={variant === 'main' || outline} color={variant === 'white' ? '#000' : '#fff'} strokeWidth={lineWidth(size)} />
        </span>
    );
};

export default AppLogo;
