import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { markInvestorMessagesRead } from "@/lib/dealRoom/messagesWithOptionalReadAt";
import { fetchConnectionById, inferConnectionChannel, updateCofounderDealRoomReadReceipts } from "@/lib/supabase/connectionQueries";

const isJwtLike = (value: string) => value.split(".").length === 3;

async function getUserFromBearer(request: Request) {
  const authHeader = request.headers.get("Authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "")?.trim() ?? "";
  if (!token) return { user: null as null, error: "Missing Authorization bearer token." };

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !anonKey) {
    return { user: null as null, error: "Missing Supabase env." };
  }

  const supabase = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    return { user: null as null, error: error?.message ?? "Invalid session." };
  }
  return { user: data.user, error: null as null };
}

type Body = {
  connectionId?: string;
  channel?: "investor" | "cofounder";
};

export async function POST(request: Request) {
  try {
    const { user, error: authError } = await getUserFromBearer(request);
    if (!user) {
      return NextResponse.json({ error: authError ?? "Unauthorized" }, { status: 401 });
    }

    let body: Body;
    try {
      body = (await request.json()) as Body;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const connectionId = body.connectionId?.trim();
    const channel = body.channel ?? "investor";
    if (!connectionId) {
      return NextResponse.json({ error: "connectionId is required." }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!supabaseUrl || !serviceKey || !isJwtLike(serviceKey)) {
      return NextResponse.json({ error: "Server Supabase configuration error." }, { status: 500 });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: conn, error: cErr } = await fetchConnectionById(admin, connectionId);

    if (cErr) {
      return NextResponse.json({ error: cErr.message }, { status: 500 });
    }
    if (!conn) {
      return NextResponse.json({ error: "Connection not found." }, { status: 404 });
    }

    const pitchId = conn.pitch_id as string;
    const vcId = conn.vc_id as string | null;
    const connChannel = inferConnectionChannel(conn);

    const { data: pitch } = await admin
      .from("pitches")
      .select("founder_id, founder_email")
      .eq("id", pitchId)
      .maybeSingle();

    const pitchRow = pitch as { founder_id?: string | null; founder_email?: string | null } | null;
    const isFounderOwner =
      pitchRow?.founder_id === user.id ||
      (typeof pitchRow?.founder_email === "string" &&
        user.email &&
        pitchRow.founder_email.trim().toLowerCase() === user.email.trim().toLowerCase());

    const isCofounderThread = connChannel === "cofounder";
    if (channel === "cofounder" && !isCofounderThread) {
      return NextResponse.json({ error: "Connection is not a co-founder channel." }, { status: 400 });
    }
    if (channel === "investor" && isCofounderThread) {
      return NextResponse.json({ error: "Use channel cofounder for this connection." }, { status: 400 });
    }

    const isCounterparty = vcId !== null && vcId === user.id;
    if (!isFounderOwner && !isCounterparty) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const nowIso = new Date().toISOString();

    if (channel === "cofounder") {
      const { error: uErr } = await updateCofounderDealRoomReadReceipts(admin, connectionId, user.id, nowIso);

      if (uErr) {
        return NextResponse.json({ error: uErr.message }, { status: 500 });
      }
    } else {
      const { error: uErr } = await markInvestorMessagesRead(admin, connectionId, user.id, nowIso);

      if (uErr) {
        return NextResponse.json({ error: uErr.message }, { status: 500 });
      }
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to mark read." },
      { status: 500 }
    );
  }
}
