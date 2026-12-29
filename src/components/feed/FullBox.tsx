import React from 'react';
import { FOCUS_EASE, FOCUS_MS, fullBox } from './postLayout';
import { FocusAura } from './PostOverlays';

/** What one picture, video or card needs to be drawn in the phone's full screen or out of it. */
export interface FullScreen {
    /** The post's size: the screen's. */
    screen: { width: number; height: number };
    on: boolean;
    /** Only while it is going in or out: whatever else changes (the next post of a thread, a shape just learned)
     *  is in its place at once, with no animation of its own (owner 2026-12-29). */
    moves: boolean;
}

/**
 * The phone's full screen around one middle (docs/specs/feed.md, *Fullscreen*): its box with round corners and the
 * coloured light, which grow back to the whole post outside full screen. Each photo of a carousel and each post of a
 * thread has its own, so they are moved through already in full screen (owner 2026-12-29); until then one box stayed in
 * the middle and took each one's shape. `whole`: a photo that is scaled itself (`PhotoFrame`), so nothing changes size.
 */
export const FullBox: React.FC<{ shape: number; full: FullScreen; whole: boolean; children: React.ReactNode }> = ({ shape, full: { screen, on, moves }, whole, children }) => {
    const { w, h } = fullBox(shape, screen);
    const transition = moves ? `all ${FOCUS_MS}ms ${FOCUS_EASE}` : 'none';
    const known = w > 0 && h > 0;
    // Owner 2026-12-14: out of full screen the light is scaled up to the whole post (a transform: never redrawn), so
    // going in it shrinks with the photo on the same curve.
    const light: React.CSSProperties = {
        left: '50%', top: '50%', width: `${w}px`, height: `${h}px`,
        transform: `translate(-50%, -50%)${!on && known ? ` scale(${screen.width / w}, ${screen.height / h})` : ''}`,
    };
    const boxed = on && !whole && known;
    return (
        <>
            {known && <FocusAura kind="behind" style={light} transition={transition} isFocused={on} />}
            <div data-full-box className={`relative z-10 flex-shrink-0 overflow-hidden flex items-center justify-center ${whole ? '' : 'bg-black'} ${boxed ? 'rounded-[28px]' : 'rounded-none'}`}
                style={{ width: boxed ? `${w}px` : '100%', height: boxed ? `${h}px` : '100%', transition }}>
                {children}
            </div>
            {known && <FocusAura kind="border" style={light} transition={transition} isFocused={on} />}
        </>
    );
};
