import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { effectiveSenderRoleForInvestorThread } from "@/lib/dealRoom/normalizeSenderRole";
import { fetchMessagesForConnection, insertMessageAndReturn } from "@/lib/dealRoom/messagesWithOptionalReadAt";
import { fetchConnectionById } from "@/lib/supabase/connectionQueries";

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

export async function GET(request: Request) {
  try {
    const { user, error: authError } = await getUserFromBearer(request);
    if (!user) {
      return NextResponse.json({ error: authError ?? "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const connectionId = searchParams.get("connectionId")?.trim();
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

    const { data: conn, error: connReadErr } = await fetchConnectionById(admin, connectionId);
    if (connReadErr) {
      return NextResponse.json({ error: connReadErr.message }, { status: 500 });
    }
    if (!conn) {
      return NextResponse.json({ error: "Connection not found." }, { status: 404 });
    }

    let founderId: string | null = null;
    let founderEmail: string | null = null;
    const pitchId = conn.pitch_id?.trim() || null;
    if (pitchId) {
      const { data: pitch, error: pitchErr } = await admin
        .from("pitches")
        .select("founder_id, founder_email")
        .eq("id", pitchId)
        .maybeSingle();
      if (pitchErr) {
        return NextResponse.json({ error: pitchErr.message }, { status: 500 });
      }
      founderId = typeof pitch?.founder_id === "string" ? pitch.founder_id : null;
      founderEmail =
        typeof pitch?.founder_email === "string" ? pitch.founder_email.trim().toLowerCase() : null;
    }

    const userEmail = user.email?.trim().toLowerCase() ?? "";
    const isFounderReader =
      (founderId !== null && founderId === user.id) ||
      (Boolean(userEmail) && Boolean(founderEmail) && founderEmail === userEmail);
    const isVcReader = conn.vc_id !== null && conn.vc_id === user.id;
    if (!isFounderReader && !isVcReader) {
      return NextResponse.json({ error: "Forbidden." }, { status: 403 });
    }

    const { data: messages, error } = await fetchMessagesForConnection(admin, connectionId);

    if (error) {
      return NextResponse.json(
        { error: error.message, hint: "Create the messages table (see DealRoom / API comments)." },
        { status: 500 }
      );
    }

    const normalized = messages.map((m) => ({
      ...m,
      sender_role: effectiveSenderRoleForInvestorThread(m, conn.vc_id, founderId),
    }));

    return NextResponse.json({ messages: normalized });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to load messages." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const { user, error: authError } = await getUserFromBearer(request);
    if (!user) {
      return NextResponse.json({ error: authError ?? "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as { connectionId?: string; body?: string };
    const connectionId = body.connectionId?.trim();
    const text = body.body?.trim();
    if (!connectionId) {
      return NextResponse.json({ error: "connectionId is required." }, { status: 400 });
    }
    if (!text) {
      return NextResponse.json({ error: "body is required." }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!supabaseUrl || !serviceKey || !isJwtLike(serviceKey)) {
      return NextResponse.json({ error: "Server Supabase configuration error." }, { status: 500 });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    /**
     * Resolve sender role: pitch owner must win over `vc_id` when both match the same user
     * (bad legacy rows, demo ids, or dual-role accounts), so founders are never stored as investor.
     */
    const { data: connRow, error: connErr } = await admin
      .from("connections")
      .select("vc_id, pitch_id")
      .eq("id", connectionId)
      .maybeSingle();

    if (connErr) {
      return NextResponse.json({ error: connErr.message }, { status: 500 });
    }
    if (!connRow) {
      return NextResponse.json({ error: "Connection not found." }, { status: 404 });
    }

    const vcId = (connRow as { vc_id?: string | null }).vc_id ?? null;
    const pitchId = (connRow as { pitch_id?: string | null }).pitch_id?.trim() || null;

    let isFounderOnPitch = false;
    let pitchFounderId: string | null = null;
    if (pitchId) {
      const { data: pitch, error: pitchErr } = await admin
        .from("pitches")
        .select("founder_id, founder_email")
        .eq("id", pitchId)
        .maybeSingle();
      if (pitchErr) {
        return NextResponse.json({ error: pitchErr.message }, { status: 500 });
      }
      pitchFounderId = typeof pitch?.founder_id === "string" ? pitch.founder_id : null;
      const founderEmail =
        typeof pitch?.founder_email === "string" ? pitch.founder_email.trim().toLowerCase() : "";
      const email = user.email?.trim().toLowerCase() ?? "";
      isFounderOnPitch =
        (pitchFounderId !== null && pitchFounderId === user.id) ||
        (Boolean(email) && Boolean(founderEmail) && founderEmail === email);
    }

    const isVcOnConnection = vcId !== null && vcId === user.id;

    let senderRole: "investor" | "founder";
    if (isFounderOnPitch) {
      senderRole = "founder";
    } else if (isVcOnConnection) {
      senderRole = "investor";
    } else {
      return NextResponse.json({ error: "You are not a participant on this thread." }, { status: 403 });
    }

    const { data: inserted, error } = await insertMessageAndReturn(admin, {
      connection_id: connectionId,
      sender_id: user.id,
      sender_role: senderRole,
      body: text,
    });

    if (error) {
      return NextResponse.json(
        { error: error.message, hint: "Ensure messages table exists and references connections(id)." },
        { status: 500 }
      );
    }

    const normalizedInsert = inserted
      ? {
          ...inserted,
          sender_role: effectiveSenderRoleForInvestorThread(inserted, vcId, pitchFounderId),
        }
      : inserted;

    return NextResponse.json({ message: normalizedInsert });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to send message." },
      { status: 500 }
    );
  }
}

/*
-- Supabase SQL (run in SQL Editor)

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.connections(id) on delete cascade,
  sender_id uuid references auth.users(id) on delete set null,
  sender_role text not null check (sender_role in ('investor', 'founder')),
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists messages_connection_created_idx
  on public.messages (connection_id, created_at);

-- Optional: enable Realtime for live updates
-- alter publication supabase_realtime add table messages;
*/
