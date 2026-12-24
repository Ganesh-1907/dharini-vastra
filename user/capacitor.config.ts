import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.dharinivastra.app', appName: 'Dharini Vastra', webDir: 'dist', backgroundColor: '#FDF6E9',
  // A build for testing against a computer on the same Wi-Fi may use http. Store builds never do.
  server: process.env.CAP_ALLOW_HTTP === 'true' ? { androidScheme: 'http', cleartext: true } : { androidScheme: 'https' },
  plugins: {
    SplashScreen: { launchAutoHide: false, backgroundColor: '#FDF6E9', showSpinner: false },
    Keyboard: { resizeOnFullScreen: true },
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
  },
};
export default config;
