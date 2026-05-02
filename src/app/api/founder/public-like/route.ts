import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

type Body = {
  pitch_id?: string;
};

type RpcResult = { liked?: boolean; count?: number };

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
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const pitchId = body.pitch_id?.trim();
  if (!pitchId) {
    return NextResponse.json({ error: "pitch_id is required." }, { status: 400 });
  }

  const { data, error } = await admin.rpc("toggle_public_like", { p_pitch_id: pitchId });
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  let parsed: RpcResult = {};
  if (typeof data === "object" && data !== null && !Array.isArray(data)) {
    parsed = data as RpcResult;
  } else if (typeof data === "string") {
    try {
      parsed = JSON.parse(data) as RpcResult;
    } catch {
      parsed = {};
    }
  }

  const liked = Boolean(parsed.liked);
  const count = typeof parsed.count === "number" ? parsed.count : 0;

  return NextResponse.json({ success: true, liked, count });
}
