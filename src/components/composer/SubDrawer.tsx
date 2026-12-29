import { SheetGrip } from '../shared/SheetGrip';
import React, { useEffect, useRef, useState } from 'react';
import { useOpeningSlide } from '../../hooks/useOpeningSlide';
import { useSheetDrag } from '../../hooks/useSheetDrag';
import { useKeyboardInset } from '../../hooks/useKeyboardInset';
import { useOnWindow } from '../shared/onWindow';

/**
 * A secondary drawer over the post composer (who can interact, language,
 * labels, ALT text, drafts, GIFs…): only as tall as its content, with the
 * look of the post menu (`ContextMenuDrawer`): dark glass, 35 px corners,
 * handle; drag it down or tap outside to close. Sits on the keyboard. Big screens: in the middle of the window, also
 * when what opens it is a column at the right.
 */
const SubDrawer: React.FC<{
    id: string;
    isOpen: boolean;
    onClose: () => void;
    title?: string;
    /** The name read out when there is no visible title (the GIF picker: its search box says it all). */
    label?: string;
    children: React.ReactNode;
    /** Fixed height (e.g. the GIF picker); otherwise as tall as the content. */
    height?: string;
    /** Opened from somewhere else than the composer: the line at the top is the one of every other drawer. */
    isOutside?: boolean;
}> = ({ id, isOpen, onClose, title, label, children, height, isOutside }) => {
    const [isRendered, setIsRendered] = useState(false);
    const [isAnimating, setIsAnimating] = useState(false);
    const drawerRef = useRef<HTMLDivElement>(null);
    const keyboard = useKeyboardInset(isOpen);
    const onWindow = useOnWindow(isOpen, onClose);

    useEffect(() => {
        let timeout: ReturnType<typeof setTimeout>;
        if (isOpen) setIsRendered(true);
        else {
            setIsAnimating(false);
            timeout = setTimeout(() => setIsRendered(false), 400);
        }
        return () => clearTimeout(timeout);
    }, [isOpen]);
    useOpeningSlide(isOpen && isRendered, isAnimating, setIsAnimating);
    useSheetDrag(drawerRef, isRendered, onClose);

    if (!isRendered) return null;
    return onWindow((
        <div className="sheet-place absolute inset-0 z-[170] flex items-end justify-center pointer-events-none" style={{ paddingBottom: keyboard }} data-composer-panel={id}>
            <div
                className={`absolute inset-0 bg-black/60 backdrop-blur-sm pointer-events-auto transition-opacity duration-[400ms] ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'opacity-100' : 'opacity-0'}`}
                onClick={onClose}
            />
            <div
                ref={drawerRef}
                role="dialog"
                aria-modal="true"
                aria-label={title || label}
                className={`sheet w-full md:max-w-md bg-[#0a0a0a]/60 backdrop-blur-3xl saturate-150 rounded-t-[35px] pointer-events-auto border-t border-white/10 shadow-[0_-10px_40px_rgba(0,0,0,0.6)] transform transition-transform duration-[400ms] will-change-transform ease-[cubic-bezier(0.32,0.72,0,1)] ${isAnimating ? 'translate-y-0' : 'translate-y-full'} pb-[calc(16px+var(--sab))] max-h-[calc(100%-60px)] flex flex-col relative`}
                style={height ? { height } : undefined}
            >
                {isOutside ? <SheetGrip space={28} className="z-30 pointer-events-none" />
                    : <div className="sheet-grip relative z-30 w-10 h-1 bg-white/20 rounded-full mx-auto mt-3 mb-3 pointer-events-none flex-shrink-0" />}
                {title && <h2 className="px-4 pb-1 text-[15px] font-black text-white flex-shrink-0">{title}</h2>}
                {children}
            </div>
        </div>
    ));
};

export default SubDrawer;

/** A rounded group of rows, as in the post menu. */
export const Group: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
    <div className={`bg-white/5 rounded-xl overflow-hidden border border-white/5 divide-y divide-white/5 ${className}`}>{children}</div>
);

export const GroupTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
    <div className="px-1 pt-3 pb-1.5 text-[10px] font-black text-white/40 uppercase tracking-[0.16em]">{children}</div>
);
