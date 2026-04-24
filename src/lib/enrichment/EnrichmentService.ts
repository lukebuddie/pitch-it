import { createHash } from "crypto";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { fetchProxycurlProfile } from "./proxycurlClient";
import type { EnrichmentServiceResult } from "./types";

function idempotencyKey(authUserId: string, linkedinProfileUrl: string): string {
  return createHash("sha256").update(`${authUserId}:${linkedinProfileUrl}`).digest("hex");
}

/**
 * Layer 2: Proxycurl enrichment with idempotent caching per (user + profile URL).
 */
export class EnrichmentService {
  static async enrichInvestorProfile(
    authUserId: string,
    linkedinProfileUrl: string
  ): Promise<EnrichmentServiceResult> {
    const admin = createSupabaseAdmin();
    const key = idempotencyKey(authUserId, linkedinProfileUrl);

    const { data: existing } = await admin
      .from("enrichment_jobs")
      .select("id, status, raw_json")
      .eq("idempotency_key", key)
      .maybeSingle();

    if (existing?.status === "complete" && existing.raw_json != null) {
      return { ok: true, jobId: existing.id, raw: existing.raw_json };
    }

    const prox = await fetchProxycurlProfile(linkedinProfileUrl);
    if (!prox.ok) {
      await admin.from("enrichment_jobs").upsert(
        {
          auth_user_id: authUserId,
          linkedin_profile_url: linkedinProfileUrl,
          status: "failed",
          provider: "proxycurl",
          error_code: prox.code,
          error_message: prox.message,
          idempotency_key: key,
          completed_at: new Date().toISOString(),
        },
        { onConflict: "idempotency_key" }
      );
      return { ok: false, code: prox.code, message: prox.message };
    }

    const { data: job, error } = await admin
      .from("enrichment_jobs")
      .upsert(
        {
          auth_user_id: authUserId,
          linkedin_profile_url: linkedinProfileUrl,
          status: "complete",
          provider: "proxycurl",
          raw_json: prox.data as unknown,
          error_code: null,
          error_message: null,
          idempotency_key: key,
          completed_at: new Date().toISOString(),
        },
        { onConflict: "idempotency_key" }
      )
      .select("id")
      .maybeSingle();

    if (error) {
      return { ok: false, code: "UNKNOWN", message: error.message };
    }

    return { ok: true, jobId: job?.id ?? "", raw: prox.data };
  }
}
