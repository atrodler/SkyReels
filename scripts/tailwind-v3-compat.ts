/**
 * PostCSS step after Tailwind v4 (vite.config.ts): makes the few utilities whose meaning changed in v4 draw exactly
 * what they drew with Tailwind v3, which the app was designed with (checked class by class, docs/plans/modernization-1.0.md).
 *
 * - translate-*, scale-*, rotate-*, `transform`: v4 uses the separate CSS `translate` / `scale` / `rotate` properties,
 *   which ADD to an inline `style.transform` or a keyframe transform. In v3 they were part of `transform`, so an inline
 *   transform (drawer drag, card flights) or an animation replaced them. Back to v3's single `transform`.
 * - transition, transition-colors, transition-transform: v3's property lists (v4 also animates gradients, outline,
 *   display...).
 * - space-x/y-*, divide-*: v4 puts the gap AFTER every child but the last (`:where(.space-y-4 > :not(:last-child))`,
 *   no specificity); v3 put it BEFORE every child but the first (`.space-y-4 > :not([hidden]) ~ :not([hidden])`), which
 *   also works when the first child is inline (a label) and overrides the children's own margins, as before.
 * - drop-shadow with two shadows (v3 `drop-shadow`, `-md`, `-lg`, `-xl`): v4 4.3 wraps both in one `drop-shadow()`,
 *   which is invalid; use the per-shadow list it already computes.
 */
const V3_TRANSFORM =
    'translate(var(--tw-translate-x), var(--tw-translate-y)) rotate(var(--tw-rotate)) ' +
    'skewX(var(--tw-skew-x, 0)) skewY(var(--tw-skew-y, 0)) scaleX(var(--tw-scale-x)) scaleY(var(--tw-scale-y))';

/** v4 → v3: the gap moves from the end side to the start side. */
const SWAP_SIDE: Record<string, string> = {
    'margin-block-start': 'margin-block-end', 'margin-block-end': 'margin-block-start',
    'margin-inline-start': 'margin-inline-end', 'margin-inline-end': 'margin-inline-start',
    'border-top-width': 'border-bottom-width', 'border-bottom-width': 'border-top-width',
    'border-inline-start-width': 'border-inline-end-width', 'border-inline-end-width': 'border-inline-start-width',
};
const BETWEEN_CHILDREN = /:where\(([^()]*?)\s*>\s*:not\(:last-child\)\)/g;

const V3_TRANSITIONS: Record<string, string> = {
    transition: 'color, background-color, border-color, text-decoration-color, fill, stroke, opacity, box-shadow, transform, filter, backdrop-filter',
    'transition-colors': 'color, background-color, border-color, text-decoration-color, fill, stroke',
    'transition-transform': 'transform',
};

/** The utility's name without its variants: `.md\:hover\:transition:hover` → `transition`. */
const utilityName = (selector: string) => /\.((?:\\.|[\w-])+)/.exec(selector)?.[1]?.replace(/\\/g, '').split(':').pop();

export const tailwindV3Compat = () => ({
    postcssPlugin: 'tailwind-v3-compat',
    Once(root: any) {
        root.walkRules((rule: any) => {
            if (BETWEEN_CHILDREN.test(rule.selector)) {
                BETWEEN_CHILDREN.lastIndex = 0;
                rule.selector = rule.selector.replace(BETWEEN_CHILDREN, '$1 > :not([hidden]) ~ :not([hidden])');
                rule.each((decl: any) => { if (decl.type === 'decl' && SWAP_SIDE[decl.prop]) decl.prop = SWAP_SIDE[decl.prop]; });
            }
            BETWEEN_CHILDREN.lastIndex = 0;
            rule.walkDecls((decl: any) => {
                if (decl.parent !== rule) return;
                const { prop, value } = decl;
                if (prop === 'translate' && value.startsWith('var(--tw-translate-x)')) {
                    decl.replaceWith({ prop: 'transform', value: V3_TRANSFORM, source: decl.source });
                } else if (prop === 'scale') {
                    if (!value.startsWith('var(--tw-scale-x)')) { // scale-[0.97]
                        const [x, y = x] = value.split(/\s+/);
                        decl.cloneBefore({ prop: '--tw-scale-x', value: x });
                        decl.cloneBefore({ prop: '--tw-scale-y', value: y });
                    }
                    decl.replaceWith({ prop: 'transform', value: V3_TRANSFORM, source: decl.source });
                } else if (prop === 'rotate') {
                    decl.cloneBefore({ prop: '--tw-rotate', value });
                    decl.replaceWith({ prop: 'transform', value: V3_TRANSFORM, source: decl.source });
                } else if (prop === 'transform' && value.startsWith('var(--tw-rotate-x')) {
                    decl.value = V3_TRANSFORM; // the bare `transform` class
                } else if (/^--tw-scale-[xyz]$/.test(prop) && /^-?[\d.]+%$/.test(value)) {
                    decl.value = String(parseFloat(value) / 100); // v4 writes 95%, v3 0.95
                } else if (prop === 'transition-property') {
                    const name = utilityName(rule.selector);
                    if (name && V3_TRANSITIONS[name]) decl.value = V3_TRANSITIONS[name];
                } else if (prop === '--tw-drop-shadow' && /^drop-shadow\(var\(--drop-shadow/.test(value)) {
                    const size = rule.nodes.find((n: any) => n.prop === '--tw-drop-shadow-size');
                    if (size) decl.value = size.value;
                }
            });
        });
        // The variables the v3 transform reads, registered like v4 does (not inherited, with v3's start values), in
        // case no utility registered them yet.
        for (const [name, initial] of [['translate-x', '0'], ['translate-y', '0'], ['rotate', '0'], ['scale-x', '1'], ['scale-y', '1']]) {
            const source = root.first?.source; // new nodes keep a source, or Vite warns
            root.append({ name: 'property', params: `--tw-${name}`, source });
            root.last.append({ prop: 'syntax', value: '"*"', source }, { prop: 'inherits', value: 'false', source }, { prop: 'initial-value', value: initial, source });
        }
    },
});
tailwindV3Compat.postcss = true;
