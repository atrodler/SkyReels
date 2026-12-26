import React, { useEffect, useRef } from 'react';
import { Icons } from '../../constants';

const IDLE_MS = 2000;

/**
 * Full screen on a big screen (docs/specs/desktop.md): the browser's own, so the post has the whole monitor, and a
 * way out for a touch screen, which has no Escape key. What it hides and where the post goes is CSS (`[data-full]`, src/index.css). With the mouse still for a
 * moment the controls and the pointer hide too.
 */
const FullScreen: React.FC<{ onLeave: () => void }> = ({ onLeave }) => {
    const leave = useRef(onLeave);
    leave.current = onLeave;
    useEffect(() => {
        const root = document.documentElement;
        let gone = false, entered = false;
        const exit = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
        // Not allowed or not there (an iPad's app, a frame): the whole window, then.
        root.requestFullscreen?.().then(() => { entered = true; if (gone) exit(); }).catch(() => {});
        // Left with the browser's own Escape or F11.
        const onChange = () => { if (entered && !document.fullscreenElement) leave.current(); };
        document.addEventListener('fullscreenchange', onChange);
        let timer: ReturnType<typeof setTimeout>;
        const awake = () => {
            root.removeAttribute('data-idle');
            clearTimeout(timer);
            timer = setTimeout(() => root.setAttribute('data-idle', ''), IDLE_MS);
        };
        awake();
        window.addEventListener('pointermove', awake);
        window.addEventListener('pointerdown', awake);
        return () => {
            gone = true;
            document.removeEventListener('fullscreenchange', onChange);
            window.removeEventListener('pointermove', awake);
            window.removeEventListener('pointerdown', awake);
            clearTimeout(timer);
            root.removeAttribute('data-idle');
            if (entered) exit();
        };
    }, []);
    return (
        <button data-full-control aria-label="Exit full screen" title="Exit full screen (Esc)" onClick={() => onLeave()}
            className="hidden pointer-coarse:flex absolute right-5 top-5 z-[500] w-12 h-12 items-center justify-center rounded-full bg-black/60 border border-white/15 text-white hover:bg-white/20 active:scale-90">
            <Icons.X size={20} />
        </button>
    );
};
export default FullScreen;
