CREATE OR REPLACE FUNCTION public.protect_task_status()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    IF TG_OP = 'INSERT' THEN
      NEW.created_by := auth.uid();
      NEW.status := 'pending';
      NEW.completed_at := NULL;
      NEW.missed_at := NULL;
    ELSE
      IF NEW.created_by IS DISTINCT FROM OLD.created_by THEN RAISE EXCEPTION 'Task owner cannot be changed'; END IF;
      IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NEW.status = 'completed' AND OLD.status IN ('pending', 'overdue') AND now() <= NEW.deadline + make_interval(mins => NEW.grace_period_minutes) AND (NOT NEW.proof_required OR EXISTS (SELECT 1 FROM public.proofs WHERE task_id = NEW.id)) THEN
          NEW.completed_at := now();
        ELSIF NEW.status = 'missed' AND OLD.status IN ('pending', 'overdue') AND NEW.deadline + make_interval(mins => NEW.grace_period_minutes) <= now() AND NOT EXISTS (SELECT 1 FROM public.proofs WHERE task_id = NEW.id) THEN
          NEW.missed_at := NEW.deadline + make_interval(mins => NEW.grace_period_minutes);
          INSERT INTO public.alarm_logs (task_id, user_id, triggered_at) VALUES (NEW.id, NEW.created_by, NEW.missed_at);
          INSERT INTO public.notifications (user_id, task_id, title, message, notification_type, sent_at) VALUES (NEW.created_by, NEW.id, 'Task missed', NEW.title || ' was marked missed because no proof was submitted.', 'missed', NEW.missed_at);
          INSERT INTO public.task_logs (task_id, user_id, event_type, event_at) VALUES (NEW.id, NEW.created_by, 'missed', NEW.missed_at);
        ELSE
          RAISE EXCEPTION 'Task status is managed by deadline and proof validation';
        END IF;
      ELSIF NEW.completed_at IS DISTINCT FROM OLD.completed_at OR NEW.missed_at IS DISTINCT FROM OLD.missed_at THEN
        RAISE EXCEPTION 'Task timestamps are system managed';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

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
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.finish_proof_submission()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  UPDATE public.tasks SET status = 'completed', completed_at = NEW.uploaded_at WHERE id = NEW.task_id;
  INSERT INTO public.task_logs (task_id, user_id, event_type, event_at) VALUES (NEW.task_id, NEW.user_id, 'proof_submitted', NEW.uploaded_at);
  RETURN NEW;
END;
$$;
DROP TRIGGER proof_completion ON public.proofs;
CREATE TRIGGER proof_validation BEFORE INSERT ON public.proofs FOR EACH ROW EXECUTE FUNCTION public.validate_and_complete_proof();
CREATE TRIGGER proof_completion AFTER INSERT ON public.proofs FOR EACH ROW EXECUTE FUNCTION public.finish_proof_submission();

CREATE OR REPLACE FUNCTION public.evaluate_my_deadlines()
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE changed_count INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  WITH expired AS (
    UPDATE public.tasks t SET status = 'missed'
    WHERE t.created_by = auth.uid() AND t.status IN ('pending', 'overdue')
      AND t.deadline + make_interval(mins => t.grace_period_minutes) <= now()
      AND NOT EXISTS (SELECT 1 FROM public.proofs p WHERE p.task_id = t.id)
    RETURNING t.id, t.created_by, t.title, t.missed_at
  ), alarms AS (
    INSERT INTO public.alarm_logs (task_id, user_id, triggered_at)
    SELECT id, created_by, missed_at FROM expired RETURNING task_id
  ), notes AS (
    INSERT INTO public.notifications (user_id, task_id, title, message, notification_type, sent_at)
    SELECT e.created_by, e.id, 'Task missed', e.title || ' was marked missed because no proof was submitted.', 'missed', e.missed_at FROM expired e RETURNING id
  ), logs AS (
    INSERT INTO public.task_logs (task_id, user_id, event_type, event_at)
    SELECT id, created_by, 'missed', missed_at FROM expired RETURNING id
  ) SELECT count(*) INTO changed_count FROM expired;
  RETURN changed_count;
END;
$$;
REVOKE ALL ON FUNCTION public.evaluate_my_deadlines() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evaluate_my_deadlines() TO authenticated;
