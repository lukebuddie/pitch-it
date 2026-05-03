import type { SupabaseClient } from "@supabase/supabase-js";

/** Inclusive UTC month start for usage windows. */
export function startOfUtcMonth(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0));
}

export async function countTermSheetAnalysesThisMonth(
  admin: SupabaseClient,
  userId: string
): Promise<number> {
  const { count, error } = await admin
    .from("term_sheet_analyses")
    .select("*", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", startOfUtcMonth().toISOString());

  if (error) {
    if (/term_sheet_analyses|does not exist|schema cache/i.test(error.message)) {
      return 0;
    }
    console.warn("[countTermSheetAnalysesThisMonth]", error.message);
    return 0;
  }
  return count ?? 0;
}
