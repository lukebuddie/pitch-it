-- Run in Supabase SQL editor or via CLI so founder analytics reflect real VC engagement.
-- Unique (pitch, investor) rows — counts on pitches increment only on first view / first like per investor.

ALTER TABLE public.pitches ADD COLUMN IF NOT EXISTS views_count integer NOT NULL DEFAULT 0;
ALTER TABLE public.pitches ADD COLUMN IF NOT EXISTS likes_count integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.pitch_vc_views (
  pitch_id uuid NOT NULL REFERENCES public.pitches(id) ON DELETE CASCADE,
  investor_user_id uuid NOT NULL,
  first_viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pitch_id, investor_user_id)
);

CREATE INDEX IF NOT EXISTS idx_pitch_vc_views_investor ON public.pitch_vc_views (investor_user_id);

CREATE TABLE IF NOT EXISTS public.pitch_vc_likes (
  pitch_id uuid NOT NULL REFERENCES public.pitches(id) ON DELETE CASCADE,
  investor_user_id uuid NOT NULL,
  first_liked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pitch_id, investor_user_id)
);

CREATE INDEX IF NOT EXISTS idx_pitch_vc_likes_investor ON public.pitch_vc_likes (investor_user_id);

-- RLS on with no policies: only the service role (used by API routes) can read/write.
ALTER TABLE public.pitch_vc_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pitch_vc_likes ENABLE ROW LEVEL SECURITY;

-- Atomic increments (avoids lost updates when multiple investors engage at once)
CREATE OR REPLACE FUNCTION public.increment_pitch_views(p_pitch_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.pitches
  SET views_count = COALESCE(views_count, 0) + 1
  WHERE id = p_pitch_id;
$$;

CREATE OR REPLACE FUNCTION public.increment_pitch_likes(p_pitch_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.pitches
  SET likes_count = COALESCE(likes_count, 0) + 1
  WHERE id = p_pitch_id;
$$;

GRANT EXECUTE ON FUNCTION public.increment_pitch_views(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.increment_pitch_likes(uuid) TO service_role;
