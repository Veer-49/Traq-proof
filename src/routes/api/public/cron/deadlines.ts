import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

const GATEWAY_URL = "https://connector-gateway.lovable.dev/firebase_messaging";

async function sendPush(token: string, title: string, body: string, taskId: string) {
  const res = await fetch(`${GATEWAY_URL}/v1/projects/_/messages:send`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env["LOVABLE_API_KEY"]}`,
      "X-Connection-Api-Key": process.env["FIREBASE_MESSAGING_API_KEY"]!,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      message: {
        token,
        notification: { title, body },
        data: { taskId, path: "/" },
        webpush: { headers: { Urgency: "high" }, notification: { requireInteraction: true, tag: taskId, vibrate: [400, 200, 400, 200, 400] } },
        android: { priority: "high" },
        apns: { headers: { "apns-priority": "10" }, payload: { aps: { sound: "default", "interruption-level": "time-sensitive" } } },
      },
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    console.error(`Push failed [${res.status}]: ${text}`);
    return res.status === 404 || res.status === 400 ? "stale" : "error";
  }
  return "ok";
}

export const Route = createFileRoute("/api/public/cron/deadlines")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");

        await db.rpc("evaluate_all_deadlines");
        const now = Date.now();
        const soon = new Date(now + 15 * 60_000).toISOString();
        const nowIso = new Date(now).toISOString();
        const dayAgo = new Date(now - 86_400_000).toISOString();

        const [reminders, due, missed] = await Promise.all([
          db.from("tasks").select("id,title,created_by").eq("status", "pending").eq("alarm_enabled", true).is("reminder_push_at", null).gt("deadline", nowIso).lte("deadline", soon),
          db.from("tasks").select("id,title,created_by").eq("status", "pending").eq("alarm_enabled", true).is("due_push_at", null).lte("deadline", nowIso),
          db.from("tasks").select("id,title,created_by").eq("status", "missed").eq("alarm_enabled", true).is("missed_push_at", null).gte("missed_at", dayAgo),
        ]);

        const jobs: { col: "reminder_push_at" | "due_push_at" | "missed_push_at"; rows: { id: string; title: string; created_by: string }[]; title: (t: string) => string; body: string }[] = [
          { col: "reminder_push_at", rows: reminders.data ?? [], title: (t) => `${t} is due in 15 minutes`, body: "Get ready to upload your proof." },
          { col: "due_push_at", rows: due.data ?? [], title: (t) => `${t} is due now`, body: "Upload your proof before the grace period ends." },
          { col: "missed_push_at", rows: missed.data ?? [], title: (t) => `${t} was missed`, body: "No proof received. Task marked as missed." },
        ];

        let sent = 0;
        for (const job of jobs) {
          for (const task of job.rows) {
            await db.from("tasks").update({ [job.col]: nowIso } as Record<"due_push_at", string>).eq("id", task.id);
            const { data: tokens } = await db.from("push_tokens").select("token").eq("user_id", task.created_by);
            for (const { token } of tokens ?? []) {
              const r = await sendPush(token, job.title(task.title), job.body, task.id);
              if (r === "stale") await db.from("push_tokens").delete().eq("token", token);
              if (r === "ok") sent++;
            }
          }
        }
        return Response.json({ sent });
      },
    },
  },
});
