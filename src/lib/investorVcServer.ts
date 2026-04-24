import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Server-side (service role) investor profile lookup — must match
 * `fetchInvestorProfileForMatches` in `investorVcContext.ts` so `connections.vc_id`
 * and client-visible queries stay aligned.
 *
 * Uses `investor_profiles.id = auth user id` (no `user_id` column required).
 */
export async function fetchInvestorProfileRowServer(
  admin: SupabaseClient,
  userId: string
): Promise<{ id: string; is_verified: boolean | null } | null> {
  const { data, error } = await admin
    .from("investor_profiles")
    .select("id, is_verified")
    .eq("id", userId)
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  const row = data as { id?: string; is_verified?: boolean | null } | null;
  const id = typeof row?.id === "string" ? row.id.trim() : null;
  if (!id) return null;

  return {
    id,
    is_verified: row?.is_verified ?? null,
  };
}

export function resolveInvestorVcIds(profileId: string | null, demoVcId: string | null): string[] {
  return Array.from(
    new Set([profileId, demoVcId].filter((v): v is string => typeof v === "string" && v.length > 0))
  );
}
