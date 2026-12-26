import React, { useLayoutEffect, useRef, useState } from 'react';
import { linkifyText } from '../../utils/richtext';
import type { Post } from '../../types';
import { TEXT_SPACING_FACTORS, type TextPostAlign, type TextPostSize, type TextPostSpacing, type TextPostStyle } from '../../utils/deviceSettings';
import { loadTextFont, textBackgroundFor, textFontFor, textInkFor, TEXT_SIZE_CAPS } from '../../utils/textFonts';

/**
 * A text-only post's middle in the full post view (owner 2026-12-15, docs/specs/feed.md "Text-only posts",
 * mockups docs/history/design/text-posts/): three styles (each with its font) on a background colour chosen in Settings;
 * the words are black or white, whichever contrasts more.
 * The words fill the free space between the top buttons and the author line, the whole width: the
 * largest size that fits, so a 300-character post still fits and a short one grows.
 */
const STYLES: Record<TextPostStyle, { fallback: string; lineHeight: number; max: number; tracking: string }> = {
    sans: { fallback: 'sans-serif', lineHeight: 1.12, max: 46, tracking: '-0.01em' },
    serif: { fallback: 'Georgia, serif', lineHeight: 1.1, max: 50, tracking: '0' },
    mono: { fallback: 'monospace', lineHeight: 1.25, max: 38, tracking: '0' },
};
const MIN_SIZE = 12;
/** A faint paper grain over every background. */
const GRAIN = `url("data:image/svg+xml;utf8,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .5 0'/></filter><rect width='160' height='160' filter='url(#n)'/></svg>")}")`;

/** Where the words go while the post's buttons show: under the top buttons, above the author line, the whole
 *  width (owner 2026-12-15); beside the actions column the lines are shorter. */
const TOP = 'calc(72px + env(safe-area-inset-top, 0px))';
const LEFT = 18;
const RIGHT = 18;
/** How much the lines beside the actions column give way (the column + a small gap, from the words' right edge). */
const ACTIONS_CLEAR = 44;
/** In full screen (no buttons): this far from the box's edges. */
const FOCUS_PAD = 24;
/** From this width (px) a card is a big screen's. */
const WIDE_CARD = 700;

interface Props {
    post: Post;
    /** The post on screen (its links answer taps). A thread's neighbour sliding in is not. */
    live: boolean;
    textStyle: TextPostStyle;
    align: TextPostAlign;
    /** The font chosen for this style in Settings (its family; none = the style's own). */
    fontFamily?: string;
    textSize?: TextPostSize;
    /** Settings → Text Posts Style → Line Spacing. */
    lineSpacing?: TextPostSpacing;
    /** The background colour's id (Settings → Text Posts → Background). */
    background?: string;
    /** The post's size (px): the background keeps it, so full screen only trims it (no redraw per frame). */
    width: number;
    height: number;
    /** Room under the words: the author line, the dock... (px). */
    bottom: number;
    /** Full screen: the box's final size, so the words fit it at once. */
    focus?: { w: number; h: number } | null;
    onHandleClick?: (handle: string) => void;
    onTagClick?: (tag: string) => void;
}

const TextPostCard: React.FC<Props> = ({ post, live, textStyle, align, fontFamily, textSize = 'fill', lineSpacing = 'normal', background, width, height, bottom, focus, onHandleClick, onTagClick }) => {
    const st = STYLES[textStyle] ?? STYLES.sans;
    const font = textFontFor(textStyle, fontFamily);
    const family = `'${font.family}', ${st.fallback}`;
    const lineHeight = +(st.lineHeight * (TEXT_SPACING_FACTORS[lineSpacing] ?? 1)).toFixed(3);
    // A wide card (big screens) has room for bigger words.
    const biggest = Math.round(st.max * (width >= WIDE_CARD ? 1.5 : 1));
    const max = textSize === 'fill' ? biggest : Math.min(biggest, TEXT_SIZE_CAPS[textSize]);
    // A font chosen in Settings loads when first needed; the words are fitted again once it can be drawn.
    const [fontVersion, setFontVersion] = useState(0);
    useLayoutEffect(() => {
        let alive = true;
        loadTextFont(font).then(() => { if (alive) setFontVersion((v) => v + 1); });
        return () => { alive = false; };
    }, [font.family]);
    const bg = textBackgroundFor(background);
    const { ink, light } = textInkFor(bg.color);
    const boxRef = useRef<HTMLDivElement>(null);
    const textRef = useRef<HTMLParagraphElement>(null);
    const gapRef = useRef<HTMLSpanElement>(null);
    const sideRef = useRef<HTMLSpanElement>(null);
    const [size, setSize] = useState(max);
    const [fontsReady, setFontsReady] = useState(() => typeof document === 'undefined' || !document.fonts || document.fonts.status === 'loaded');
    useLayoutEffect(() => {
        if (fontsReady || !document.fonts) return;
        let alive = true;
        document.fonts.ready.then(() => { if (alive) setFontsReady(true); });
        return () => { alive = false; };
    }, [fontsReady]);

    // The largest whole size that fits (a binary search: a few layouts of one paragraph), centred in its box.
    // Beside the actions column the lines get shorter (two floats), so the words never pass under the buttons
    // (owner 2026-12-15: the whole width, the buttons' side included).
    const fw = focus?.w ?? 0, fh = focus?.h ?? 0;
    useLayoutEffect(() => {
        const box = boxRef.current, p = textRef.current, gap = gapRef.current, side = sideRef.current;
        if (!box || !p || !gap || !side || !box.clientHeight || !box.clientWidth) return;
        const H = box.clientHeight;
        // On a big screen they are beside the card, not over it.
        const actions = focus || box.closest('[data-post-card]') ? null : box.closest('.snap-start')?.querySelector('[aria-label="More options"]');
        // From the box's top to where the actions column starts (none in full screen).
        const actionsAt = actions ? actions.getBoundingClientRect().top - box.getBoundingClientRect().top - 6 : Infinity;
        side.style.display = actions ? '' : 'none';
        const place = (s: number) => {
            p.style.fontSize = `${s}px`;
            let off = 0;
            for (let i = 0; i < 3; i++) {
                box.style.paddingTop = `${off}px`;
                gap.style.height = `${Number.isFinite(actionsAt) ? Math.max(0, actionsAt - off) : 0}px`;
                off = Math.max(0, Math.floor((H - p.offsetHeight) / 2));
            }
            box.style.paddingTop = `${off}px`;
            gap.style.height = `${Number.isFinite(actionsAt) ? Math.max(0, actionsAt - off) : 0}px`;
            return off;
        };
        const fits = (s: number) => { const off = place(s); return off + p.offsetHeight <= H && p.scrollWidth <= p.clientWidth + 1; };
        let lo = Math.min(MIN_SIZE, max), hi = max;
        if (fits(hi)) lo = hi;
        else {
            while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid; }
        }
        place(lo);
        setSize(lo);
    }, [post.text, post.tags.join(' '), textStyle, align, width, height, bottom, fw, fh, fontsReady, max, family, fontVersion, lineHeight]);

    const box: React.CSSProperties = focus
        ? { left: '50%', top: '50%', width: Math.max(0, focus.w - FOCUS_PAD * 2), height: Math.max(0, focus.h - FOCUS_PAD * 2), transform: 'translate(-50%, -50%)' }
        : { left: LEFT, right: RIGHT, top: TOP, bottom };
    const tags = post.tags.filter((t) => !post.text.toLowerCase().includes(`#${t.toLowerCase()}`));

    return (
        <div data-text-post={textStyle} data-text-align={align} data-text-background={bg.id} data-text-light={light ? '' : undefined} className="w-full h-full relative overflow-hidden bg-black">
            {/* Post-sized and centred, so the full screen animation only trims it. */}
            <div aria-hidden className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none overflow-hidden" style={{ width: width || '100%', height: height || '100%', background: bg.color }}>
                <div data-text-grain className="absolute inset-0" style={{ backgroundImage: GRAIN, opacity: light ? 0.1 : 0.125, mixBlendMode: light ? 'multiply' : 'screen', filter: light ? 'invert(1)' : undefined }} />
            </div>
            {/* The words' frame is post-sized and centred too (owner 2026-12-20): leaving full screen the post's box grows
                for 600 ms, and words placed against it were fitted to its size halfway (smaller, off-centre) and
                wrapped again on every frame (a flicker). Against this frame they keep their final size and are only trimmed. */}
            <div data-text-frame className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none" style={{ width: width || '100%', height: height || '100%' }}>
            <div className="absolute flex flex-col pointer-events-none" style={box}>
                {/* Serif's quote mark: always at the top left, whatever the alignment, on a layer of its own under the
                    words — they take the whole space and may sit over it (owner 2026-12-17). */}
                {textStyle === 'serif' && (
                    <div aria-hidden data-text-quote className="absolute leading-none select-none" style={{ left: -4, top: -8, color: ink, opacity: 0.45, fontFamily: family, fontSize: 96, height: 54 }}>“</div>
                )}
                <div ref={boxRef} className="relative flex-1 min-h-0 overflow-hidden">
                    {/* Keep the lines clear of the actions column: nothing beside the words above it, its width below. */}
                    <span ref={gapRef} aria-hidden className="float-right w-0" />
                    <span ref={sideRef} aria-hidden className="float-right clear-right" style={{ width: ACTIONS_CLEAR, height: 4000 }} />
                    <p
                        ref={textRef}
                        data-text-size={size}
                        lang={post.langs?.[0] || undefined}
                        className={`whitespace-pre-line [overflow-wrap:anywhere] ${live ? '[&_a]:pointer-events-auto [&_span]:pointer-events-auto' : ''}`}
                        data-text-font={font.family} style={{ fontFamily: family, fontWeight: font.weight, lineHeight, letterSpacing: st.tracking, color: ink, fontSize: size, textAlign: align, hyphens: align === 'justify' ? 'auto' : 'manual', WebkitHyphens: align === 'justify' ? 'auto' : 'manual' } as React.CSSProperties}
                    >
                        {linkifyText(post.text, onHandleClick, post.facets, onTagClick)}
                        {tags.map((tag) => <span key={tag} style={{ opacity: 0.7 }}> #{tag}</span>)}
                    </p>
                </div>
            </div>
            </div>
        </div>
    );
};

export default TextPostCard;
