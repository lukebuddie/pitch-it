import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { hasFeature } from "@/lib/tiers/config";
import { getUserTier } from "@/lib/tiers/getUserTier";

function bump(map: Record<string, number>, key: string | null | undefined) {
  const k = key?.trim();
  if (!k) return;
  map[k] = (map[k] ?? 0) + 1;
}

export async function GET(request: Request) {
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

  const pitchId = new URL(request.url).searchParams.get("pitchId")?.trim();
  if (!pitchId) {
    return NextResponse.json({ error: "pitchId is required." }, { status: 400 });
  }

  const { data: pitch, error: pitchErr } = await admin
    .from("pitches")
    .select("id, founder_id, founder_email")
    .eq("id", pitchId)
    .maybeSingle();

  if (pitchErr) {
    return NextResponse.json({ error: pitchErr.message }, { status: 500 });
  }
  if (!pitch) {
    return NextResponse.json({ error: "Pitch not found." }, { status: 404 });
  }

  const ownerById = pitch.founder_id === user.id;
  const ownerByEmail =
    typeof pitch.founder_email === "string" &&
    user.email &&
    pitch.founder_email.trim().toLowerCase() === user.email.trim().toLowerCase();
  if (!ownerById && !ownerByEmail) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const tier = await getUserTier(user.id);
  if (!hasFeature(tier, "canSeeBelieverAnalytics")) {
    return NextResponse.json({ locked: true as const });
  }

  const { data: likes, error: likesErr } = await admin
    .from("pitch_public_likes")
    .select("user_id")
    .eq("pitch_id", pitchId);

  if (likesErr) {
    return NextResponse.json({ error: likesErr.message }, { status: 500 });
  }

  const userIds = Array.from(
    new Set((likes as { user_id: string }[] | null)?.map((r) => r.user_id) ?? [])
  );

  const universities: Record<string, number> = {};
  const stages: Record<string, number> = {};
  const industries: Record<string, number> = {};

  for (const uid of userIds) {
    const { data: likerPitch } = await admin
      .from("pitches")
      .select("university, startup_stage, industry")
      .eq("founder_id", uid)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const lp = likerPitch as {
      university?: string | null;
      startup_stage?: string | null;
      industry?: string | null;
    } | null;

    bump(universities, lp?.university ?? "Unknown");
    bump(stages, lp?.startup_stage ?? "Unknown");
    bump(industries, lp?.industry ?? "Unknown");
  }

  return NextResponse.json({
    locked: false as const,
    believerCount: userIds.length,
    universities,
    stages,
    industries,
  });
}
