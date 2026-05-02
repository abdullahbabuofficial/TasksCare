import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Gradle project lives under `mobile/android` so the web app and CI stay at
 * the repo root while the native shell is clearly separated.
 */
const config: CapacitorConfig = {
  appId: "app.taskscare.mobile",
  appName: "TasksCare",
  webDir: "dist",
  android: {
    path: "mobile/android",
  },
  server: {
    androidScheme: "https",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: false,
      backgroundColor: "#0f172a",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#0f172a",
    },
  },
};

export default config;
