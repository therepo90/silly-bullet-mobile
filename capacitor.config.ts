import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.repogamesstudio.sillybullet',
  appName: 'SillyBullet',
  webDir: 'www',
  backgroundColor: '#14161a',
  plugins: {
    // The app hides it when the saved session has been read.
    SplashScreen: { launchAutoHide: false, backgroundColor: '#14161a' },
    SystemBars: { style: 'DARK' },
    LocalNotifications: { smallIcon: 'ic_stat_bullet', iconColor: '#5fd38d' },
  },
};

export default config;
