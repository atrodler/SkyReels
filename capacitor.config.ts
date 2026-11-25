import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.skyreels.app',
  appName: 'SkyReels',
  webDir: 'dist',
  plugins: {
    SplashScreen: {
      launchAutoHide: false,           // We hide it manually after feed loads
      backgroundColor: '#000000',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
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
