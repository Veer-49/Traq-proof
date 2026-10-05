import { useEffect, useRef, useState } from "react";
import { BellRing, Camera, X } from "lucide-react";
import { Button } from "@/components/ui/button";

type AlarmTask = { id: string; title: string; deadline: string; grace_period_minutes: number; status: string; alarm_enabled: boolean };
type Ring = { task: AlarmTask; kind: "due" | "missed" };

let ctx: AudioContext | null = null;
function beep() {
  try {
    ctx ??= new AudioContext();
    const now = ctx.currentTime;
    [0, 0.25, 0.5].forEach((offset) => {
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = "square";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.4, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.2);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.2);
    });
  } catch { /* audio blocked until user taps */ }
}

export function unlockAlarmAudio() {
  try { ctx ??= new AudioContext(); void ctx.resume(); } catch { /* ignore */ }
  if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
}

export function AlarmCenter(props: { tasks: AlarmTask[]; onProof: (taskId: string) => void }) {
  const [ring, setRing] = useState<Ring | null>(null);
  const fired = useRef<Set<string>>(new Set());

  useEffect(() => {
    const check = () => {
      const now = Date.now();
      for (const task of props.tasks) {
        if (!task.alarm_enabled) continue;
        const due = new Date(task.deadline).getTime();
        const graceEnd = due + task.grace_period_minutes * 60_000;
        const key = (k: string) => `${task.id}:${k}`;
        let kind: Ring["kind"] | null = null;
        if (task.status === "missed" && now - graceEnd < 10 * 60_000 && !fired.current.has(key("missed"))) kind = "missed";
        else if (task.status === "pending" && now >= due && now < graceEnd && !fired.current.has(key("due"))) kind = "due";
        if (kind) {
          fired.current.add(key(kind));
          setRing({ task, kind });
          if ("Notification" in window && Notification.permission === "granted") {
            new Notification(kind === "due" ? `${task.title} is due now` : `${task.title} was missed`, { body: kind === "due" ? "Upload your proof." : "No proof received. Task marked as missed.", tag: task.id });
          }
          break;
        }
      }
    };
    check();
    const t = window.setInterval(check, 15_000);
    return () => window.clearInterval(t);
  }, [props.tasks]);

  useEffect(() => {
    if (!ring) return;
    const loop = () => { beep(); navigator.vibrate?.([400, 200, 400]); };
    loop();
    const t = window.setInterval(loop, 1500);
    return () => { window.clearInterval(t); navigator.vibrate?.(0); };
  }, [ring]);

  if (!ring) return null;
  return (
    <div role="alertdialog" aria-label="Task alarm" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-background/95 p-8 text-center backdrop-blur-xl">
      <div className="grid h-24 w-24 animate-pulse place-items-center rounded-full bg-destructive/15 text-destructive"><BellRing className="h-12 w-12" /></div>
      <div>
        <p className="text-sm uppercase tracking-widest text-muted-foreground">{ring.kind === "due" ? "Due now" : "Missed"}</p>
        <h2 className="mt-2 text-3xl font-semibold">{ring.task.title}</h2>
        <p className="mt-2 text-muted-foreground">{ring.kind === "due" ? `Upload proof within ${ring.task.grace_period_minutes} min grace.` : "No proof received. Task marked as missed."}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        {ring.kind === "due" && <Button size="lg" onClick={() => { const id = ring.task.id; setRing(null); props.onProof(id); }}><Camera /> Upload proof</Button>}
        <Button size="lg" variant="outline" onClick={() => setRing(null)}><X /> Dismiss</Button>
      </div>
    </div>
  );
}
