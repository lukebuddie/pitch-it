import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { effectiveSenderRoleForInvestorThread } from "@/lib/dealRoom/normalizeSenderRole";
import { fetchInvestorProfileRowServer, resolveInvestorVcIds } from "@/lib/investorVcServer";
import { fetchConnectionsForVcIds, inferConnectionChannel } from "@/lib/supabase/connectionQueries";

const isJwtLike = (value: string) => value.split(".").length === 3;

async function getUserFromBearer(request: Request) {
  const authHeader = request.headers.get("Authorization");
  const token = authHeader?.replace(/^Bearer\s+/i, "").trim() ?? "";
  if (!token) return { user: null as null, error: "Unauthorized." };

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !anonKey) {
    return { user: null as null, error: "Server misconfigured." };
  }

  const authClient = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const {
    data: { user },
    error,
  } = await authClient.auth.getUser(token);
  if (error || !user) {
    return { user: null as null, error: error?.message ?? "Unauthorized." };
  }
  return { user, error: null as null };
}

/**
 * Lists matches (connections) for the signed-in investor using the service role so
 * RLS on `investor_profiles` / `connections` cannot hide rows that were created
 * with the investor's real `vc_id`.
 */
export async function GET(request: Request) {
  try {
    const { user, error: authError } = await getUserFromBearer(request);
    if (!user) {
      return NextResponse.json({ error: authError ?? "Unauthorized." }, { status: 401 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    if (!supabaseUrl || !serviceKey || !isJwtLike(serviceKey)) {
      return NextResponse.json({ error: "Server misconfigured." }, { status: 500 });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let profileRow: { id: string; is_verified: boolean | null } | null = null;
    try {
      profileRow = await fetchInvestorProfileRowServer(admin, user.id);
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "Profile lookup failed." },
        { status: 500 }
      );
    }

    const demoVcId = process.env.NEXT_PUBLIC_DEMO_VC_ID?.trim() || null;
    const vcIds = resolveInvestorVcIds(profileRow?.id ?? null, demoVcId);

    if (vcIds.length === 0) {
      return NextResponse.json({
        isVerified: profileRow?.is_verified ?? null,
        connections: [],
        pitches: [],
        messageCounts: {} as Record<string, number>,
        lastMessageByConnection: {} as Record<string, unknown>,
      });
    }

    const { data: connRows, error: connError } = await fetchConnectionsForVcIds(admin, vcIds);
    if (connError) {
      return NextResponse.json({ error: connError.message }, { status: 500 });
    }

    const connections = connRows.filter((r) => inferConnectionChannel(r) === "investor");
    const pitchIds = connections.map((c) => c.pitch_id).filter((v): v is string => Boolean(v));

    let pitches: unknown[] = [];
    if (pitchIds.length > 0) {
      // Use * so we don't fail when optional columns differ per database (e.g. no founder_background).
      const { data: pitchData, error: pitchError } = await admin.from("pitches").select("*").in("id", pitchIds);
      if (pitchError) {
        return NextResponse.json({ error: pitchError.message }, { status: 500 });
      }
      pitches = pitchData ?? [];
    }

    const founderIdByPitchId = new Map<string, string | null>();
    for (const raw of pitches as Record<string, unknown>[]) {
      const pid = typeof raw.id === "string" ? raw.id : null;
      if (!pid) continue;
      const fid = typeof raw.founder_id === "string" ? raw.founder_id : null;
      founderIdByPitchId.set(pid, fid);
    }

    const connectionIds = connections.map((c) => c.id).filter(Boolean);
    const messageCounts: Record<string, number> = {};
    const lastMessageByConnection: Record<string, unknown> = {};
    const connById = new Map(connections.map((c) => [c.id, c]));

    if (connectionIds.length > 0) {
      const { data: messageRows, error: msgError } = await admin
        .from("messages")
        .select("id, connection_id, body, created_at, sender_role, sender_id")
        .in("connection_id", connectionIds)
        .order("created_at", { ascending: false })
        .limit(2000);

      if (msgError) {
        return NextResponse.json({ error: msgError.message }, { status: 500 });
      }

      const rows =
        (messageRows as {
          id: string;
          connection_id: string;
          body: string;
          created_at: string;
          sender_role?: string;
          sender_id?: string | null;
        }[]) ?? [];
      for (const row of rows) {
        messageCounts[row.connection_id] = (messageCounts[row.connection_id] ?? 0) + 1;
        if (!lastMessageByConnection[row.connection_id]) {
          const conn = connById.get(row.connection_id);
          const pitchId = conn?.pitch_id ?? null;
          const founderId = pitchId ? founderIdByPitchId.get(pitchId) ?? null : null;
          const sender_role = effectiveSenderRoleForInvestorThread(row, conn?.vc_id ?? null, founderId);
          lastMessageByConnection[row.connection_id] = { ...row, sender_role };
        }
      }
    }

    return NextResponse.json({
      isVerified: profileRow?.is_verified ?? null,
      connections,
      pitches,
      messageCounts,
      lastMessageByConnection,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Failed to load connections." },
      { status: 500 }
    );
  }
}
