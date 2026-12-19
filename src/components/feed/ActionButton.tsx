import React from 'react';

export interface ActionButtonProps {
    children?: React.ReactNode;
    onClick?: () => void;
    active?: boolean;
    color?: 'red' | 'blue' | 'green';
    disabled?: boolean;
    /** Accessible name (the button only shows an icon). */
    label?: string;
}

export const ActionButton: React.FC<ActionButtonProps> = React.memo(({ children, onClick, active, color = 'red', disabled = false, label }) => {
    let activeStyle = '';

    if (color === 'blue') {
        activeStyle = 'bg-blue-600/50 border-blue-500/60 text-white shadow-[0_0_20px_rgba(59,130,246,0.6)]';
    } else if (color === 'green') {
        activeStyle = 'bg-emerald-600/50 border-emerald-500/60 text-white shadow-[0_0_20px_rgba(16,185,129,0.6)]';
    } else {
        activeStyle = 'bg-red-600/50 border-red-500/60 text-white shadow-[0_0_20px_rgba(239,68,68,0.6)]';
    }

    const baseStyle = 'bg-black/20 border-white/20 text-white hover:bg-black/40 backdrop-blur-lg';

    return (
        <button
            aria-label={label}
            onClick={(e) => { if (!disabled) { e.stopPropagation(); onClick?.(); } }}
            className={`w-11 h-11 rounded-full flex items-center justify-center border transition-all duration-200 active:scale-90 ${disabled ? 'pointer-events-none' : 'pointer-events-auto'} ${active
                ? activeStyle
                : baseStyle}`}
        >
            <div className="flex items-center justify-center filter drop-shadow-[0_2px_3px_rgba(0,0,0,0.6)]">
                {children}
            </div>
        </button>
    );
});
