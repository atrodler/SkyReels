import React, { useEffect, useState } from 'react';
import { onExitHint } from '../../services/backNavigation';

/** Shown when back is pressed with nothing left to undo. It never takes taps. */
const ExitHint: React.FC = () => {
    const [isVisible, setIsVisible] = useState(false);
    useEffect(() => onExitHint(setIsVisible), []);

    if (!isVisible) return null;
    return (
        <div role="status" className="absolute bottom-[calc(72px+var(--sab))] left-0 right-0 z-[1100] flex justify-center pointer-events-none animate-fade-in">
            <span className="px-4 py-2 rounded-full bg-black/80 backdrop-blur-xl border border-white/10 text-white text-xs font-bold shadow-2xl">
                Press back again to exit
            </span>
        </div>
    );
};

export default ExitHint;
