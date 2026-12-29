import React from 'react';
import { Icons } from '../../constants';
import { useDesktop } from '../../utils/desktop';
import { setSideMode, useSideMode, type SideDrawer } from '../../utils/sideMode';
import { useStoreSetters } from '../../store/useAppStore';

/** In a drawer's header, on big screens only: the drawer becomes a column beside the page, and back (owner 2026-12-26). */
const SideModeButton: React.FC<{ id: SideDrawer; className?: string }> = ({ id, className = '' }) => {
    const desktop = useDesktop();
    const side = useSideMode(id);
    const { setIsPaused } = useStoreSetters();
    if (!desktop) return null;
    const label = side ? 'Open as a drawer' : 'Move to the side';
    const Icon = side ? Icons.PanelBottom : Icons.PanelRight;
    return (
        <button
            data-side-mode={side ? 'side' : 'drawer'}
            aria-label={label}
            title={label}
            // As a drawer it covers the post, which waits; as a column the frame lets it go on (useDesktopFrame).
            onClick={() => { setSideMode(id, !side); if (side) setIsPaused(true); }}
            className={`no-drag w-8 h-8 flex-shrink-0 flex items-center justify-center rounded-full bg-white/5 border border-white/10 text-zinc-300 hover:text-white hover:bg-white/10 active:scale-90 transition-all ${className}`}
        >
            <Icon size={16} />
        </button>
    );
};
export default SideModeButton;
