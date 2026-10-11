import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.traqproof.mobile",
  appName: "TraqProof",
  webDir: "native-assets",
  server: {
    url: "https://proof-bound-tasks.lovable.app",
    cleartext: false,
  },
  plugins: {
    LocalNotifications: {
      sound: "traqproof_alarm.wav",
      iconColor: "#1f6f5c",
    },
  },
};

export default config;
