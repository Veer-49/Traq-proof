CREATE TABLE public.push_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.push_tokens TO authenticated;
GRANT ALL ON public.push_tokens TO service_role;
ALTER TABLE public.push_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own push tokens select" ON public.push_tokens FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Users manage own push tokens insert" ON public.push_tokens FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Users manage own push tokens delete" ON public.push_tokens FOR DELETE TO authenticated USING (user_id = auth.uid());

ALTER TABLE public.tasks ADD COLUMN reminder_push_at timestamptz, ADD COLUMN due_push_at timestamptz, ADD COLUMN missed_push_at timestamptz;

CREATE OR REPLACE FUNCTION public.evaluate_all_deadlines()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE n integer;
BEGIN
  UPDATE public.tasks t SET status = 'missed', missed_at = t.deadline + make_interval(mins => t.grace_period_minutes)
    WHERE t.status IN ('pending','overdue')
      AND t.deadline + make_interval(mins => t.grace_period_minutes) <= now()
      AND NOT EXISTS (SELECT 1 FROM public.proofs p WHERE p.task_id = t.id);
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.evaluate_all_deadlines() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.evaluate_all_deadlines() TO service_role;