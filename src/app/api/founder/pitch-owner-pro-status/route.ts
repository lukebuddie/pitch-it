import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { hasExploreBoost } from "@/lib/tiers/config";
import { getUserTier } from "@/lib/tiers/getUserTier";

type Body = { pitchIds?: string[] };

export async function POST(request: Request) {
  let admin;
  try {
    admin = createSupabaseAdmin();
  } catch {
    return NextResponse.json({ error: "Server misconfigured." }, { status: 500 });
  }

  const token = request.headers.get("Authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const {
    data: { user },
    error: authError,
  } = await admin.auth.getUser(token);
  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const pitchIds = Array.from(new Set((body.pitchIds ?? []).map((id) => id.trim()).filter(Boolean))).slice(0, 200);
  if (pitchIds.length === 0) {
    return NextResponse.json({ isProByPitchId: {} as Record<string, boolean> });
  }

  const { data: pitchRows, error: pErr } = await admin.from("pitches").select("id, founder_id").in("id", pitchIds);
  if (pErr) {
    return NextResponse.json({ error: pErr.message }, { status: 500 });
  }

  const rows = (pitchRows as { id: string; founder_id: string | null }[]) ?? [];
  const founderIds = Array.from(new Set(rows.map((r) => r.founder_id).filter((v): v is string => Boolean(v))));

  const tierByFounder = new Map<string, string>();
  if (founderIds.length > 0) {
    const { data: tiers } = await admin
      .from("user_tiers")
      .select("user_id, tier, tier_expires_at")
      .in("user_id", founderIds);

    const now = Date.now();
    for (const t of (tiers as {
      user_id: string;
      tier?: string | null;
      tier_expires_at?: string | null;
    }[]) ?? []) {
      const exp = t.tier_expires_at ? new Date(t.tier_expires_at).getTime() : null;
      const expired = exp !== null && !Number.isNaN(exp) && exp < now;
      const raw = expired ? "free" : (t.tier ?? "free").trim();
      tierByFounder.set(t.user_id, raw);
    }
  }

  const isProByPitchId: Record<string, boolean> = {};
  for (const r of rows) {
    const tid = r.founder_id ? tierByFounder.get(r.founder_id) : undefined;
    const tier = tid ?? "free";
    isProByPitchId[r.id] = hasExploreBoost(tier);
  }

  return NextResponse.json({ isProByPitchId });
}
