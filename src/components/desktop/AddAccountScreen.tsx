import React, { useEffect, useRef } from 'react';
import { Icons } from '../../constants';
import LoginOverlay from '../app/LoginOverlay';

/** Adding an account on a big screen, or the first one anywhere (docs/specs/signed-out.md; over any drawer it was asked from): the sign-in has the whole window, nothing else but an X (owner 2026-12-26). */
const AddAccountScreen: React.FC<{ onLoginSuccess: () => void; onClose: () => void }> = ({ onLoginSuccess, onClose }) => {
    const close = useRef(onClose);
    close.current = onClose;
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return;
            e.stopImmediatePropagation();
            close.current();
        };
        window.addEventListener('keydown', onKey, true);
        return () => window.removeEventListener('keydown', onKey, true);
    }, []);
    return (
        <div data-add-account-screen className="absolute inset-0 z-[970] bg-black animate-fade-in">
            <LoginOverlay onLoginSuccess={onLoginSuccess} />
            <button aria-label="Cancel adding account" onClick={onClose}
                className="absolute right-5 top-[calc(20px+var(--sat))] z-[260] w-12 h-12 flex items-center justify-center rounded-full bg-white/10 border border-white/15 text-white hover:bg-white/20 active:scale-90 transition-all">
                <Icons.X size={20} />
            </button>
        </div>
    );
};
export default AddAccountScreen;
