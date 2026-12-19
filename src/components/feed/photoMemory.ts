/** Pictures already loaded in this visit: a thread's next post shows its photo at once, with no fade from black. */
export const loadedSrcs = new Set<string>();
/** The shape (width / height) each loaded photo really has, so a thread's neighbour post is drawn the same size
 *  as once it settles. */
export const srcShapes = new Map<string, number>();
export const rememberPhoto = (img: HTMLImageElement) => {
    const src = img.getAttribute('src');
    if (!src) return;
    loadedSrcs.add(src);
    if (img.naturalWidth && img.naturalHeight) srcShapes.set(src, img.naturalWidth / img.naturalHeight);
};
