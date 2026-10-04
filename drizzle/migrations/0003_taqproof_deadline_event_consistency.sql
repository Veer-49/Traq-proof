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
CREATE OR REPLACE FUNCTION public.log_missed_task()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  IF OLD.status IS DISTINCT FROM 'missed' AND NEW.status = 'missed' THEN
    INSERT INTO public.alarm_logs (task_id, user_id, triggered_at) VALUES (NEW.id, NEW.created_by, NEW.missed_at);
    INSERT INTO public.notifications (user_id, task_id, title, message, notification_type, sent_at) VALUES (NEW.created_by, NEW.id, 'Task missed', NEW.title || ' was marked missed because no proof was submitted.', 'missed', NEW.missed_at);
    INSERT INTO public.task_logs (task_id, user_id, event_type, event_at) VALUES (NEW.id, NEW.created_by, 'missed', NEW.missed_at);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER task_missed_event AFTER UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.log_missed_task();
CREATE OR REPLACE FUNCTION public.evaluate_my_deadlines()
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public
AS $$
DECLARE changed_count INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required'; END IF;
  UPDATE public.tasks t SET status = 'missed'
    WHERE t.created_by = auth.uid() AND t.status IN ('pending', 'overdue')
      AND t.deadline + make_interval(mins => t.grace_period_minutes) <= now()
      AND NOT EXISTS (SELECT 1 FROM public.proofs p WHERE p.task_id = t.id);
  GET DIAGNOSTICS changed_count = ROW_COUNT;
  RETURN changed_count;
END;
$$;
REVOKE ALL ON FUNCTION public.evaluate_my_deadlines() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.evaluate_my_deadlines() TO authenticated;
