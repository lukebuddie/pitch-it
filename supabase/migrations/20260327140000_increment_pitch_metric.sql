-- Unified metric RPC for the investor feed (callable with the user JWT from the browser).
-- Relies on pitch_vc_views / pitch_vc_likes and pitches.views_count / likes_count from prior migration.

CREATE OR REPLACE FUNCTION public.increment_pitch_metric(p_pitch_id uuid, p_metric text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_investor uuid := auth.uid();
  n int;
BEGIN
  IF v_investor IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_authenticated');
  END IF;

  IF p_metric NOT IN ('views', 'likes') THEN
    RAISE EXCEPTION 'invalid metric: %', p_metric;
  END IF;

  IF p_metric = 'views' THEN
    INSERT INTO public.pitch_vc_views (pitch_id, investor_user_id)
    VALUES (p_pitch_id, v_investor)
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n > 0 THEN
      UPDATE public.pitches
      SET views_count = COALESCE(views_count, 0) + 1
      WHERE id = p_pitch_id;
    END IF;
    RETURN jsonb_build_object('ok', true, 'counted', n > 0);
  ELSE
    INSERT INTO public.pitch_vc_likes (pitch_id, investor_user_id)
    VALUES (p_pitch_id, v_investor)
    ON CONFLICT DO NOTHING;
    GET DIAGNOSTICS n = ROW_COUNT;
    IF n > 0 THEN
      UPDATE public.pitches
      SET likes_count = COALESCE(likes_count, 0) + 1
      WHERE id = p_pitch_id;
    END IF;
    RETURN jsonb_build_object('ok', true, 'counted', n > 0);
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.increment_pitch_metric(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.increment_pitch_metric(uuid, text) TO service_role;
