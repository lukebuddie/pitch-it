import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { fetchConnectionById } from "@/lib/supabase/connectionQueries";

const isJwtLike = (value: string) => value.split(".").length === 3;

async function getUserFromBearer(request: Request) {
  const authHeader = request.headers.get("Authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "")?.trim() ?? "";
  if (!token) return { user: null as null, error: "Missing Authorization bearer token." };

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !anonKey) {
    return { user: null as null, error: "Missing Supabase env." };
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return { user: null as null, error: error?.message ?? "Invalid session." };
  }
  return { user: data.user, error: null as null };
}

function pickUrlForReader(profile: Record<string, unknown>): string | null {
  const firmSite =
    typeof profile.firm_website === "string"
      ? profile.firm_website.trim()
      : typeof profile.firm_url === "string"
        ? profile.firm_url.trim()
        : typeof profile.website_url === "string"
          ? profile.website_url.trim()
          : "";
  const li = typeof profile.linkedin_url === "string" ? profile.linkedin_url.trim() : "";
  const raw = firmSite || li;
  if (!raw) return null;
  try {
    const u = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
    if (!/^https?:$/i.test(u.protocol)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

async function fetchReaderPlainText(url: string): Promise<string | null> {
  try {
    const reader = `https://r.jina.ai/${encodeURIComponent(url)}`;
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 14_000);
    const res = await fetch(reader, {
      signal: ctrl.signal,
      headers: { Accept: "text/plain" },
    });
    clearTimeout(t);
    if (!res.ok) return null;
    const text = await res.text();
    const trimmed = text.trim();
    if (!trimmed) return null;
    return trimmed.length > 12_000 ? `${trimmed.slice(0, 12_000)}…` : trimmed;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  try {
    const { user, error: authError } = await getUserFromBearer(request);
    if (!user) {
      return NextResponse.json({ error: authError ?? "Unauthorized" }, { status: 401 });
    }

    const connectionId = new URL(request.url).searchParams.get("connectionId")?.trim();
    if (!connectionId) {
      return NextResponse.json({ error: "connectionId is required." }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!supabaseUrl || !serviceKey || !isJwtLike(serviceKey)) {
      return NextResponse.json({ error: "Server Supabase configuration error." }, { status: 500 });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: conn, error: cErr } = await fetchConnectionById(admin, connectionId);
    if (cErr) {
      return NextResponse.json({ error: cErr.message }, { status: 500 });
    }
    if (!conn || !conn.pitch_id || !conn.vc_id) {
      return NextResponse.json({ error: "Connection not found." }, { status: 404 });
    }

    const pitchId = conn.pitch_id;
    const vcId = conn.vc_id;

    const { data: pitch } = await admin
      .from("pitches")
      .select("founder_id, founder_email")
      .eq("id", pitchId)
      .maybeSingle();

    const pitchRow = pitch as { founder_id?: string | null; founder_email?: string | null } | null;
    const isFounderOwner =
      pitchRow?.founder_id === user.id ||
      (typeof pitchRow?.founder_email === "string" &&
        user.email &&
        pitchRow.founder_email.trim().toLowerCase() === user.email.trim().toLowerCase());

    if (!isFounderOwner) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const { data: prof, error: pErr } = await admin.from("investor_profiles").select("*").eq("id", vcId).maybeSingle();
    if (pErr) {
      return NextResponse.json({ error: pErr.message }, { status: 500 });
    }
    const profile = (prof as Record<string, unknown> | null) ?? {};

    const investorName =
      typeof profile.full_name === "string" && profile.full_name.trim() ? profile.full_name.trim() : "Investor";
    const firmName =
      typeof profile.vc_firm_name === "string" && profile.vc_firm_name.trim()
        ? profile.vc_firm_name.trim()
        : null;
    const linkedinUrl =
      typeof profile.linkedin_url === "string" && profile.linkedin_url.trim()
        ? profile.linkedin_url.trim()
        : null;
    const calendlyUrl =
      typeof profile.calendly_url === "string" && profile.calendly_url.trim()
        ? profile.calendly_url.trim()
        : null;

    const readUrl = pickUrlForReader(profile);
    let portfolioText: string | null = null;
    let portfolioSource: string | null = null;
    if (readUrl) {
      portfolioText = await fetchReaderPlainText(readUrl);
      portfolioSource = readUrl;
    }

    return NextResponse.json({
      investorName,
      firmName,
      linkedinUrl,
      calendlyUrl,
      portfolioText,
      portfolioSource,
      hint:
        portfolioText === null
          ? "Could not fetch a readable summary (site may block bots, or no URL on file). LinkedIn and firm links are still available below."
          : null,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to load investor context." },
      { status: 500 }
    );
  }
}
