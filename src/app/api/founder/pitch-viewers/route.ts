import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { displayNameFromAuthUser } from "@/lib/notifications/authDisplayName";
import { hasFeature } from "@/lib/tiers/config";
import { getUserTier } from "@/lib/tiers/getUserTier";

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
  const unlocked = hasFeature(tier, "canSeeWhoViewedPitch");

  const { data: views, error: viewErr } = await admin
    .from("pitch_vc_views")
    .select("investor_user_id, first_viewed_at")
    .eq("pitch_id", pitchId)
    .order("first_viewed_at", { ascending: false })
    .limit(200);

  if (viewErr) {
    return NextResponse.json({ error: viewErr.message }, { status: 500 });
  }

  const rows = (views as { investor_user_id: string; first_viewed_at: string }[]) ?? [];
  const count = rows.length;

  if (!unlocked) {
    return NextResponse.json({
      locked: true as const,
      count,
      viewers: [] as unknown[],
    });
  }

  type ViewerOut = {
    userId: string;
    name: string;
    firmName: string | null;
    viewedAt: string;
    avatarUrl: string | null;
  };

  const viewers: ViewerOut[] = [];

  for (const row of rows.slice(0, 100)) {
    const uid = row.investor_user_id;
    const { data: profile } = await admin
      .from("investor_profiles")
      .select("full_name, vc_firm_name")
      .eq("id", uid)
      .maybeSingle();

    const prof = profile as { full_name?: string | null; vc_firm_name?: string | null } | null;

    if (prof?.full_name?.trim()) {
      viewers.push({
        userId: uid,
        name: prof.full_name.trim(),
        firmName: prof.vc_firm_name?.trim() ?? null,
        viewedAt: row.first_viewed_at,
        avatarUrl: null,
      });
      continue;
    }

    const { data: authRow } = await admin.auth.admin.getUserById(uid);
    const nm = authRow?.user ? displayNameFromAuthUser(authRow.user) : "Viewer";
    viewers.push({
      userId: uid,
      name: nm,
      firmName: null,
      viewedAt: row.first_viewed_at,
      avatarUrl: null,
    });
  }

  return NextResponse.json({
    locked: false as const,
    count,
    viewers,
  });
}
