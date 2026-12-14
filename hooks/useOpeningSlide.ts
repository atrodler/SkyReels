import { useLayoutEffect } from 'react';

/**
 * Starts a drawer's opening slide in the same frame the drawer appears.
 *
 * Drawers used to wait two animation frames (double requestAnimationFrame)
 * before starting: on a phone those frames are slow right after opening, so
 * the drawer appeared late and its first step jumped. Closing never waited,
 * which is why it looked smooth. Here the closed position is computed first
 * (forced style recalculation), then the drawer is told to open before the
 * browser paints, so the slide starts from the very first frame.
 *
 * `opening`: the drawer is open AND already in the DOM (`isOpen && isRendered`).
 */
export const useOpeningSlide = (opening: boolean, isAnimating: boolean, setIsAnimating: (value: boolean) => void) => {
    useLayoutEffect(() => {
        if (!opening || isAnimating) return;
        void document.body.offsetHeight; // the transition needs a "from" value
        setIsAnimating(true);
    }, [opening, isAnimating]);
};
