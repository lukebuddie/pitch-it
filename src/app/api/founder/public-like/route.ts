import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { shouldUsePublicLikeFallback, togglePublicLikeWithServiceRole } from "@/lib/founder/togglePublicLike";
import { notifyBelieverMilestoneIfNeeded } from "@/lib/notifications/believerMilestone";

type Body = {
  pitch_id?: string;
};

type RpcResult = { liked?: boolean; count?: number };

function parseRpcPayload(data: unknown): RpcResult {
  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    return data as RpcResult;
  }
  if (typeof data === "string") {
    try {
      return JSON.parse(data) as RpcResult;
    } catch {
      return {};
    }
  }
  return {};
}

export async function POST(request: Request) {
  let admin;
  try {
    admin = createSupabaseAdmin();
  } catch {
    return NextResponse.json({ error: "Server misconfigured." }, { status: 500 });
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !anonKey) {
    return NextResponse.json({ error: "Missing Supabase URL or anon key." }, { status: 500 });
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

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const pitchId = body.pitch_id?.trim();
  if (!pitchId) {
    return NextResponse.json({ error: "pitch_id is required." }, { status: 400 });
  }

  const userClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });

  const { data: rpcData, error: rpcError } = await userClient.rpc("toggle_public_like", {
    p_pitch_id: pitchId,
  });

  if (!rpcError) {
    const parsed = parseRpcPayload(rpcData);
    const liked = Boolean(parsed.liked);
    const count = typeof parsed.count === "number" ? parsed.count : 0;
    try {
      await notifyBelieverMilestoneIfNeeded(admin, user.id, pitchId, liked, count);
    } catch (e) {
      console.warn("[public-like] believer milestone notify:", e);
    }
    return NextResponse.json({ success: true, liked, count });
  }

  const msg = (rpcError.message ?? "").toLowerCase();
  const authLikeFailure =
    msg.includes("not authenticated") ||
    msg.includes("permission denied") ||
    rpcError.code === "42501";

  if (!shouldUsePublicLikeFallback(rpcError) && !authLikeFailure) {
    return NextResponse.json({ error: rpcError.message }, { status: 500 });
  }

  try {
    const { liked, count } = await togglePublicLikeWithServiceRole(admin, user.id, pitchId);
    try {
      await notifyBelieverMilestoneIfNeeded(admin, user.id, pitchId, liked, count);
    } catch (e) {
      console.warn("[public-like] believer milestone notify:", e);
    }
    return NextResponse.json({ success: true, liked, count });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Could not update public like." },
      { status: 500 }
    );
  }
}
