import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.skyreels.app',
  appName: 'SkyReels',
  webDir: 'dist',
  plugins: {
    SplashScreen: {
      // The app hides it when it has something to show (useHomeFeed.ts); by itself after 5 s if that never happens,
      // so it can't stay black (2026-12-28).
      launchAutoHide: true,
      launchShowDuration: 5000,
      backgroundColor: '#000000',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    // The app is drawn behind the phone's own bars and leaves them room itself (docs/specs/navigation.md, *The phone's
    // bars*). DARK = light icons on both, whatever the phone's theme.
    SystemBars: {
      style: 'DARK',
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover',
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#00000000',    // Transparent
      overlaysWebView: true,
    },
  },
  // Uncomment for live-reload during development:
  // server: {
  //   url: 'http://192.168.x.x:3000',
  //   cleartext: true,
  // },
};

export default config;
