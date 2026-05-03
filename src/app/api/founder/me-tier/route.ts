import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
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
    error,
  } = await admin.auth.getUser(token);
  if (error || !user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const tier = await getUserTier(user.id);

  return NextResponse.json({
    tier,
    readReceipts: hasFeature(tier, "canSeeReadReceipts"),
    exportConnections: hasFeature(tier, "canExportConnections"),
    seeWhoViewed: hasFeature(tier, "canSeeWhoViewedPitch"),
    believerAnalytics: hasFeature(tier, "canSeeBelieverAnalytics"),
  });
}
