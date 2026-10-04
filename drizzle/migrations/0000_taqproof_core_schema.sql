CREATE TYPE public.app_role AS ENUM ('admin', 'user');
CREATE TYPE public.task_status AS ENUM ('pending', 'completed', 'missed', 'overdue', 'cancelled');
CREATE TYPE public.verification_status AS ENUM ('pending', 'verified', 'rejected');
CREATE TYPE public.recurrence_type AS ENUM ('once', 'daily', 'weekly', 'custom');

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE,
  role public.app_role NOT NULL DEFAULT 'user',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role public.app_role)
RETURNS BOOLEAN LANGUAGE SQL STABLE SECURITY DEFINER SET search_path = public
AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;
GRANT EXECUTE ON FUNCTION public.has_role(UUID, public.app_role) TO authenticated;
CREATE POLICY "Users can read own role" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Admins can read roles" ON public.user_roles FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Users can initialize their own basic role" ON public.user_roles FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND role = 'user'::public.app_role);

CREATE TABLE public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL DEFAULT auth.uid(),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 120),
  description TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Personal',
  deadline TIMESTAMPTZ NOT NULL,
  proof_required BOOLEAN NOT NULL DEFAULT true,
  proof_type TEXT NOT NULL DEFAULT 'photo',
  grace_period_minutes INTEGER NOT NULL DEFAULT 10 CHECK (grace_period_minutes BETWEEN 0 AND 1440),
  alarm_enabled BOOLEAN NOT NULL DEFAULT true,
  recurrence public.recurrence_type NOT NULL DEFAULT 'once',
  status public.task_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ,
  missed_at TIMESTAMPTZ,
  timezone TEXT NOT NULL DEFAULT 'UTC'
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks TO authenticated;
GRANT ALL ON public.tasks TO service_role;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own tasks" ON public.tasks FOR SELECT TO authenticated USING (created_by = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Users can create own tasks" ON public.tasks FOR INSERT TO authenticated WITH CHECK (created_by = auth.uid());
CREATE POLICY "Users can edit own pending tasks" ON public.tasks FOR UPDATE TO authenticated USING (created_by = auth.uid() AND status = 'pending') WITH CHECK (created_by = auth.uid());
CREATE POLICY "Users can delete own pending tasks" ON public.tasks FOR DELETE TO authenticated USING (created_by = auth.uid() AND status = 'pending');
CREATE POLICY "Admins can manage tasks" ON public.tasks FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE TABLE public.task_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (task_id, user_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_assignments TO authenticated;
GRANT ALL ON public.task_assignments TO service_role;
ALTER TABLE public.task_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own assignments" ON public.task_assignments FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Task owners can create assignments" ON public.task_assignments FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.tasks WHERE id = task_id AND created_by = auth.uid()));
CREATE POLICY "Admins can manage assignments" ON public.task_assignments FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE TABLE public.task_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL DEFAULT auth.uid(),
  scheduled_date DATE NOT NULL,
  deadline TIMESTAMPTZ NOT NULL,
  status public.task_status NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (task_id, scheduled_date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_schedules TO authenticated;
GRANT ALL ON public.task_schedules TO service_role;
ALTER TABLE public.task_schedules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own schedules" ON public.task_schedules FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Users can create own schedules" ON public.task_schedules FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.tasks WHERE id = task_id AND created_by = auth.uid()));
CREATE POLICY "Users can update own schedules" ON public.task_schedules FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Admins can manage schedules" ON public.task_schedules FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE TABLE public.proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL DEFAULT auth.uid(),
  image_path TEXT NOT NULL,
  captured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  verification_status public.verification_status NOT NULL DEFAULT 'pending',
  verified_by UUID,
  reviewed_at TIMESTAMPTZ,
  review_note TEXT,
  UNIQUE (task_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.proofs TO authenticated;
GRANT ALL ON public.proofs TO service_role;
ALTER TABLE public.proofs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own proofs" ON public.proofs FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Users can submit proof for own tasks" ON public.proofs FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.tasks WHERE id = task_id AND created_by = auth.uid() AND status IN ('pending', 'overdue')));
CREATE POLICY "Admins can review proofs" ON public.proofs FOR UPDATE TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Users can replace own proof on active task" ON public.proofs FOR UPDATE TO authenticated USING (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.tasks WHERE id = task_id AND created_by = auth.uid() AND status IN ('pending', 'overdue'))) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Admins can delete proofs" ON public.proofs FOR DELETE TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE TABLE public.task_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  event_type TEXT NOT NULL,
  event_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  details JSONB NOT NULL DEFAULT '{}'::jsonb
);
GRANT SELECT, INSERT ON public.task_logs TO authenticated;
GRANT ALL ON public.task_logs TO service_role;
ALTER TABLE public.task_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own task logs" ON public.task_logs FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Users can add own task logs" ON public.task_logs FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Admins can manage task logs" ON public.task_logs FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE TABLE public.alarm_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  triggered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  acknowledged_at TIMESTAMPTZ,
  alarm_type TEXT NOT NULL DEFAULT 'missed_task'
);
GRANT SELECT, INSERT, UPDATE ON public.alarm_logs TO authenticated;
GRANT ALL ON public.alarm_logs TO service_role;
ALTER TABLE public.alarm_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own alarm logs" ON public.alarm_logs FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Users can acknowledge own alarms" ON public.alarm_logs FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Admins can manage alarm logs" ON public.alarm_logs FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  task_id UUID REFERENCES public.tasks(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  notification_type TEXT NOT NULL,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ
);
GRANT SELECT, UPDATE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Users can update own notifications" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Admins can manage notifications" ON public.notifications FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE TABLE public.admin_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.admin_actions TO authenticated;
GRANT ALL ON public.admin_actions TO service_role;
ALTER TABLE public.admin_actions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins can read and create admin actions" ON public.admin_actions FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role)) WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

CREATE OR REPLACE FUNCTION public.protect_task_status()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public
AS $$
BEGIN
  IF current_user = 'authenticated' AND NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    IF NEW.status IS DISTINCT FROM OLD.status OR NEW.completed_at IS DISTINCT FROM OLD.completed_at OR NEW.missed_at IS DISTINCT FROM OLD.missed_at OR NEW.created_by IS DISTINCT FROM OLD.created_by THEN
      RAISE EXCEPTION 'Task status fields are managed by the system';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER task_status_protection BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.protect_task_status();

CREATE OR REPLACE FUNCTION public.validate_and_complete_proof()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE task_row public.tasks%ROWTYPE;
BEGIN
  SELECT * INTO task_row FROM public.tasks WHERE id = NEW.task_id FOR UPDATE;
  IF NOT FOUND OR task_row.created_by <> NEW.user_id OR task_row.status NOT IN ('pending', 'overdue') THEN
    RAISE EXCEPTION 'Task is not available for proof submission';
  END IF;
  IF now() > task_row.deadline + make_interval(mins => task_row.grace_period_minutes) THEN
    RAISE EXCEPTION 'The proof grace period has ended';
  END IF;
  NEW.uploaded_at := now();
  UPDATE public.tasks SET status = 'completed', completed_at = now() WHERE id = NEW.task_id;
  INSERT INTO public.task_logs (task_id, user_id, event_type, event_at) VALUES (NEW.task_id, NEW.user_id, 'proof_submitted', NEW.uploaded_at);
  RETURN NEW;
END;
$$;
CREATE TRIGGER proof_completion BEFORE INSERT ON public.proofs FOR EACH ROW EXECUTE FUNCTION public.validate_and_complete_proof();

CREATE OR REPLACE FUNCTION public.evaluate_my_deadlines()
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE changed_count INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  WITH expired AS (
    UPDATE public.tasks t SET status = 'missed', missed_at = t.deadline + make_interval(mins => t.grace_period_minutes)
    WHERE t.created_by = auth.uid() AND t.status IN ('pending', 'overdue')
      AND t.deadline + make_interval(mins => t.grace_period_minutes) <= now()
      AND NOT EXISTS (SELECT 1 FROM public.proofs p WHERE p.task_id = t.id)
    RETURNING t.id, t.created_by, t.title, t.missed_at
  ), alarms AS (
    INSERT INTO public.alarm_logs (task_id, user_id, triggered_at)
    SELECT id, created_by, missed_at FROM expired RETURNING task_id, user_id, triggered_at
  ), notes AS (
    INSERT INTO public.notifications (user_id, task_id, title, message, notification_type, sent_at)
    SELECT e.created_by, e.id, 'Task missed', e.title || ' was marked missed because no proof was submitted.', 'missed', e.missed_at FROM expired e
  ), logs AS (
    INSERT INTO public.task_logs (task_id, user_id, event_type, event_at)
    SELECT id, created_by, 'missed', missed_at FROM expired
  ) SELECT count(*) INTO changed_count FROM expired;
  RETURN changed_count;
END;
$$;
GRANT EXECUTE ON FUNCTION public.evaluate_my_deadlines() TO authenticated;
CREATE INDEX tasks_owner_deadline_idx ON public.tasks (created_by, deadline);
CREATE INDEX proofs_uploaded_at_idx ON public.proofs (uploaded_at DESC);
CREATE INDEX task_schedules_user_date_idx ON public.task_schedules (user_id, scheduled_date);
CREATE INDEX notifications_user_sent_idx ON public.notifications (user_id, sent_at DESC);

CREATE POLICY "Users can read own proof images" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'proof-images' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Admins can read proof images" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'proof-images' AND public.has_role(auth.uid(), 'admin'::public.app_role));
CREATE POLICY "Users can upload own proof images" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'proof-images' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users can update own proof images" ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'proof-images' AND (storage.foldername(name))[1] = auth.uid()::text) WITH CHECK (bucket_id = 'proof-images' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "Users can delete own proof images" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'proof-images' AND (storage.foldername(name))[1] = auth.uid()::text);
