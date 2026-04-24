/** Normalized enrichment outcome for Layer 2 → Layer 3 handoff */
export type EnrichmentErrorCode =
  | "PROFILE_NOT_FOUND"
  | "RATE_LIMITED"
  | "MISSING_PROFILE_URL"
  | "UNKNOWN";

export type EnrichmentServiceResult =
  | {
      ok: true;
      jobId: string;
      raw: unknown;
    }
  | {
      ok: false;
      code: EnrichmentErrorCode;
      message: string;
    };
