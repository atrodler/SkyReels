# App icons

The logo, favicon, PWA and Android icons. Moved from CLAUDE.md on 2026-12-09; keep it up to date when this part of the app changes.

## App icon suite (`components/AppLogo.tsx`)

Owner 2026-12-06 (`docs/design/share/logos-2.png`), all from the login page's cloud (lucide "cloud" path, `CLOUD_PATH`): **main** = blue → violet gradient tile (`#3b82f6` → `#7c3aed`) with the cloud as a white outline (login page, app icon, favicon); for small places **black** / **white** tiles and the **cloud** alone (`currentColor`), each solid or outline (`<AppLogo variant outline />`, `<Cloud />`). The outline gets thicker below 30 px. `scripts/make-icons.mjs` writes `public/favicon.svg`, `icon-192/512` (.png/.webp), `icon-maskable-*`, `apple-touch-icon.png` and the Android launcher icons (adaptive background = the gradient in `drawable/ic_launcher_background.xml`); rerun it after changing the logo, and bump `CACHE_NAME` in `public/sw.js`.
