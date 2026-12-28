/** How bright a loaded picture is, 0..1 (its brightest quarter, from an 8×8 copy). `null` = it can't be read. */
export const brightness = (img: HTMLImageElement) => {
    try {
        const c = document.createElement('canvas');
        c.width = c.height = 8;
        const ctx = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
        ctx.drawImage(img, 0, 0, 8, 8);
        const d = ctx.getImageData(0, 0, 8, 8).data;
        const all: number[] = [];
        for (let k = 0; k < d.length; k += 4) all.push((0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) / 255);
        all.sort((a, b) => b - a);
        return all.slice(0, 16).reduce((a, b) => a + b, 0) / 16;
    } catch { return null; }
};
/** Under this a picture is black to the eye: a header made of it would look empty. */
export const ALMOST_BLACK = 0.07;
