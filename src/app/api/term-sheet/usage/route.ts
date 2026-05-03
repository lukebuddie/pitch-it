import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getLimit } from "@/lib/tiers/config";
import { getUserTier } from "@/lib/tiers/getUserTier";
import { countTermSheetAnalysesThisMonth } from "@/lib/tiers/termSheetUsage";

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
  if (authError || !user?.id) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const tier = await getUserTier(user.id);
  const limit = getLimit(tier, "termSheetAnalysisLimit");
  const usedThisMonth = await countTermSheetAnalysesThisMonth(admin, user.id);

  return NextResponse.json({
    tier,
    limit,
    usedThisMonth,
  });
}
