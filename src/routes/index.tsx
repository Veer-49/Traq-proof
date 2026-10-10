import { useCallback, useEffect, useMemo, useState } from "react";
import { AlarmCenter, unlockAlarmAudio } from "@/components/AlarmCenter";
import { enablePush, pushMessages } from "@/lib/push";
import { enableNativeAlarms, isNativeApp, syncNativeAlarms } from "@/lib/native-alarms";
import { createFileRoute } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Activity, BellRing, Camera, Check, Clock3, Download, FileCheck2, Filter, History, LayoutDashboard, ListTodo, LoaderCircle, LogOut, Plus, ShieldCheck, User as UserIcon, X } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import type { Tables } from "@/integrations/supabase/types";

type Task = Tables<"tasks">;
type Proof = Tables<"proofs">;
type TaskLog = Tables<"task_logs">;
type AlarmLog = Tables<"alarm_logs">;
type UserProfile = Tables<"user_profiles">;
type Page = "home" | "tasks" | "add" | "history" | "admin";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "TraqProof — Task accountability" },
      { name: "description", content: "A dependable daily log for tasks and proof of completion." },
      { property: "og:title", content: "TraqProof — Task accountability" },
      { property: "og:description", content: "A dependable daily log for tasks and proof of completion." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TraqProof,
});

function TraqProof() {
  const [user, setUser] = useState<User | null>(null);
  const [page, setPage] = useState<Page>("home");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [proofs, setProofs] = useState<Proof[]>([]);
  const [taskLogs, setTaskLogs] = useState<TaskLog[]>([]);
  const [alarmLogs, setAlarmLogs] = useState<AlarmLog[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [authMode, setAuthMode] = useState<"sign-in" | "create">("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskCategory, setTaskCategory] = useState("Personal");
  const [taskDeadline, setTaskDeadline] = useState("");
  const [taskRecurrence, setTaskRecurrence] = useState<"once" | "daily" | "weekly" | "custom">("once");
  const [grace, setGrace] = useState("10");
  const [proofTask, setProofTask] = useState<Task | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreview, setProofPreview] = useState("");
  const [proofUrls, setProofUrls] = useState<Record<string, string>>({});
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallButton, setShowInstallButton] = useState(false);
  const [userProfiles, setUserProfiles] = useState<UserProfile[]>([]);

  const loadData = useCallback(async (activeUser: User) => {
    await supabase.rpc("evaluate_my_deadlines");
    const [taskResult, proofResult, roleResult, assignmentResult] = await Promise.all([
      supabase.from("tasks").select("*").eq("created_by", activeUser.id).order("deadline", { ascending: true }),
      supabase.from("proofs").select("*").order("uploaded_at", { ascending: false }),
      supabase.from("user_roles").select("role").eq("user_id", activeUser.id).maybeSingle(),
      supabase.from("task_assignments").select("task_id").eq("user_id", activeUser.id),
    ]);
    if (taskResult.error) throw taskResult.error;
    if (proofResult.error) throw proofResult.error;
    if (assignmentResult.error) throw assignmentResult.error;
    
    // Load assigned tasks
    const assignedTaskIds = assignmentResult.data?.map(a => a.task_id) ?? [];
    let allTasks = taskResult.data ?? [];
    
    if (assignedTaskIds.length > 0) {
      const assignedTasksResult = await supabase.from("tasks").select("*").in("id", assignedTaskIds).order("deadline", { ascending: true });
      if (assignedTasksResult.error) throw assignedTasksResult.error;
      
      // Merge tasks, avoiding duplicates
      const taskMap = new Map(allTasks.map(t => [t.id, t]));
      assignedTasksResult.data?.forEach(t => taskMap.set(t.id, t));
      allTasks = Array.from(taskMap.values()).sort((a, b) => new Date(a.deadline).getTime() - new Date(b.deadline).getTime());
    }
    
    setTasks(allTasks);
    setProofs(proofResult.data ?? []);
    const admin = roleResult.data?.role === "admin";
    setIsAdmin(admin);
    if (admin) {
      const [taskLogResult, alarmLogResult, profilesResult, rolesResult] = await Promise.all([
        supabase.from("task_logs").select("*").order("event_at", { ascending: false }).limit(100),
        supabase.from("alarm_logs").select("*").order("triggered_at", { ascending: false }).limit(100),
        (supabase.rpc as any)("list_users_for_admin"),
        supabase.from("user_roles").select("user_id, role"),
      ]);
      if (taskLogResult.error) throw taskLogResult.error;
      if (alarmLogResult.error) throw alarmLogResult.error;
      if (profilesResult.error) throw profilesResult.error;
      if (rolesResult.error) throw rolesResult.error;
      setTaskLogs(taskLogResult.data ?? []);
      setAlarmLogs(alarmLogResult.data ?? []);

      // Admin directory of every registered account; email is the fallback when no name was saved
      const directory = (profilesResult.data ?? []) as { user_id: string; full_name: string; email: string }[];
      setUserProfiles(directory.map((row) => ({
        id: row.user_id,
        user_id: row.user_id,
        full_name: row.full_name?.trim() || row.email || row.user_id.slice(0, 8),
      })) as UserProfile[]);
    } else {
      setTaskLogs([]);
      setAlarmLogs([]);
      setUserProfiles([]);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted || !data.session?.user) return;
      setUser(data.session.user);
      try { await loadData(data.session.user); } catch (error) { setNotice(messageOf(error)); }
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const activeUser = session?.user ?? null;
      setUser(activeUser);
      if (activeUser) window.setTimeout(() => loadData(activeUser).catch((error) => setNotice(messageOf(error))), 0);
      else { setTasks([]); setProofs([]); setIsAdmin(false); }
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, [loadData]);

  useEffect(() => { syncNativeAlarms(tasks).catch(() => undefined); }, [tasks]);

  async function handleEnableAlerts() {
    try {
      setNotice(await isNativeApp() ? await enableNativeAlarms() : pushMessages[await enablePush()]);
      await syncNativeAlarms(tasks);
    } catch (e) { setNotice(messageOf(e)); }
  }

  useEffect(() => {
    if (!user) return;
    const refresh = () => loadData(user).catch((error) => setNotice(messageOf(error)));
    const channel = supabase.channel(`taqproof-${user.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "proofs" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "task_logs" }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "alarm_logs" }, refresh)
      .subscribe();
    const timer = window.setInterval(refresh, 60_000);
    return () => { window.clearInterval(timer); void supabase.removeChannel(channel); };
  }, [user, loadData]);

  useEffect(() => () => { if (proofPreview) URL.revokeObjectURL(proofPreview); }, [proofPreview]);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
      setShowInstallButton(true);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  async function handleInstall() {
    if (!deferredPrompt) {
      setNotice("Installation not available. Try adding to home screen from browser menu.");
      return;
    }
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setNotice("App installed successfully!");
      setShowInstallButton(false);
    }
    setDeferredPrompt(null);
  }

  const todayTasks = useMemo(() => tasks.filter((task) => new Date(task.deadline).toDateString() === new Date().toDateString()), [tasks]);
  const completedToday = todayTasks.filter((task) => task.status === "completed").length;
  const pendingToday = todayTasks.filter((task) => ["pending", "overdue"].includes(task.status)).length;
  const missedToday = todayTasks.filter((task) => task.status === "missed").length;
  const completionPercent = todayTasks.length ? Math.round(completedToday / todayTasks.length * 100) : 0;

  async function authenticate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setNotice("");
    try {
      const result = authMode === "create"
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (authMode === "create" && result.data.user && result.data.session) {
        await (supabase.from("user_profiles") as any).insert({ user_id: result.data.user.id, full_name: fullName.trim() });
        await supabase.from("user_roles").insert({ user_id: result.data.user.id, role: "user" });
        setNotice("Account created. Your task log is ready.");
      } else if (authMode === "create") {
        setNotice("Account created. Check your email to confirm your address before signing in.");
      }
    } catch (error) { setNotice(messageOf(error)); }
    finally { setBusy(false); }
  }

  async function createTask(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!user) return;
    setBusy(true); setNotice("");
    try {
      const deadline = new Date(taskDeadline);
      if (Number.isNaN(deadline.valueOf()) || deadline <= new Date()) throw new Error("Choose a deadline in the future.");
      const { error } = await supabase.from("tasks").insert({
        title: taskTitle.trim(), description: taskDescription.trim(), category: taskCategory,
        deadline: deadline.toISOString(), grace_period_minutes: Number(grace), recurrence: taskRecurrence, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (error) throw error;
      setTaskTitle(""); setTaskDescription(""); setTaskDeadline(""); setTaskRecurrence("once"); setPage("tasks");
      await loadData(user); setNotice("Task added to your log.");
    } catch (error) { setNotice(messageOf(error)); }
    finally { setBusy(false); }
  }

  async function createTaskForUser(assignedUserId: string, taskData: any) {
    if (!user) return;
    setBusy(true); setNotice("");
    try {
      const deadline = new Date(taskData.deadline);
      if (Number.isNaN(deadline.valueOf()) || deadline <= new Date()) throw new Error("Choose a deadline in the future.");
      const { error } = await supabase.from("tasks").insert({
        title: taskData.title.trim(),
        description: taskData.description.trim(),
        category: taskData.category,
        deadline: deadline.toISOString(),
        grace_period_minutes: Number(taskData.grace),
        recurrence: taskData.recurrence,
        created_by: user.id,
      });
      if (error) throw error;
      const { data: newTask } = await supabase.from("tasks").select("*").eq("title", taskData.title.trim()).single();
      if (newTask) {
        await supabase.from("task_assignments").insert({ task_id: newTask.id, user_id: assignedUserId });
      }
      await loadData(user); setNotice("Task assigned successfully.");
    } catch (error) { setNotice(messageOf(error)); }
    finally { setBusy(false); }
  }

  async function submitProof() {
    if (!user || !proofTask || !proofFile) return;
    setBusy(true); setNotice("");
    try {
      const ext = proofFile.name.split(".").pop()?.toLowerCase() || "jpg";
      const objectPath = `${user.id}/${new Date().toISOString().slice(0, 10)}/${proofTask.id}_${Date.now()}.${ext}`;
      const upload = await supabase.storage.from("proof-images").upload(objectPath, proofFile, { contentType: proofFile.type, upsert: false });
      if (upload.error) throw upload.error;
      const inserted = await supabase.from("proofs").insert({ task_id: proofTask.id, user_id: user.id, image_path: objectPath });
      if (inserted.error) {
        await supabase.storage.from("proof-images").remove([objectPath]);
        throw inserted.error;
      }
      setProofTask(null); setProofFile(null); setProofPreview("");
      await loadData(user); setNotice("Proof submitted successfully.");
    } catch (error) { setNotice(messageOf(error)); }
    finally { setBusy(false); }
  }

  async function loadProofImage(proof: Proof) {
    const { data, error } = await supabase.storage.from("proof-images").createSignedUrl(proof.image_path, 300);
    if (error) { setNotice("This proof image could not be opened."); return; }
    setProofUrls((previous) => ({ ...previous, [proof.id]: data.signedUrl }));
  }

  async function reviewProof(proof: Proof, status: "verified" | "rejected") {
    const { error } = await supabase.from("proofs").update({ verification_status: status, verified_by: user?.id ?? null, reviewed_at: new Date().toISOString() }).eq("id", proof.id);
    if (error) setNotice(messageOf(error)); else if (user) await loadData(user);
  }

  if (!user) return <AuthScreen email={email} setEmail={setEmail} password={password} setPassword={setPassword} fullName={fullName} setFullName={setFullName} authMode={authMode} setAuthMode={setAuthMode} busy={busy} notice={notice} onSubmit={authenticate} />;

  const navItems: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "home", label: "Home", icon: LayoutDashboard }, { id: "tasks", label: "Tasks", icon: ListTodo },
    { id: "add", label: "Add task", icon: Plus }, { id: "history", label: "History", icon: History },
    ...(isAdmin ? [{ id: "admin" as const, label: "Admin", icon: ShieldCheck }] : []),
  ];

  return <div className="min-h-screen bg-background text-foreground">
    <div className="mx-auto flex min-h-screen max-w-7xl">
      <aside className="hidden w-60 shrink-0 border-r border-border/70 bg-card/50 p-5 lg:flex lg:flex-col">
        <Brand />
        <div className="mt-10 space-y-1">{navItems.map((item) => <NavButton key={item.id} active={page === item.id} label={item.label} icon={item.icon} onClick={() => setPage(item.id)} />)}</div>
        <div className="mt-auto border-t border-border pt-4"><p className="truncate text-sm font-medium">{user.email}</p><Button variant="ghost" className="mt-3 w-full justify-start" onClick={() => supabase.auth.signOut()}><LogOut /> Sign out</Button></div>
      </aside>
      <main className="min-w-0 flex-1 pb-24 lg:pb-8">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-border/70 bg-background/85 px-5 py-4 backdrop-blur-lg md:px-8">
          <div className="lg:hidden"><Brand /></div><p className="hidden text-sm text-muted-foreground lg:block">{new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" }).format(new Date())}</p>
          <div className="ml-auto flex items-center gap-3"><Button variant="outline" size="sm" onClick={() => enablePush().then((r) => setNotice(pushMessages[r])).catch((e) => setNotice(messageOf(e)))}>Enable alerts</Button>{showInstallButton && <Button variant="outline" size="sm" onClick={handleInstall}><Download className="mr-2 h-4 w-4" />Download App</Button>}<span className="hidden text-sm text-muted-foreground sm:block">{user.email}</span><Button variant="outline" size="icon" className="lg:hidden" aria-label="Sign out" onClick={() => supabase.auth.signOut()}><LogOut /></Button></div>
        </header>
        <div className="mx-auto max-w-5xl space-y-7 px-5 py-7 md:px-8 md:py-9" onPointerDown={unlockAlarmAudio}>
          {notice && <div role="status" className="flex items-start justify-between gap-3 rounded-md border border-border bg-card px-4 py-3 text-sm">{notice}<Button variant="ghost" size="icon" className="-my-1 h-7 w-7" aria-label="Dismiss message" onClick={() => setNotice("")}><X /></Button></div>}
          {page === "home" && <HomeView email={user.email ?? ""} tasks={todayTasks} proofs={proofs} completionPercent={completionPercent} completed={completedToday} pending={pendingToday} missed={missedToday} onProof={(task) => setProofTask(task)} onNavigate={setPage} />}
          {page === "tasks" && <TaskList tasks={tasks} proofs={proofs} onProof={(task) => setProofTask(task)} />}
          {page === "add" && <AddTask busy={busy} title={taskTitle} setTitle={setTaskTitle} description={taskDescription} setDescription={setTaskDescription} category={taskCategory} setCategory={setTaskCategory} deadline={taskDeadline} setDeadline={setTaskDeadline} recurrence={taskRecurrence} setRecurrence={setTaskRecurrence} grace={grace} setGrace={setGrace} onSubmit={createTask} />}
          {page === "history" && <HistoryView tasks={tasks} proofs={proofs} urls={proofUrls} onOpen={loadProofImage} />}
          {page === "admin" && isAdmin && <AdminView tasks={tasks} proofs={proofs} taskLogs={taskLogs} alarmLogs={alarmLogs} userProfiles={userProfiles} urls={proofUrls} onOpen={loadProofImage} onReview={reviewProof} onCreateTask={createTaskForUser} />}
          <p className="flex items-center gap-2 text-xs text-muted-foreground"><Clock3 className="h-3.5 w-3.5" /> Scheduled checks can send one-shot phone notifications while closed; they are not a continuous alarm and follow device settings.</p>
        </div>
      </main>
    </div>
    <nav className="fixed inset-x-0 bottom-0 z-20 grid border-t border-border bg-card/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg lg:hidden" style={{ gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))` }}>
      {navItems.map((item) => <NavButton key={item.id} active={page === item.id} label={item.label} icon={item.icon} onClick={() => setPage(item.id)} compact />)}
    </nav>
    <AlarmCenter tasks={tasks} onProof={(id) => { const t = tasks.find((x) => x.id === id); if (t) setProofTask(t); }} />
    {proofTask && <ProofDialog task={proofTask} busy={busy} preview={proofPreview} onClose={() => { setProofTask(null); setProofFile(null); setProofPreview(""); }} onFile={(file) => { if (proofPreview) URL.revokeObjectURL(proofPreview); setProofFile(file); setProofPreview(URL.createObjectURL(file)); }} onSubmit={submitProof} />}
  </div>;
}

function AuthScreen(props: { email: string; setEmail: (v: string) => void; password: string; setPassword: (v: string) => void; fullName: string; setFullName: (v: string) => void; authMode: "sign-in" | "create"; setAuthMode: (v: "sign-in" | "create") => void; busy: boolean; notice: string; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void }) {
  return <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-5 py-12">
    <div className="pointer-events-none absolute inset-0 opacity-70" aria-hidden="true"><div className="absolute -left-32 top-1/4 h-80 w-80 rounded-full bg-accent/50 blur-3xl" /><div className="absolute -right-24 bottom-0 h-96 w-96 rounded-full bg-secondary/70 blur-3xl" /></div>
    <div className="relative grid w-full max-w-5xl overflow-hidden rounded-lg border border-border bg-card shadow-xl md:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden min-h-[590px] flex-col justify-between overflow-hidden bg-primary p-10 text-primary-foreground md:flex">
        <div className="absolute inset-0 opacity-25" style={{ backgroundImage: "linear-gradient(140deg, transparent 20%, currentColor 20.2%, transparent 20.5%, transparent 68%, currentColor 68.2%, transparent 68.5%)" }} />
        <div className="relative"><div className="mb-14 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-md bg-primary-foreground/15"><FileCheck2 /></span><span className="text-xl font-semibold">TraqProof</span></div><p className="max-w-sm text-4xl font-semibold leading-tight">Keep your word. Keep the record.</p><p className="mt-5 max-w-sm text-base leading-relaxed text-primary-foreground/75">A calm, clear place to plan the day and record what got done.</p></div>
        <div className="relative glass-panel rounded-md p-5 text-primary-foreground"><div className="flex items-center justify-between"><span className="text-sm">Today's record</span><span className="text-xs">LIVE LOG</span></div><div className="mt-5 flex items-end gap-3"><span className="text-5xl font-semibold">07</span><span className="pb-1 text-sm text-primary-foreground/75">completed tasks</span></div><div className="mt-5 h-1.5 overflow-hidden rounded bg-primary-foreground/20"><div className="h-full w-2/3 rounded bg-primary-foreground" /></div></div>
      </section>
      <section className="flex min-h-[560px] flex-col justify-center p-6 sm:p-10">
        <div className="mb-10 md:hidden"><Brand /></div><p className="text-xs font-semibold uppercase tracking-widest text-primary">YOUR DAILY LOG</p><h1 className="mt-3 text-3xl font-semibold">{props.authMode === "sign-in" ? "Welcome back" : "Create your account"}</h1><p className="mt-2 text-sm text-muted-foreground">{props.authMode === "sign-in" ? "Sign in to see your tasks and progress." : "Start with a simple, private task log."}</p>
        <form className="mt-8 space-y-4" onSubmit={props.onSubmit}>
          {props.authMode === "create" && <label className="block space-y-2 text-sm font-medium">Full Name<Input type="text" required autoComplete="name" value={props.fullName} onChange={(event) => props.setFullName(event.target.value)} placeholder="Enter your full name" /></label>}
          <label className="block space-y-2 text-sm font-medium">Email<Input type="email" required autoComplete="email" value={props.email} onChange={(event) => props.setEmail(event.target.value)} placeholder="you@example.com" /></label>
          <label className="block space-y-2 text-sm font-medium">Password<Input type="password" required minLength={8} autoComplete={props.authMode === "sign-in" ? "current-password" : "new-password"} value={props.password} onChange={(event) => props.setPassword(event.target.value)} placeholder="At least 8 characters" /></label>
          {props.notice && <p role="status" className="rounded-md border border-border bg-muted px-3 py-2 text-sm">{props.notice}</p>}
          <Button className="h-11 w-full" disabled={props.busy}>{props.busy ? <LoaderCircle className="animate-spin" /> : null}{props.authMode === "sign-in" ? "Sign in" : "Create account"}</Button>
        </form>
        <p className="mt-6 text-center text-sm text-muted-foreground">{props.authMode === "sign-in" ? "New to TraqProof?" : "Already have an account?"}{" "}<button className="font-medium text-primary underline-offset-4 hover:underline" onClick={() => props.setAuthMode(props.authMode === "sign-in" ? "create" : "sign-in")}>{props.authMode === "sign-in" ? "Create an account" : "Sign in"}</button></p>
        <p className="mt-auto pt-10 text-xs text-muted-foreground">Sign-in accounts only. No public task details.</p>
      </section>
    </div>
  </main>;
}

function Brand() { return <div className="flex items-center gap-2.5"><span className="grid h-9 w-9 place-items-center rounded-md bg-primary text-primary-foreground"><FileCheck2 className="h-5 w-5" /></span><span className="text-lg font-semibold">TraqProof</span></div>; }

function NavButton(props: { active: boolean; label: string; icon: typeof LayoutDashboard; onClick: () => void; compact?: boolean }) {
  const Icon = props.icon;
  return <Button variant="ghost" onClick={props.onClick} aria-current={props.active ? "page" : undefined} className={`${props.compact ? "h-16 flex-col gap-1 rounded-none px-1 text-[11px]" : "h-11 w-full justify-start px-3"} ${props.active ? "bg-secondary text-primary" : "text-muted-foreground"}`}><Icon className="h-4 w-4" />{props.label}</Button>;
}

function HomeView(props: { email: string; tasks: Task[]; proofs: Proof[]; completionPercent: number; completed: number; pending: number; missed: number; onProof: (task: Task) => void; onNavigate: (page: Page) => void }) {
  const firstName = props.email.split("@")[0]?.split(/[._-]/)[0] ?? "there";
  const hour = new Date().getHours();
  return <>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-muted-foreground">{hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}, {firstName}</p><h1 className="mt-1 text-3xl font-semibold">Your day, in focus.</h1><p className="mt-2 text-sm text-muted-foreground">One clear record of what you set out to do.</p></div><Button onClick={() => props.onNavigate("add")}><Plus /> Add a task</Button></div>
    <section className="grid gap-4 sm:grid-cols-[1.4fr_1fr_1fr_1fr]"><div className="glass-panel rounded-md p-5 sm:col-span-1"><p className="text-sm text-muted-foreground">Today's progress</p><div className="mt-4 flex items-end gap-2"><span className="text-4xl font-semibold">{props.completed}</span><span className="pb-1 text-muted-foreground">/ {props.tasks.length} tasks</span><span className="ml-auto pb-1 text-sm font-medium text-primary">{props.completionPercent}%</span></div><div className="mt-4 h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${props.completionPercent}%` }} /></div></div>
      <Metric label="Completed" value={props.completed} note="today" tone="good" /><Metric label="Pending" value={props.pending} note="to close" /><Metric label="Missed" value={props.missed} note="after grace" tone={props.missed ? "bad" : undefined} /></section>
    <section className="space-y-4"><div className="flex items-center justify-between"><h2 className="text-lg font-semibold">Today's tasks</h2><Button variant="ghost" size="sm" onClick={() => props.onNavigate("tasks")}>View all <span aria-hidden="true">→</span></Button></div>{props.tasks.length ? <TaskList tasks={props.tasks} proofs={props.proofs} onProof={props.onProof} compact /> : <EmptyState title="A clear slate" body="Add a task and set a deadline to get started." action="Create task" onClick={() => props.onNavigate("add")} />}</section>
  </>;
}

function Metric(props: { label: string; value: number; note: string; tone?: "good" | "bad" | undefined }) { return <div className="glass-panel rounded-md p-5"><p className="text-sm text-muted-foreground">{props.label}</p><div className={`mt-4 text-3xl font-semibold ${props.tone === "good" ? "text-primary" : props.tone === "bad" ? "text-destructive" : ""}`}>{props.value}</div><p className="mt-1 text-xs text-muted-foreground">{props.note}</p></div>; }

function TaskList(props: { tasks: Task[]; proofs: Proof[]; onProof: (task: Task) => void; compact?: boolean }) {
  const list = props.compact ? props.tasks : props.tasks;
  return <section className="space-y-4"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-widest text-primary">TASK REGISTER</p><h1 className="mt-2 text-3xl font-semibold">{props.compact ? "" : "Tasks"}</h1></div><p className="text-sm text-muted-foreground">{list.length} {list.length === 1 ? "task" : "tasks"}</p></div><div className="divide-y divide-border rounded-md border border-border bg-card">{list.map((task) => <TaskRow key={task.id} task={task} proof={props.proofs.find((item) => item.task_id === task.id)} onProof={props.onProof} />)}{!list.length && <p className="p-8 text-center text-sm text-muted-foreground">No tasks yet. Add one to get started.</p>}</div></section>;
}

function TaskRow(props: { task: Task; proof?: Proof | undefined; onProof: (task: Task) => void }) {
  const status = getStatus(props.task);
  return <div className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5"><div className={`grid h-9 w-9 shrink-0 place-items-center rounded-md ${status === "completed" ? "bg-accent text-accent-foreground" : status === "missed" ? "bg-destructive/10 text-destructive" : "bg-secondary text-primary"}`}>{status === "completed" ? <Check className="h-4 w-4" /> : status === "missed" ? <X className="h-4 w-4" /> : <Clock3 className="h-4 w-4" />}</div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-medium">{props.task.title}</h3><StatusBadge status={status} /></div><p className="mt-1 text-xs text-muted-foreground">{props.task.category} · due {formatTime(props.task.deadline)} · grace {props.task.grace_period_minutes} min</p>{props.proof && <p className="mt-1 text-xs text-muted-foreground">Proof sent {formatDateTime(props.proof.uploaded_at)} · {props.proof.verification_status}</p>}</div>{status === "pending" || status === "overdue" ? <Button size="sm" onClick={() => props.onProof(props.task)}><Camera /> Add proof</Button> : null}</div>;
}


function ProofDialog(props: { task: Task; busy: boolean; preview: string; onClose: () => void; onFile: (file: File) => void; onSubmit: () => void }) {
  return <div className="fixed inset-0 z-40 flex items-end justify-center bg-foreground/40 p-0 backdrop-blur-sm sm:items-center sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) props.onClose(); }}><section role="dialog" aria-modal="true" aria-labelledby="proof-title" className="w-full max-w-lg rounded-t-lg border border-border bg-card p-5 shadow-2xl sm:rounded-lg sm:p-7"><div className="flex items-start justify-between"><div><p className="text-xs font-semibold uppercase tracking-widest text-primary">PROOF OF COMPLETION</p><h2 id="proof-title" className="mt-2 text-xl font-semibold">{props.task.title}</h2><p className="mt-1 text-sm text-muted-foreground">Due {formatDateTime(props.task.deadline)}</p></div><Button variant="ghost" size="icon" aria-label="Close" onClick={props.onClose}><X /></Button></div><label className="mt-6 flex min-h-48 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-md border border-dashed border-border bg-muted/60 text-center">{props.preview ? <img src={props.preview} alt="Selected proof preview" className="max-h-72 w-full object-contain" /> : <><Camera className="h-8 w-8 text-primary" /><span className="mt-3 text-sm font-medium">Take a photo or choose an image</span><span className="mt-1 text-xs text-muted-foreground">Camera opens when available</span></>}<input className="sr-only" type="file" accept="image/*" capture="environment" onChange={(event) => { const file = event.target.files?.[0]; if (file) props.onFile(file); }} /></label><div className="mt-5 flex gap-3"><Button variant="outline" className="flex-1" onClick={props.onClose}>Cancel</Button><Button className="flex-1" disabled={!props.preview || props.busy} onClick={props.onSubmit}>{props.busy ? <LoaderCircle className="animate-spin" /> : <Check />} Submit proof</Button></div><p className="mt-3 text-xs text-muted-foreground">The upload time is recorded by the server. Late submissions are accepted only through the configured grace period.</p></section></div>;
}

function HistoryView(props: { tasks: Task[]; proofs: Proof[]; urls: Record<string, string>; onOpen: (proof: Proof) => void }) {
  const completed = props.tasks.filter((task) => task.status === "completed").sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
  return <section className="space-y-6"><div><p className="text-xs font-semibold uppercase tracking-widest text-primary">YOUR RECORD</p><h1 className="mt-2 text-3xl font-semibold">Proof history</h1><p className="mt-2 text-sm text-muted-foreground">Completed tasks and their attached proof.</p></div><div className="space-y-3">{completed.map((task) => { const proof = props.proofs.find((item) => item.task_id === task.id); return <article key={task.id} className="glass-panel flex flex-wrap items-center gap-4 rounded-md p-4"><div className="grid h-10 w-10 place-items-center rounded-md bg-accent text-accent-foreground"><Check /></div><div className="min-w-0 flex-1"><h2 className="font-medium">{task.title}</h2><p className="mt-1 text-xs text-muted-foreground">{task.completed_at ? formatDateTime(task.completed_at) : formatDateTime(task.deadline)}</p></div>{proof && <><Badge variant="secondary">{proof.verification_status}</Badge><Button variant="outline" size="sm" onClick={() => props.onOpen(proof)}><FileCheck2 /> View proof</Button>{props.urls[proof.id] && <a className="basis-full" href={props.urls[proof.id]} target="_blank" rel="noreferrer"><img src={props.urls[proof.id]} alt={`Proof for ${task.title}`} className="max-h-72 rounded-md object-contain" /></a>}</>}</article>; })}{completed.length === 0 && <EmptyState title="Your record starts here" body="When you complete a task with proof, it will appear here." />}</div></section>;
}

function AdminView(props: { tasks: Task[]; proofs: Proof[]; taskLogs: TaskLog[]; alarmLogs: AlarmLog[]; userProfiles: { id: string; user_id: string; full_name: string }[]; urls: Record<string, string>; onOpen: (proof: Proof) => void; onReview: (proof: Proof, status: "verified" | "rejected") => void; onCreateTask: (userId: string, taskData: any) => void }) {
  const [tab, setTab] = useState<"proofs" | "activity" | "create">("proofs");
  const [proofFilter, setProofFilter] = useState<"all" | "pending" | "verified" | "rejected">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedUser, setSelectedUser] = useState("");
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDescription, setTaskDescription] = useState("");
  const [taskCategory, setTaskCategory] = useState("Work");
  const [taskDeadline, setTaskDeadline] = useState("");
  const [taskRecurrence, setTaskRecurrence] = useState<"once" | "daily" | "weekly" | "custom">("once");
  const [grace, setGrace] = useState("10");
  const pendingProofs = props.proofs.filter((proof) => proof.verification_status === "pending");
  const completed = props.tasks.filter((task) => task.status === "completed").length;
  const missed = props.tasks.filter((task) => task.status === "missed").length;
  const events = [
    ...props.taskLogs.map((log) => ({ id: `task-${log.id}`, taskId: log.task_id, userId: log.user_id, kind: log.event_type.replaceAll("_", " "), at: log.event_at, note: "" })),
    ...props.alarmLogs.map((log) => ({ id: `alarm-${log.id}`, taskId: log.task_id, userId: log.user_id, kind: `${log.alarm_type.replaceAll("_", " ")} alarm`, at: log.triggered_at, note: log.acknowledged_at ? `Acknowledged ${formatDateTime(log.acknowledged_at)}` : "Not acknowledged" })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const filteredProofs = props.proofs.filter((proof) => {
    const matchesStatus = proofFilter === "all" || proof.verification_status === proofFilter;
    const task = props.tasks.find((row) => row.id === proof.task_id);
    const matchesSearch = !searchQuery || 
      proof.user_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (task?.title ?? "").toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesSearch;
  }).sort((a, b) => b.uploaded_at.localeCompare(a.uploaded_at));

  const getUserName = (userId: string) => {
    const profile = props.userProfiles.find(p => p.user_id === userId);
    return profile?.full_name || userId.slice(0, 8);
  };

  async function handleCreateTask(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedUser || !taskTitle || !taskDeadline) return;
    await props.onCreateTask(selectedUser, {
      title: taskTitle,
      description: taskDescription,
      category: taskCategory,
      deadline: taskDeadline,
      recurrence: taskRecurrence,
      grace: grace,
    });
    setTaskTitle("");
    setTaskDescription("");
    setTaskDeadline("");
    setSelectedUser("");
  }
  return <section className="space-y-6">
    <div><p className="text-xs font-semibold uppercase tracking-widest text-primary">OPERATIONS</p><h1 className="mt-2 text-3xl font-semibold">Review desk</h1><p className="mt-2 text-sm text-muted-foreground">Proof submissions and task activity across accounts.</p></div>
    <div className="grid gap-3 sm:grid-cols-3"><Metric label="Tasks" value={props.tasks.length} note="visible to reviewers" /><Metric label="Completed" value={completed} note="proof received" tone="good" /><Metric label="Missed" value={missed} note="grace elapsed" tone={missed ? "bad" : undefined} /></div>
    <div className="flex gap-2 border-b border-border" role="tablist" aria-label="Admin review sections">
      <Button variant="ghost" role="tab" aria-selected={tab === "proofs"} className={tab === "proofs" ? "border-b-2 border-primary text-primary" : "text-muted-foreground"} onClick={() => setTab("proofs")}><FileCheck2 /> Proofs <Badge variant="secondary">{props.proofs.length}</Badge></Button>
      <Button variant="ghost" role="tab" aria-selected={tab === "activity"} className={tab === "activity" ? "border-b-2 border-primary text-primary" : "text-muted-foreground"} onClick={() => setTab("activity")}><Activity /> Activity <Badge variant="secondary">{events.length}</Badge></Button>
      <Button variant="ghost" role="tab" aria-selected={tab === "create"} className={tab === "create" ? "border-b-2 border-primary text-primary" : "text-muted-foreground"} onClick={() => setTab("create")}><Plus /> Create Task</Button>
    </div>
    {tab === "proofs" ? <>
      <div className="flex flex-wrap gap-3">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <select value={proofFilter} onChange={(e) => setProofFilter(e.target.value as any)} className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm">
            <option value="all">All proofs</option>
            <option value="pending">Pending</option>
            <option value="verified">Verified</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        <Input placeholder="Search by employee ID or task..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="h-9 max-w-xs" />
      </div>
      <div className="space-y-3">
        {filteredProofs.map((proof) => {
          const task = props.tasks.find((row) => row.id === proof.task_id);
          return (
            <article key={proof.id} className="glass-panel rounded-md p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <UserIcon className="h-4 w-4 text-muted-foreground" />
                    <p className="font-medium">{task?.title ?? "Task"}</p>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">Employee: {getUserName(proof.user_id)}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Uploaded: {formatDateTime(proof.uploaded_at)}</p>
                  <Badge variant={proof.verification_status === "verified" ? "default" : proof.verification_status === "rejected" ? "destructive" : "secondary"} className="mt-2">
                    {proof.verification_status}
                  </Badge>
                </div>
                <Button variant="outline" size="sm" onClick={() => props.onOpen(proof)}>
                  <FileCheck2 /> View proof
                </Button>
              </div>
              {props.urls[proof.id] && (
                <img src={props.urls[proof.id]} alt={`Submitted proof for ${task?.title ?? "task"}`} className="mt-4 max-h-80 rounded-md object-contain" />
              )}
              {proof.verification_status === "pending" && (
                <div className="mt-4 flex gap-2">
                  <Button size="sm" onClick={() => props.onReview(proof, "verified")}>
                    <Check /> Verify
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => props.onReview(proof, "rejected")}>
                    <X /> Reject
                  </Button>
                </div>
              )}
            </article>
          );
        })}
        {filteredProofs.length === 0 && (
          <EmptyState title="No proofs found" body={searchQuery ? "Try adjusting your search or filter." : "No proof submissions match the current filter."} />
        )}
      </div>
    </> : tab === "create" ? (
      <section className="space-y-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">ASSIGN TASK</p>
          <h2 className="mt-2 text-2xl font-semibold">Create task for user</h2>
        </div>
        <form onSubmit={handleCreateTask} className="glass-panel space-y-5 rounded-md p-5">
          <label className="block space-y-2 text-sm font-medium">
            Assign to
            <select
              value={selectedUser}
              onChange={(e) => setSelectedUser(e.target.value)}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              required
            >
              <option value="">Select user</option>
              {props.userProfiles.map((u) => (
                <option key={u.user_id} value={u.user_id}>{u.full_name}</option>
              ))}
            </select>
          </label>
          <label className="block space-y-2 text-sm font-medium">
            Task name
            <Input required value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Task title" />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            Description
            <Textarea value={taskDescription} onChange={(e) => setTaskDescription(e.target.value)} placeholder="Task details" rows={3} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-2 text-sm font-medium">
              Category
              <select value={taskCategory} onChange={(e) => setTaskCategory(e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option>Work</option>
                <option>Health</option>
                <option>Fitness</option>
                <option>Study</option>
                <option>Personal</option>
              </select>
            </label>
            <label className="block space-y-2 text-sm font-medium">
              Recurrence
              <select value={taskRecurrence} onChange={(e) => setTaskRecurrence(e.target.value as any)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
                <option value="once">Single day</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="custom">Custom</option>
              </select>
            </label>
          </div>
          <label className="block space-y-2 text-sm font-medium">
            Deadline
            <Input required type="datetime-local" value={taskDeadline} onChange={(e) => setTaskDeadline(e.target.value)} />
          </label>
          <label className="block space-y-2 text-sm font-medium">
            Grace period
            <select value={grace} onChange={(e) => setGrace(e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
              {[0, 5, 10, 15, 30, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
            </select>
          </label>
          <Button type="submit" className="w-full">Assign Task</Button>
        </form>
      </section>
    ) : <div className="divide-y divide-border rounded-md border border-border bg-card">{events.map((event) => { const task = props.tasks.find((row) => row.id === event.taskId); return <article key={event.id} className="flex flex-wrap items-start gap-3 p-4"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-secondary text-primary">{event.id.startsWith("alarm-") ? <BellRing className="h-4 w-4" /> : <Activity className="h-4 w-4" />}</span><div className="min-w-0 flex-1"><p className="font-medium capitalize">{event.kind}</p><p className="mt-1 text-sm text-muted-foreground">{task?.title ?? "Task no longer available"} · {getUserName(event.userId)}</p><p className="mt-1 text-xs text-muted-foreground">{formatDateTime(event.at)}{event.note ? ` · ${event.note}` : ""}</p></div><StatusBadge status={task?.status ?? "unknown"} /></article>; })}{events.length === 0 && <EmptyState title="No activity yet" body="Task updates and alarm records will appear here." />}</div>}
  </section>;
}

function AddTask(props: { busy: boolean; title: string; setTitle: (v: string) => void; description: string; setDescription: (v: string) => void; category: string; setCategory: (v: string) => void; deadline: string; setDeadline: (v: string) => void; recurrence: "once" | "daily" | "weekly" | "custom"; setRecurrence: (v: "once" | "daily" | "weekly" | "custom") => void; grace: string; setGrace: (v: string) => void; onSubmit: (event: React.FormEvent<HTMLFormElement>) => void }) {
  return <section className="space-y-6">
    <div><p className="text-xs font-semibold uppercase tracking-widest text-primary">TASK REGISTER</p><h1 className="mt-2 text-3xl font-semibold">Add task</h1><p className="mt-2 text-sm text-muted-foreground">Set a new deadline and track your progress.</p></div>
    <form onSubmit={props.onSubmit} className="glass-panel space-y-5 rounded-md p-5">
      <label className="block space-y-2 text-sm font-medium">
        Task name
        <Input required value={props.title} onChange={(e) => props.setTitle(e.target.value)} placeholder="Task title" />
      </label>
      <label className="block space-y-2 text-sm font-medium">
        Description
        <Textarea value={props.description} onChange={(e) => props.setDescription(e.target.value)} placeholder="Task details" rows={3} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block space-y-2 text-sm font-medium">
          Category
          <select value={props.category} onChange={(e) => props.setCategory(e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
            <option>Work</option>
            <option>Health</option>
            <option>Fitness</option>
            <option>Study</option>
            <option>Personal</option>
          </select>
        </label>
        <label className="block space-y-2 text-sm font-medium">
          Recurrence
          <select value={props.recurrence} onChange={(e) => props.setRecurrence(e.target.value as any)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
            <option value="once">Single day</option>
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="custom">Custom</option>
          </select>
        </label>
      </div>
      <label className="block space-y-2 text-sm font-medium">
        Deadline
        <Input required type="datetime-local" value={props.deadline} onChange={(e) => props.setDeadline(e.target.value)} />
      </label>
      <label className="block space-y-2 text-sm font-medium">
        Grace period
        <select value={props.grace} onChange={(e) => props.setGrace(e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
          {[0, 5, 10, 15, 30, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes} minutes</option>)}
        </select>
      </label>
      <Button type="submit" className="w-full" disabled={props.busy}>{props.busy ? <LoaderCircle className="animate-spin" /> : <Plus />} Add task</Button>
    </form>
  </section>;
}

function EmptyState(props: { title: string; body: string; action?: string; onClick?: () => void }) { return <div className="glass-panel flex flex-col items-center rounded-md px-6 py-10 text-center"><div className="grid h-12 w-12 place-items-center rounded-md bg-secondary text-primary"><FileCheck2 /></div><h3 className="mt-4 font-semibold">{props.title}</h3><p className="mt-1 max-w-sm text-sm text-muted-foreground">{props.body}</p>{props.action && props.onClick && <Button className="mt-5" onClick={props.onClick}><Plus />{props.action}</Button>}</div>; }

function StatusBadge({ status }: { status: string }) { const variant = status === "completed" ? "secondary" : status === "missed" ? "destructive" : "outline"; return <Badge variant={variant}>{status === "overdue" ? "In grace" : status}</Badge>; }
function getStatus(task: Task) { return task.status === "pending" && new Date(task.deadline).getTime() < Date.now() ? "overdue" : task.status; }
function formatTime(value: string) { return new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(new Date(value)); }
function formatDateTime(value: string) { return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value)); }
function messageOf(error: unknown) { return error instanceof Error ? error.message : "Something went wrong. Please try again."; }