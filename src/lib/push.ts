import { supabase } from "@/integrations/supabase/client";

export type PushResult = "registered" | "not-configured" | "unsupported" | "open-in-new-tab" | "denied";

// Call from a click handler.
export async function enablePush(): Promise<PushResult> {
  const appId = import.meta.env['VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_APP_ID'] as string | undefined;
  const vapidKey = import.meta.env['VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_VAPID_KEY'] as string | undefined;
  const config = {
    apiKey: (import.meta.env['VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_WEB_API_KEY'] as string | undefined) ?? "",
    projectId: (import.meta.env['VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_PROJECT_ID'] as string | undefined) ?? "",
    appId: appId ?? "",
    messagingSenderId: appId?.split(":")[1] ?? "",
  };
  if (!config.apiKey || !config.projectId || !appId || !vapidKey || !config.messagingSenderId) return "not-configured";
  const { initializeApp, getApps } = await import("firebase/app");
  const { getMessaging, getToken, isSupported } = await import("firebase/messaging");
  if (!("Notification" in window) || !(await isSupported())) return "unsupported";
  if (window.top !== window.self) return "open-in-new-tab";
  const permission = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  const reg = await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${new URLSearchParams(config).toString()}`);
  const app = getApps()[0] ?? initializeApp(config);
  const token = await getToken(getMessaging(app), { vapidKey, serviceWorkerRegistration: reg });
  if (!token) return "denied";
  const { data } = await supabase.auth.getUser();
  if (data.user) await supabase.from("push_tokens").upsert({ token, user_id: data.user.id }, { onConflict: "token", ignoreDuplicates: true });
  return "registered";
}

export const pushMessages: Record<PushResult, string> = {
  registered: "Closed-app alerts are on for this device.",
  "not-configured": "Notifications aren't set up yet.",
  unsupported: "This browser can't receive closed-app alerts. On iPhone, add TraqProof to your Home Screen first.",
  "open-in-new-tab": "Open TraqProof in its own tab (or the installed app) to turn on alerts.",
  denied: "Notifications are blocked. Allow them in your browser's site settings.",
};
