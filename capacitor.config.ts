import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bracketdex.hub',
  appName: 'BracketDex Hub',
  webDir: 'dist',
  // Bundle dist/ into the APK so the app works without relying on Vercel
  // being reachable. Any pushed web update still requires a rebuild-sync.
  android: {
    allowMixedContent: true
  },
  server: {
    androidScheme: 'https',
    hostname: 'bracketdex-hub.vercel.app'
  },
  plugins: {
    CapacitorHttp: {
      enabled: true
    }
  }
};

export default config;
