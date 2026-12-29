import React from 'react';

/**
 * The line at the top of a drawer that says it can be dragged: the same in all of them (owner 2026-12-29), 40 × 4 px,
 * white 20 %, 8 px under the drawer's top edge (docs/specs/drawers.md, *Drawer UI pattern*). Not the composer's own.
 * Big screens have no line (`.sheet-grip` in src/index.css).
 */
const FROM_TOP = 8;

export const SheetGrip: React.FC<{
    /** The room it takes, in px: what is under it starts there. Without it, the line is drawn over the drawer's header. */
    space?: number;
    /** How far under the drawer's top edge this is put (its parent's top padding), in px. */
    from?: number;
    className?: string;
    /** The line's own classes, when it changes (the profile card, while it is dragged up). */
    lineClass?: string;
    onClick?: (e: React.MouseEvent) => void;
}> = ({ space, from = 0, className = '', lineClass = 'bg-white/20', onClick }) => (
    <div
        aria-hidden
        data-sheet-grip
        onClick={onClick}
        className={`sheet-grip ${space === undefined ? 'absolute top-0 inset-x-0 z-20 pointer-events-none' : 'relative shrink-0 h-[var(--grip-space)]'} ${className}`}
        style={{ '--grip-space': `${space}px` } as React.CSSProperties}
    >
        <div data-grip-line className={`absolute left-1/2 -ml-5 w-10 h-1 rounded-full ${lineClass}`} style={{ top: FROM_TOP - from }} />
    </div>
);
