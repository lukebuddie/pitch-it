import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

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

    const { data: messages, error } = await admin
      .from("messages")
      .select("id, connection_id, sender_id, sender_role, body, created_at")
      .eq("connection_id", connectionId)
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json(
        { error: error.message, hint: "Create the messages table (see DealRoom / API comments)." },
        { status: 500 }
      );
    }

    return NextResponse.json({ messages: messages ?? [] });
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

    const { data: investorData } = await admin
      .from("investor_profiles")
      .select("id")
      .eq("id", user.id)
      .maybeSingle();
    const investorRow = (investorData as { id?: string } | null) ?? null;
    let senderRole: "investor" | "founder" = "investor";
    if (investorRow) {
      senderRole = "investor";
    } else {
      const { data: founderPitch } = await admin
        .from("pitches")
        .select("id")
        .eq("founder_email", user.email ?? "")
        .limit(1)
        .maybeSingle();
      senderRole = founderPitch ? "founder" : "investor";
    }

    const { data: inserted, error } = await admin
      .from("messages")
      .insert({
        connection_id: connectionId,
        sender_id: user.id,
        sender_role: senderRole,
        body: text,
      })
      .select("id, connection_id, sender_id, sender_role, body, created_at")
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: error.message, hint: "Ensure messages table exists and references connections(id)." },
        { status: 500 }
      );
    }

    return NextResponse.json({ message: inserted });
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
