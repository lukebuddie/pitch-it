import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { after } from "next/server";
import { runInvestorEnrichmentPipeline } from "@/lib/linkedin-enrichment/pipeline";
import { inngest } from "@/inngest/client";

export const runtime = "nodejs";

async function getBearerUser(request: Request) {
  const authHeader = request.headers.get("Authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "").trim() ?? "";
  if (!token) return { user: null as null, error: "Unauthorized." };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anon) return { user: null as null, error: "Server misconfigured." };

  const supabase = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token);
  if (error || !user) return { user: null as null, error: error?.message ?? "Unauthorized." };
  return { user, error: null as null };
}

/**
 * Manually (re)run enrichment + AI vetting for the signed-in investor (e.g. after adding LinkedIn URL).
 * Body (optional JSON): `{ "forceAiRegenerate": true }` — re-run AI on cached enrichment only (saves Proxycurl credits).
 */
export async function POST(request: Request) {
  const { user, error: authError } = await getBearerUser(request);
  if (!user) {
    return NextResponse.json({ error: authError ?? "Unauthorized." }, { status: 401 });
  }

  let forceAiRegenerate = false;
  try {
    const ct = request.headers.get("content-type") ?? "";
    if (ct.includes("application/json")) {
      const body = (await request.json()) as { forceAiRegenerate?: boolean };
      forceAiRegenerate = body.forceAiRegenerate === true;
    }
  } catch {
    // ignore malformed body
  }

  if (process.env.INNGEST_EVENT_KEY) {
    await inngest.send({
      name: "app/investor.enrichment.requested",
      data: { authUserId: user.id, forceAiRegenerate },
    });
    return NextResponse.json({ ok: true, mode: "inngest" });
  }

  after(async () => {
    try {
      await runInvestorEnrichmentPipeline(user.id, { forceAiRegenerate });
    } catch (e) {
      console.error("[enrichment/trigger]", e);
    }
  });

  return NextResponse.json({ ok: true, mode: "async" });
}
