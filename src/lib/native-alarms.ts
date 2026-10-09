// Schedules real device alarms when TraqProof runs as the installed iOS/Android app.
// The phone's own scheduler fires them, so they ring even when the app is closed.
type AlarmTask = { id: string; title: string; deadline: string; grace_period_minutes: number; status: string; alarm_enabled: boolean };

const CHANNEL = "traqproof-alarms";
const SOUND = "traqproof_alarm.wav";
const MAX_RINGS = 10; // one 28s ring per minute during grace, capped

function baseId(taskId: string) {
  let h = 0;
  for (const c of taskId) h = (h * 31 + c.charCodeAt(0)) | 0;
  return (Math.abs(h) % 100_000) * 20; // 20 slots per task
}

export async function isNativeApp() {
  try {
    // @ts-ignore - Capacitor is only available in native builds
    const { Capacitor } = await import("@capacitor/core");
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function enableNativeAlarms(): Promise<string> {
  if (!(await isNativeApp())) return "Phone alarms work in the installed TraqProof app.";
  try {
    // @ts-ignore - Capacitor is only available in native builds
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const perm = await LocalNotifications.requestPermissions();
    if (perm.display !== "granted") return "Allow notifications for TraqProof in your phone settings.";
    try {
      const exact = await LocalNotifications.checkExactNotificationSetting();
      if (exact.exact_alarm !== "granted") await LocalNotifications.changeExactNotificationSetting();
    } catch { /* iOS has no exact-alarm setting */ }
    return "Phone alarms are on. They ring even when TraqProof is closed.";
  } catch {
    return "Native alarms not available in web browser.";
  }
}

export async function syncNativeAlarms(tasks: AlarmTask[]) {
  if (!(await isNativeApp())) return;
  try {
    // @ts-ignore - Capacitor is only available in native builds
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    if ((await LocalNotifications.checkPermissions()).display !== "granted") return;
    try {
      await LocalNotifications.createChannel({ id: CHANNEL, name: "Task alarms", importance: 5, sound: SOUND, vibration: true, visibility: 1 });
    } catch { /* iOS */ }

    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length) await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });

    const now = Date.now();
    const notifications: import("@capacitor/local-notifications").LocalNotificationSchema[] = [];
    for (const task of tasks) {
      if (!task.alarm_enabled || task.status !== "pending") continue;
      const due = new Date(task.deadline).getTime();
      const graceEnd = due + task.grace_period_minutes * 60_000;
      const id = baseId(task.id);
      const push = (slot: number, at: number, title: string, body: string) => {
        if (at > now) notifications.push({ id: id + slot, title, body, schedule: { at: new Date(at), allowWhileIdle: true }, channelId: CHANNEL, sound: SOUND, extra: { taskId: task.id } });
      };
      push(0, due - 15 * 60_000, `${task.title} is due in 15 minutes`, "Get ready to upload your proof.");
      const rings = Math.min(MAX_RINGS, Math.max(1, task.grace_period_minutes));
      for (let i = 0; i < rings; i++) push(1 + i, due + i * 60_000, `⏰ ${task.title} is due now`, "Open TraqProof and upload your proof.");
      push(19, graceEnd, `${task.title} was missed`, "No proof received. Task marked as missed.");
    }
    if (notifications.length) await LocalNotifications.schedule({ notifications: notifications.slice(0, 60) });
  } catch {
    // Capacitor not available, silently skip
  }
}
