import type { ProxycurlPersonProfile } from "./proxycurlTypes";

const BASE = "https://nubela.co/proxycurl/api/v2/linkedin";

export type ProxycurlFetchResult =
  | { ok: true; data: ProxycurlPersonProfile }
  | { ok: false; code: "PROFILE_NOT_FOUND" | "RATE_LIMITED" | "UNKNOWN"; message: string; status?: number };

function getApiKey(): string {
  const key = process.env.PROXYCURL_API_KEY?.trim();
  if (!key) {
    throw new Error("PROXYCURL_API_KEY is not set.");
  }
  return key;
}

/**
 * Fetches normalized LinkedIn profile JSON via Proxycurl.
 */
export async function fetchProxycurlProfile(linkedinProfileUrl: string): Promise<ProxycurlFetchResult> {
  const params = new URLSearchParams({
    url: linkedinProfileUrl,
    skills: "include",
    use_cache: "if-present",
  });

  const res = await fetch(`${BASE}?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${getApiKey()}`,
    },
    next: { revalidate: 0 },
  });

  const json = (await res.json()) as ProxycurlPersonProfile & { status?: number };

  if (res.status === 404) {
    return { ok: false, code: "PROFILE_NOT_FOUND", message: json.message ?? "Profile not found.", status: 404 };
  }
  if (res.status === 429) {
    return { ok: false, code: "RATE_LIMITED", message: "Proxycurl rate limited.", status: 429 };
  }
  if (!res.ok) {
    return {
      ok: false,
      code: "UNKNOWN",
      message: json.message ?? json.error ?? `Proxycurl error ${res.status}`,
      status: res.status,
    };
  }

  return { ok: true, data: json };
}
