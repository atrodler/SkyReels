import { useEffect, useState } from 'react';

/**
 * How much of the bottom of the page the on-screen keyboard covers (px), so a
 * bottom sheet can sit on top of it. Phone browsers keep the page's size when
 * the keyboard opens and only shrink the "visual viewport"; the Android app
 * resizes the page instead, and this stays 0 there.
 */
export const useKeyboardInset = (enabled = true) => {
    const [inset, setInset] = useState(0);
    useEffect(() => {
        const vv = window.visualViewport;
        if (!enabled || !vv) { setInset(0); return; }
        const update = () => {
            const covered = window.innerHeight - vv.height - vv.offsetTop;
            setInset(covered > 60 ? Math.round(covered) : 0);
        };
        update();
        vv.addEventListener('resize', update);
        vv.addEventListener('scroll', update);
        return () => { vv.removeEventListener('resize', update); vv.removeEventListener('scroll', update); };
    }, [enabled]);
    return inset;
};
