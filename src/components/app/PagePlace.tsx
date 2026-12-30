import React, { useContext, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Icons } from '../../constants';
import { OUT_OF_FOCUS_CLASS } from '../../config';
import { PageColumn, useBigScreen } from '../../utils/desktop';
import type { SidePage } from '../../utils/sideMode';

const ROUND = 'absolute top-[7px] z-[250] w-[40px] h-[40px] flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all shadow-2xl';

/**
 * A page's content, on its page or, on big screens, as a column at the right (owner 2026-12-27; hooks/usePageColumns.ts).
 * It is always the same element, only placed somewhere else, so nothing in it starts again (its scroll, what is being
 * written). As a column it takes the phone's shape, whose header leaves both corners free: there go the two buttons.
 * On a phone it adds nothing (`contents`).
 */
const PagePlace: React.FC<{
    id: SidePage;
    isColumn: boolean;
    /** Its page is out of sight. */
    isResting: boolean;
    isDrawerOpen: boolean;
    onOpenInPage: () => void;
    onClose: () => void;
    children: React.ReactNode;
}> = ({ id, isColumn, isResting, isDrawerOpen, onOpenInPage, onClose, children }) => {
    const [host, setHost] = useState<HTMLElement | null>(null);
    const column = useMemo(() => (isColumn ? { id, host } : null), [isColumn, id, host]);
    const soft = isDrawerOpen ? OUT_OF_FOCUS_CLASS : '';
    return (
        <>
            <div {...(isColumn ? { 'data-side-panel': id, 'data-page-column': '' } : {})} className={isColumn ? 'column-glass' : 'contents'}>
                <PageColumn.Provider value={column}>{children}</PageColumn.Provider>
                {isColumn && <>
                    <button data-bar-controls onClick={onOpenInPage} aria-label="Open in the page" title="Open in the page" className={`${ROUND} left-3 ${soft}`}><Icons.Maximize2 size={17} /></button>
                    <button data-bar-controls onClick={onClose} aria-label="Close the column" title="Close" className={`${ROUND} right-3 ${soft}`}><Icons.X size={20} /></button>
                </>}
            </div>
            {isColumn && <div ref={setHost} data-page-post={id} inert={isResting} style={isResting ? { contentVisibility: 'hidden' } : undefined}
                className={`absolute empty:hidden overflow-hidden ${id === 'profile' ? 'inset-0' : 'inset-3 left-0 rounded-[28px]'}`} />}
        </>
    );
};
export default PagePlace;

/** A post opened in a page: always on the page, also when what it was opened from is a column. */
export const OnPage: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const column = useContext(PageColumn);
    if (!column) return <>{children}</>;
    return column.host && createPortal(<PageColumn.Provider value={null}>{children}</PageColumn.Provider>, column.host);
};

/** In a page's header, big screens only: the page becomes a column. */
export const OpenAtSideButton: React.FC<{ onClick: () => void; className?: string }> = ({ onClick, className = '' }) => {
    const isInColumn = !!useContext(PageColumn);
    if (!useBigScreen() || isInColumn) return null;
    return (
        <button data-open-at-side data-bar-controls onClick={onClick} aria-label="Open at the side" title="Open at the side"
            className={`max-[999px]:hidden w-[40px] h-[40px] flex-shrink-0 flex items-center justify-center rounded-full bg-black/60 backdrop-blur-3xl border border-white/20 text-white hover:bg-white/10 transition-all shadow-2xl ${className}`}>
            <Icons.PanelRight size={18} />
        </button>
    );
};
