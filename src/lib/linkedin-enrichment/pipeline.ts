import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { EnrichmentService } from "@/lib/enrichment/EnrichmentService";
import { extractVettingFromEnrichmentJson } from "@/lib/ai/extractVetting";

export type InvestorPipelineOptions = {
  /** Re-run OpenAI on cached Proxycurl JSON only (no new enrichment API call). */
  forceAiRegenerate?: boolean;
};

/**
 * End-to-end Layer 2 + 3 for an investor: Proxycurl → OpenAI → investor_vetting_reports.
 * Safe to call from Inngest or `after()` — same idempotency as EnrichmentService on raw JSON.
 */
export async function runInvestorEnrichmentPipeline(
  authUserId: string,
  options?: InvestorPipelineOptions
): Promise<{ ok: boolean; error?: string }> {
  const admin = createSupabaseAdmin();
  const forceAi = options?.forceAiRegenerate === true;

  const { data: vetting } = await admin
    .from("investor_vetting_reports")
    .select("auth_user_id")
    .eq("auth_user_id", authUserId)
    .maybeSingle();

  if (vetting && !forceAi) {
    return { ok: true };
  }

  if (vetting && forceAi) {
    const { data: job } = await admin
      .from("enrichment_jobs")
      .select("id, raw_json")
      .eq("auth_user_id", authUserId)
      .eq("status", "complete")
      .not("raw_json", "is", null)
      .order("completed_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (job?.raw_json != null) {
      try {
        const ai = await extractVettingFromEnrichmentJson(job.raw_json);
        await admin.from("investor_vetting_reports").upsert(
          {
            auth_user_id: authUserId,
            enrichment_job_id: job.id,
            investment_thesis: ai.investment_thesis,
            preferred_stage: ai.preferred_startup_stage,
            habits_and_red_flags: ai.notable_habits_and_red_flags,
            raw_ai_output: ai as unknown as Record<string, unknown>,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "auth_user_id" }
        );
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e instanceof Error ? e.message : "AI extraction failed" };
      }
    }
  }

  const { data: profile } = await admin
    .from("investor_profiles")
    .select("linkedin_url")
    .eq("id", authUserId)
    .maybeSingle();

  const linkedinUrl = typeof profile?.linkedin_url === "string" ? profile.linkedin_url.trim() : "";
  if (!linkedinUrl || !linkedinUrl.includes("linkedin.com")) {
    return { ok: false, error: "Add your LinkedIn profile URL to your investor profile to run enrichment." };
  }

  const enriched = await EnrichmentService.enrichInvestorProfile(authUserId, linkedinUrl);
  if (!enriched.ok) {
    return { ok: false, error: enriched.message };
  }

  try {
    const ai = await extractVettingFromEnrichmentJson(enriched.raw);
    await admin.from("investor_vetting_reports").upsert(
      {
        auth_user_id: authUserId,
        enrichment_job_id: enriched.jobId && enriched.jobId.length > 0 ? enriched.jobId : null,
        investment_thesis: ai.investment_thesis,
        preferred_stage: ai.preferred_startup_stage,
        habits_and_red_flags: ai.notable_habits_and_red_flags,
        raw_ai_output: ai as unknown as Record<string, unknown>,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "auth_user_id" }
    );
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "AI extraction failed" };
  }

  return { ok: true };
}
