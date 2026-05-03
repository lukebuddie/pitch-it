import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import {
  fetchCofounderDealRoomMessages,
  fetchConnectionById,
  inferConnectionChannel,
  insertDealRoomCofounderMessage,
} from "@/lib/supabase/connectionQueries";

type CofounderMessageRow = {
  id: string;
  connection_id: string;
  sender_id: string | null;
  content: string;
  created_at: string;
  read_at: string | null;
};

async function assertCofounderParticipant(
  admin: ReturnType<typeof createSupabaseAdmin>,
  userId: string,
  userEmail: string | null | undefined,
  connectionId: string
): Promise<
  | { ok: true; connection: { id: string; pitch_id: string; vc_id: string | null } }
  | { ok: false; status: number; error: string }
> {
  const { data: conn, error: connError } = await fetchConnectionById(admin, connectionId);

  if (connError) {
    return { ok: false, status: 500, error: connError.message };
  }
  if (!conn) {
    return { ok: false, status: 404, error: "Connection not found." };
  }

  if (inferConnectionChannel(conn) !== "cofounder") {
    return { ok: false, status: 400, error: "Not a co-founder channel." };
  }

  const pitchId = conn.pitch_id as string;
  const vcId = conn.vc_id as string | null;

  const { data: pitch, error: pitchError } = await admin
    .from("pitches")
    .select("founder_id, founder_email")
    .eq("id", pitchId)
    .maybeSingle();

  if (pitchError) {
    return { ok: false, status: 500, error: pitchError.message };
  }
  if (!pitch) {
    return { ok: false, status: 404, error: "Pitch not found." };
  }

  const ownerById = pitch.founder_id === userId;
  const ownerByEmail =
    typeof pitch.founder_email === "string" &&
    userEmail &&
    pitch.founder_email.trim().toLowerCase() === userEmail.trim().toLowerCase();
  const isRequester = vcId !== null && vcId === userId;

  if (!ownerById && !ownerByEmail && !isRequester) {
    return { ok: false, status: 403, error: "Forbidden." };
  }

  return {
    ok: true,
    connection: { id: conn.id as string, pitch_id: pitchId, vc_id: vcId },
  };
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

  const connectionId = new URL(request.url).searchParams.get("connectionId")?.trim();
  if (!connectionId) {
    return NextResponse.json({ error: "connectionId is required." }, { status: 400 });
  }

  const gate = await assertCofounderParticipant(admin, user.id, user.email, connectionId);
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }

  const { data: pitch, error: pitchMetaError } = await admin
    .from("pitches")
    .select("startup_name, video_url, funding_goal, the_ask")
    .eq("id", gate.connection.pitch_id)
    .maybeSingle();

  if (pitchMetaError) {
    return NextResponse.json({ error: pitchMetaError.message }, { status: 500 });
  }

  const { data: rows, error: msgError } = await fetchCofounderDealRoomMessages(admin, connectionId, true);

  if (msgError) {
    return NextResponse.json({ error: msgError.message }, { status: 500 });
  }

  return NextResponse.json({
    messages: (rows as CofounderMessageRow[]) ?? [],
    startupName:
      typeof pitch?.startup_name === "string" && pitch.startup_name.trim()
        ? pitch.startup_name.trim()
        : "Startup",
    videoUrl: pitch?.video_url ?? null,
    theAsk:
      (typeof pitch?.the_ask === "string" && pitch.the_ask.trim()) ||
      (typeof pitch?.funding_goal === "string" && pitch.funding_goal.trim()) ||
      null,
  });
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
    data: { user },
    error: authError,
  } = await admin.auth.getUser(token);
  if (authError || !user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: { connectionId?: string; content?: string };
  try {
    body = (await request.json()) as { connectionId?: string; content?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const connectionId = body.connectionId?.trim();
  const content = body.content?.trim();
  if (!connectionId || !content) {
    return NextResponse.json({ error: "connectionId and content are required." }, { status: 400 });
  }

  const gate = await assertCofounderParticipant(admin, user.id, user.email, connectionId);
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }

  const { data: inserted, error: insertError } = await insertDealRoomCofounderMessage(admin, {
    connection_id: connectionId,
    sender_id: user.id,
    content,
    channel_type: "cofounder",
  });

  if (insertError) {
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  return NextResponse.json({ message: inserted as CofounderMessageRow });
}
