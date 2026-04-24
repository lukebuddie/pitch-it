import type { SupabaseClient } from "@supabase/supabase-js";

export type InvestorProfileMatchRow = {
  id: string;
  is_verified?: boolean | null;
};

export type InvestorVcContext = {
  profileId: string | null;
  vcIds: string[];
  /** Mirrors `/investor/messages` — used so portfolio can redirect consistently. */
  isVerified: boolean | null;
};

/**
 * Single profile lookup for investor flows.
 * Uses `investor_profiles.id = auth user id` (works without a `user_id` column).
 */
export async function fetchInvestorProfileForMatches(
  supabase: SupabaseClient,
  userId: string
): Promise<{ profile: InvestorProfileMatchRow | null; error: string | null }> {
  const { data, error } = await supabase
    .from("investor_profiles")
    .select("id, is_verified")
    .eq("id", userId)
    .limit(1)
    .maybeSingle();

  if (error) {
    return { profile: null, error: error.message };
  }

  const row = data as { id?: string; is_verified?: boolean | null } | null;
  const id = typeof row?.id === "string" ? row.id.trim() : null;
  if (!id) {
    return { profile: null, error: null };
  }

  return {
    profile: { id, is_verified: row?.is_verified ?? null },
    error: null,
  };
}

/**
 * Resolves which `connections.vc_id` values belong to the signed-in investor.
 * Must stay aligned with `/investor/messages` and `/investor/dashboard`.
 */
export async function getInvestorVcContext(
  supabase: SupabaseClient,
  userId: string,
  demoVcId: string | null
): Promise<InvestorVcContext> {
  const { profile } = await fetchInvestorProfileForMatches(supabase, userId);
  const profileId = profile?.id ?? null;
  const vcIds = Array.from(
    new Set([profileId, demoVcId].filter((v): v is string => typeof v === "string" && v.length > 0))
  );

  return {
    profileId,
    vcIds,
    isVerified: profile ? profile.is_verified ?? null : null,
  };
}
