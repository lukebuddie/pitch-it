import type { SupabaseClient } from "@supabase/supabase-js";

/** Used when `toggle_public_like` RPC is missing or fails; requires `pitch_public_likes` + `pitches.public_likes_count`. */
export async function togglePublicLikeWithServiceRole(
  admin: SupabaseClient,
  userId: string,
  pitchId: string
): Promise<{ liked: boolean; count: number }> {
  const { data: pitchRow, error: pitchErr } = await admin
    .from("pitches")
    .select("id, public_likes_count")
    .eq("id", pitchId)
    .maybeSingle();

  if (pitchErr) {
    throw new Error(pitchErr.message);
  }
  if (!pitchRow) {
    throw new Error("Pitch not found.");
  }

  const currentCount = (pitchRow as { public_likes_count?: number | null }).public_likes_count ?? 0;

  const { data: existingLike, error: likeSelErr } = await admin
    .from("pitch_public_likes")
    .select("id")
    .eq("pitch_id", pitchId)
    .eq("user_id", userId)
    .maybeSingle();

  if (likeSelErr) {
    if (/pitch_public_likes|does not exist|schema cache/i.test(likeSelErr.message)) {
      throw new Error(
        "Public likes are not set up. In Supabase SQL Editor, run the migration file supabase/migrations/20260502000001_founder_social_layer.sql (creates pitch_public_likes and public_likes_count)."
      );
    }
    throw new Error(likeSelErr.message);
  }

  const existingId = (existingLike as { id: string } | null)?.id ?? null;

  if (existingId) {
    const { error: delErr } = await admin.from("pitch_public_likes").delete().eq("id", existingId);
    if (delErr) throw new Error(delErr.message);

    const next = Math.max(currentCount - 1, 0);
    const { data: updated, error: upErr } = await admin
      .from("pitches")
      .update({ public_likes_count: next })
      .eq("id", pitchId)
      .select("public_likes_count")
      .single();

    if (upErr) {
      if (/public_likes_count|does not exist/i.test(upErr.message)) {
        throw new Error(
          "Column pitches.public_likes_count is missing. Run supabase/migrations/20260502000001_founder_social_layer.sql in Supabase."
        );
      }
      throw new Error(upErr.message);
    }

    const row = updated as { public_likes_count: number | null } | null;
    return { liked: false, count: row?.public_likes_count ?? next };
  }

  const { error: insErr } = await admin
    .from("pitch_public_likes")
    .insert({ pitch_id: pitchId, user_id: userId });

  if (insErr) throw new Error(insErr.message);

  const next = currentCount + 1;
  const { data: updated, error: upErr } = await admin
    .from("pitches")
    .update({ public_likes_count: next })
    .eq("id", pitchId)
    .select("public_likes_count")
    .single();

  if (upErr) {
    if (/public_likes_count|does not exist/i.test(upErr.message)) {
      throw new Error(
        "Column pitches.public_likes_count is missing. Run supabase/migrations/20260502000001_founder_social_layer.sql in Supabase."
      );
    }
    throw new Error(upErr.message);
  }

  const row = updated as { public_likes_count: number | null } | null;
  return { liked: true, count: row?.public_likes_count ?? next };
}

export function shouldUsePublicLikeFallback(rpcError: { message?: string; code?: string } | null): boolean {
  if (!rpcError?.message && !rpcError?.code) return false;
  const msg = (rpcError.message ?? "").toLowerCase();
  if (msg.includes("schema cache")) return true;
  if (msg.includes("could not find the function")) return true;
  if (msg.includes("toggle_public_like")) return true;
  if (msg.includes("42883")) return true;
  if (rpcError.code === "PGRST202" || rpcError.code === "42883") return true;
  return false;
}
