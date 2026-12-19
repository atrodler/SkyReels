// Builds every app icon from the SkyReels logo (owner 2026-12-06, docs/design/share/logos-2.png):
// the login page's cloud (lucide "cloud") as an outline on a blue → violet gradient.
// Writes public/favicon.svg, public/icon-*.png/.webp (+ maskable) and the Android launcher icons.
// Run: node scripts/make-icons.mjs   (keep CLOUD_PATH / colors in sync with components/app/AppLogo.tsx)
import sharp from 'sharp';
import { writeFileSync, mkdirSync } from 'fs';
import { join } from 'path';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const CLOUD = 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z';
const FROM = '#3b82f6', TO = '#7c3aed';

/** size: canvas; box: the cloud's 24-unit box as a share of it; shape: 'tile' | 'circle' | 'full' | 'none'. */
const svg = ({ size = 512, box = 0.56, shape = 'tile', stroke = 1.6 }) => {
    const b = size * box, k = b / 24, off = (size - b) / 2;
    const bg = shape === 'tile' ? `<rect width="${size}" height="${size}" rx="${size * 0.28}" fill="url(#g)"/>`
        : shape === 'circle' ? `<circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="url(#g)"/>`
        : shape === 'full' ? `<rect width="${size}" height="${size}" fill="url(#g)"/>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <defs><linearGradient id="g" x1="0.2" y1="0" x2="0.8" y2="1"><stop offset="0" stop-color="${FROM}"/><stop offset="1" stop-color="${TO}"/></linearGradient></defs>
  ${bg}
  <path transform="translate(${off} ${off}) scale(${k})" d="${CLOUD}" fill="none" stroke="#fff" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;
};
const png = (s, file, size) => sharp(Buffer.from(s)).resize(size, size).png().toFile(file);
const webp = (s, file, size) => sharp(Buffer.from(s)).resize(size, size).webp({ quality: 90 }).toFile(file);

const pub = join(ROOT, 'public');
writeFileSync(join(pub, 'favicon.svg'), svg({ stroke: 2.1 }));
for (const size of [192, 512]) {
    await png(svg({ size }), join(pub, `icon-${size}.png`), size);
    await webp(svg({ size }), join(pub, `icon-${size}.webp`), size);
    // Maskable: full bleed, cloud inside the 80 % safe circle.
    await png(svg({ size, shape: 'full', box: 0.5 }), join(pub, `icon-maskable-${size}.png`), size);
    // Monochrome (Android themed icons, icon packs): the cloud alone, white on transparent, same place as the maskable.
    await png(svg({ size, shape: 'none', box: 0.5 }), join(pub, `icon-monochrome-${size}.png`), size);
}
await png(svg({ size: 180, shape: 'full', box: 0.56, stroke: 1.8 }), join(pub, 'apple-touch-icon.png'), 180);

const res = join(ROOT, 'android/app/src/main/res');
const DENSITIES = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [d, size] of Object.entries(DENSITIES)) {
    const dir = join(res, `mipmap-${d}`);
    mkdirSync(dir, { recursive: true });
    await png(svg({ size: 512, stroke: 1.8 }), join(dir, 'ic_launcher.png'), size);
    await png(svg({ size: 512, shape: 'circle', box: 0.52, stroke: 1.8 }), join(dir, 'ic_launcher_round.png'), size);
    // Adaptive icon foreground: 108 dp canvas, the visible part is the middle 66 dp.
    await png(svg({ size: 432, shape: 'none', box: 0.42, stroke: 1.7 }), join(dir, 'ic_launcher_foreground.png'), size * 2.25);
}
// The cloud as a real vector (VectorDrawable), used as the adaptive icon's foreground and its monochrome layer
// (Android 13+ themed icons; icon pack apps restyle this layer). 108 × 108 canvas, the cloud in the middle 42 %.
{
    const box = 108 * 0.42, k = box / 24, off = (108 - box) / 2;
    const r = (n) => +n.toFixed(3);
    writeFileSync(join(res, 'drawable/ic_launcher_cloud.xml'), `<?xml version="1.0" encoding="utf-8"?>
<!-- SkyReels cloud (scripts/make-icons.mjs): adaptive icon foreground and monochrome layer. -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <group android:translateX="${r(off)}" android:translateY="${r(off)}" android:scaleX="${r(k)}" android:scaleY="${r(k)}">
        <path android:pathData="${CLOUD}" android:fillColor="#00000000" android:strokeColor="#FFFFFFFF"
            android:strokeWidth="1.7" android:strokeLineCap="round" android:strokeLineJoin="round" />
    </group>
</vector>
`);
    const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<!-- scripts/make-icons.mjs -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background"/>
    <foreground android:drawable="@drawable/ic_launcher_cloud"/>
    <monochrome android:drawable="@drawable/ic_launcher_cloud"/>
</adaptive-icon>
`;
    for (const f of ['ic_launcher.xml', 'ic_launcher_round.xml']) writeFileSync(join(res, 'mipmap-anydpi-v26', f), adaptive);
}
console.log('icons written');
