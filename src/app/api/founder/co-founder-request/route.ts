import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

type Body = {
  pitch_id?: string;
  message?: string;
};

function displayNameFromAuthUser(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): string {
  const meta = user.user_metadata ?? {};
  const full =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    "";
  if (full) return full;
  const email = user.email?.trim();
  if (email) return email.split("@")[0] ?? email;
  return "Founder";
}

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
    data: { user: sessionUser },
    error: sessionError,
  } = await admin.auth.getUser(token);
  if (sessionError || !sessionUser) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const pitchId = body.pitch_id?.trim();
  const message = body.message?.trim();
  if (!pitchId || !message) {
    return NextResponse.json({ error: "pitch_id and message are required." }, { status: 400 });
  }

  const { data: adminUserData, error: adminUserError } = await admin.auth.admin.getUserById(sessionUser.id);
  if (adminUserError || !adminUserData?.user) {
    return NextResponse.json(
      { error: adminUserError?.message ?? "Could not load user profile." },
      { status: 500 }
    );
  }

  const authUser = adminUserData.user;
  const requesterName = displayNameFromAuthUser(authUser);
  const requesterEmail = authUser.email?.trim() ?? null;

  const { error: insertError } = await admin.from("co_founder_requests").insert({
    pitch_id: pitchId,
    requester_id: sessionUser.id,
    requester_name: requesterName,
    requester_email: requesterEmail,
    message,
  });

  if (insertError) {
    if (insertError.code === "23505") {
      return NextResponse.json({ error: "A co-founder request already exists for this pitch." }, { status: 409 });
    }
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
