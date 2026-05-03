import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { displayNameFromAuthUser } from "@/lib/notifications/authDisplayName";
import { getNotificationSiteOrigin } from "@/lib/notifications/siteOrigin";
import { sendNotificationEmail } from "@/lib/notifications/sendEmail";
import { coFounderAcceptedEmail, coFounderAcceptedSubject } from "@/lib/notifications/templates";
import {
  countDealRoomCofounderMessages,
  findCofounderConnectionId,
  insertCofounderConnectionRow,
  insertDealRoomCofounderMessage,
} from "@/lib/supabase/connectionQueries";

type Body = {
  requestId?: string;
  pitchId?: string;
  requesterId?: string;
};

const WELCOME =
  "Great to connect! I accepted your request to build together. What would you like to discuss first?";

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

  const requestId = body.requestId?.trim();
  const pitchId = body.pitchId?.trim();
  const requesterId = body.requesterId?.trim();
  if (!requestId || !pitchId || !requesterId) {
    return NextResponse.json(
      { error: "requestId, pitchId, and requesterId are required." },
      { status: 400 }
    );
  }

  const { data: reqRow, error: reqFetchError } = await admin
    .from("co_founder_requests")
    .select("id, pitch_id, requester_id, requester_name, requester_email, status")
    .eq("id", requestId)
    .maybeSingle();

  if (reqFetchError) {
    return NextResponse.json({ error: reqFetchError.message }, { status: 500 });
  }
  if (!reqRow) {
    return NextResponse.json({ error: "Request not found." }, { status: 404 });
  }

  if ((reqRow.pitch_id as string) !== pitchId) {
    return NextResponse.json({ error: "Pitch does not match this request." }, { status: 400 });
  }
  if ((reqRow.requester_id as string) !== requesterId) {
    return NextResponse.json({ error: "Requester does not match this request." }, { status: 400 });
  }
  if ((reqRow.status as string) !== "pending") {
    return NextResponse.json({ error: "This request is no longer pending." }, { status: 409 });
  }

  const { data: pitch, error: pitchError } = await admin
    .from("pitches")
    .select("id, founder_id, founder_email, startup_name")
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

  const { id: existingId, error: existingErr } = await findCofounderConnectionId(
    admin,
    pitchId,
    requesterId,
    requestId
  );

  if (existingErr) {
    return NextResponse.json({ error: existingErr.message }, { status: 500 });
  }

  let connectionId: string | null = existingId;

  if (!connectionId) {
    const insertPayload: Record<string, unknown> = {
      pitch_id: pitchId,
      investor_user_id: requesterId,
      vc_id: requesterId,
      status: "matched",
      channel_type: "cofounder",
      cofounder_request_id: requestId,
    };

    const { data: inserted, error: insertError } = await insertCofounderConnectionRow(admin, insertPayload);

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }
    connectionId = inserted?.id ?? null;
  }

  if (!connectionId) {
    return NextResponse.json({ error: "Could not create connection." }, { status: 500 });
  }

  const { error: updateReqError } = await admin
    .from("co_founder_requests")
    .update({ status: "accepted" })
    .eq("id", requestId)
    .eq("pitch_id", pitchId)
    .eq("status", "pending");

  if (updateReqError) {
    return NextResponse.json({ error: updateReqError.message }, { status: 500 });
  }

  const { count: existingWelcomeCount, error: countErr } = await countDealRoomCofounderMessages(
    admin,
    connectionId
  );

  if (countErr) {
    return NextResponse.json({ error: countErr.message }, { status: 500 });
  }

  if ((existingWelcomeCount ?? 0) === 0) {
    const { error: welcomeError } = await insertDealRoomCofounderMessage(admin, {
      connection_id: connectionId,
      sender_id: user.id,
      content: WELCOME,
      channel_type: "cofounder",
    });

    if (welcomeError) {
      console.warn("[accept-cofounder-request] welcome message:", welcomeError.message);
      return NextResponse.json(
        {
          error:
            welcomeError.message +
            " (Ensure deal_room_messages exists — run supabase/migrations/20260502000004_cofounder_messaging_schema.sql.)",
        },
        { status: 500 }
      );
    }
  }

  const { data: ownerAuth } = await admin.auth.admin.getUserById(user.id);
  const founderName = ownerAuth?.user ? displayNameFromAuthUser(ownerAuth.user) : displayNameFromAuthUser(user);
  const startupName =
    typeof pitch.startup_name === "string" && pitch.startup_name.trim()
      ? pitch.startup_name.trim()
      : "your pitch";
  const requesterEmail =
    typeof reqRow.requester_email === "string" ? reqRow.requester_email.trim() : "";
  const requesterName =
    typeof reqRow.requester_name === "string" && reqRow.requester_name.trim()
      ? reqRow.requester_name.trim()
      : "there";

  if (requesterEmail) {
    const origin = getNotificationSiteOrigin();
    const threadUrl = `${origin}/founder/messages/cofounder/${connectionId}`;
    await sendNotificationEmail({
      to: requesterEmail,
      subject: coFounderAcceptedSubject(founderName, startupName),
      html: coFounderAcceptedEmail({
        requesterName,
        founderName,
        startupName,
        threadUrl,
      }),
    });
  }

  return NextResponse.json({ success: true, connectionId });
}
