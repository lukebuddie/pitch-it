import { createSupabaseAdmin } from "@/lib/supabase/admin";
import type { TierName } from "@/lib/tiers/config";

/**
 * Server-only: resolves effective tier from `user_tiers`, accounting for `tier_expires_at`.
 * Missing row or expired subscription → `free`.
 */
export async function getUserTier(userId: string): Promise<TierName> {
  if (!userId?.trim()) return "free";

  let admin;
  try {
    admin = createSupabaseAdmin();
  } catch {
    return "free";
  }

  const { data, error } = await admin
    .from("user_tiers")
    .select("tier, tier_expires_at")
    .eq("user_id", userId)
    .maybeSingle();

  if (error || !data) {
    return "free";
  }

  const row = data as { tier?: string | null; tier_expires_at?: string | null };
  const expiresAt = row.tier_expires_at;
  if (expiresAt) {
    const exp = new Date(expiresAt);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() < Date.now()) {
      return "free";
    }
  }

  const raw = typeof row.tier === "string" ? row.tier.trim() : "";
  if (raw === "founder_pro" || raw === "university" || raw === "vc") {
    return raw;
  }
  return "free";
}
