import { cache } from "react";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export type PublicPitchByToken = {
  id: string;
  startup_name: string | null;
  one_liner: string | null;
  video_caption: string | null;
  industry: string | null;
  startup_stage: string | null;
  skill_seeking: string | null;
  public_likes_count: number | null;
  is_active: boolean | null;
};

export const getPublicPitchByShareToken = cache(async (rawToken: string): Promise<PublicPitchByToken | null> => {
  const token = rawToken?.trim();
  if (!token) return null;
  try {
    const admin = createSupabaseAdmin();
    const { data, error } = await admin
      .from("pitches")
      .select(
        "id, startup_name, video_caption, industry, startup_stage, public_likes_count, is_active"
      )
      .eq("share_token", token)
      .maybeSingle();
    if (error || !data || data.is_active === false) return null;
    const row = data as Omit<PublicPitchByToken, "one_liner" | "skill_seeking">;
    return {
      ...row,
      /** Derived when DB has no `one_liner` column (same content often lives in `video_caption`). */
      one_liner: row.video_caption?.trim() || null,
      skill_seeking: null,
    };
  } catch {
    return null;
  }
});
