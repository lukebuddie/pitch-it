import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

type Body = {
  request_id?: string;
  action?: "accept" | "decline";
};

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

  const requestId = body.request_id?.trim();
  const action = body.action;
  if (!requestId || (action !== "accept" && action !== "decline")) {
    return NextResponse.json({ error: "request_id and action (accept|decline) are required." }, { status: 400 });
  }

  const nextStatus = action === "accept" ? "accepted" : "declined";

  const { data: row, error: fetchError } = await admin
    .from("co_founder_requests")
    .select("id, pitch_id, requester_name, requester_email, status")
    .eq("id", requestId)
    .maybeSingle();

  if (fetchError) {
    return NextResponse.json({ error: fetchError.message }, { status: 500 });
  }
  if (!row) {
    return NextResponse.json({ error: "Request not found." }, { status: 404 });
  }

  const pitchId = row.pitch_id as string;
  const { data: pitch, error: pitchError } = await admin
    .from("pitches")
    .select("id, founder_id, founder_email")
    .eq("id", pitchId)
    .maybeSingle();

  if (pitchError) {
    return NextResponse.json({ error: pitchError.message }, { status: 500 });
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

  const { error: updateError } = await admin
    .from("co_founder_requests")
    .update({ status: nextStatus })
    .eq("id", requestId)
    .eq("pitch_id", pitchId);

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 500 });
  }

  if (action === "accept") {
    const requesterEmail = typeof row.requester_email === "string" ? row.requester_email.trim() : "";
    const requesterName = typeof row.requester_name === "string" ? row.requester_name.trim() : "A founder";
    const founderEmail = typeof pitch.founder_email === "string" ? pitch.founder_email.trim() : user.email ?? "";

    if (founderEmail) {
      const { error: notifError } = await admin.from("notifications").insert({
        type: "co_founder_accepted",
        pitch_id: pitchId,
        founder_email: founderEmail,
        title: "Co-founder request accepted",
        message: `You accepted ${requesterName}'s request to collaborate.${requesterEmail ? ` Reach them at ${requesterEmail}.` : ""}`,
      });
      if (notifError) {
        console.warn("[co-founder-respond] notification insert:", notifError.message);
      }
    }
  }

  return NextResponse.json({ success: true, status: nextStatus });
}
