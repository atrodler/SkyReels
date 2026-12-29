# App icons

The logo, favicon, PWA and Android icons.

**Code:** `src/components/app/AppLogo.tsx` (the logo in the app), `scripts/make-icons.mjs` (writes every icon file), `public/` (`favicon.svg`, `icon-*`, `apple-touch-icon.png`, `manifest.webmanifest`), `android/app/src/main/res/` (launcher icons).
**Designs:** `docs/history/design/share/logos-2.png`.

## App icon suite (`src/components/app/AppLogo.tsx`)

Owner 2026-12-06 (`docs/history/design/share/logos-2.png`), all from the login page's cloud (lucide "cloud" path, `CLOUD_PATH`): **main** = blue → violet gradient tile (`#3b82f6` → `#7c3aed`) with the cloud as a white outline (login page, app icon, favicon); for small places **black** / **white** tiles and the **cloud** alone (`currentColor`), each solid or outline (`<AppLogo variant outline />`, `<Cloud />`). The outline gets thicker below 30 px. `scripts/make-icons.mjs` writes `public/favicon.svg`, `icon-192/512` (.png/.webp), `icon-maskable-*`, `apple-touch-icon.png` and the Android launcher icons (adaptive background = the gradient in `drawable/ic_launcher_background.xml`); rerun it after changing the logo, and bump `CACHE_NAME` in `public/sw.js`.

The browser tab's icon on a big screen has a red dot while something is unread: `public/favicon-unread.svg` (the same icon plus the dot; change both).

## Android themed icons and icon packs (owner 2026-12-13)

The owner wants icon pack apps (e.g. *Icon Pack Studio*) and Android 13+ themed icons to restyle SkyReels like other apps. Those apps restyle the icon's **monochrome layer** (the glyph alone) instead of the full picture.
- **Installed from Chrome (WebAPK):** the manifest lists `icon-monochrome-192/512.png` (`purpose: "monochrome"`, the cloud alone in white on transparent, in the maskable safe area). A web manifest can only hold pictures, never a vector; whether Android uses this layer depends on Chrome's WebAPK, which we can't check here — reinstall the app to pick it up.
- **Android app (Capacitor):** the adaptive icon (`mipmap-anydpi-v26/ic_launcher*.xml`) uses the cloud as a real vector, `drawable/ic_launcher_cloud.xml`, for both its foreground and its `<monochrome>` layer, over the gradient background.
All written by `scripts/make-icons.mjs`.
