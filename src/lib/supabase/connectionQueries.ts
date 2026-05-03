import type { SupabaseClient } from "@supabase/supabase-js";

/** Normalized row after progressive select (missing columns become null). */
export type ConnectionRow = {
  id: string;
  pitch_id: string | null;
  vc_id: string | null;
  status: string | null;
  created_at: string | null;
  channel_type: string | null;
  cofounder_request_id: string | null;
};

function impliesMissingOptionalColumn(message: string): boolean {
  const m = message.toLowerCase();
  return (
    (m.includes("does not exist") || m.includes("could not find")) &&
    (m.includes("channel_type") ||
      m.includes("cofounder_request") ||
      m.includes("cofounder_request_id"))
  );
}

function impliesDealRoomChannelMissing(message: string): boolean {
  const m = message.toLowerCase();
  return (
    (m.includes("does not exist") || m.includes("could not find")) && m.includes("channel_type")
  );
}

export function inferConnectionChannel(row: {
  channel_type?: string | null;
  cofounder_request_id?: string | null;
}): "investor" | "cofounder" {
  const ct = row.channel_type?.trim();
  if (ct === "cofounder") return "cofounder";
  if (ct === "investor") return "investor";
  if (row.cofounder_request_id) return "cofounder";
  return "investor";
}

function normalizeConnection(raw: Record<string, unknown>): ConnectionRow {
  return {
    id: String(raw.id ?? ""),
    pitch_id: (raw.pitch_id as string | null) ?? null,
    vc_id: (raw.vc_id as string | null) ?? null,
    status: (raw.status as string | null) ?? null,
    created_at: (raw.created_at as string | null) ?? null,
    channel_type: (raw.channel_type as string | null) ?? null,
    cofounder_request_id: (raw.cofounder_request_id as string | null) ?? null,
  };
}

const CONNECTION_SELECTS: string[] = [
  "id, pitch_id, vc_id, status, created_at, channel_type, cofounder_request_id",
  "id, pitch_id, vc_id, status, created_at, cofounder_request_id",
  "id, pitch_id, vc_id, status, created_at",
];

export async function fetchConnectionsForPitchIds(
  admin: SupabaseClient,
  pitchIds: string[]
): Promise<{ data: ConnectionRow[]; error: { message: string } | null }> {
  let lastErr: { message: string } | null = null;
  for (const sel of CONNECTION_SELECTS) {
    const { data, error } = await admin
      .from("connections")
      .select(sel)
      .in("pitch_id", pitchIds)
      .order("created_at", { ascending: false });
    if (!error) {
      const rows = (data ?? []) as unknown[];
      return { data: rows.map((r) => normalizeConnection(r as Record<string, unknown>)), error: null };
    }
    lastErr = error;
    if (!impliesMissingOptionalColumn(error.message)) {
      return { data: [], error };
    }
  }
  return { data: [], error: lastErr };
}

export async function fetchConnectionById(
  admin: SupabaseClient,
  connectionId: string
): Promise<{ data: ConnectionRow | null; error: { message: string } | null }> {
  let lastErr: { message: string } | null = null;
  for (const sel of CONNECTION_SELECTS) {
    const { data, error } = await admin.from("connections").select(sel).eq("id", connectionId).maybeSingle();
    if (!error) {
      return {
        data: data ? normalizeConnection(data as unknown as Record<string, unknown>) : null,
        error: null,
      };
    }
    lastErr = error;
    if (!impliesMissingOptionalColumn(error.message)) {
      return { data: null, error };
    }
  }
  return { data: null, error: lastErr };
}

export async function fetchConnectionsForVcIds(
  admin: SupabaseClient,
  vcIds: string[]
): Promise<{ data: ConnectionRow[]; error: { message: string } | null }> {
  let lastErr: { message: string } | null = null;
  for (const sel of CONNECTION_SELECTS) {
    let q = admin.from("connections").select(sel).order("created_at", { ascending: false });
    q = vcIds.length === 1 ? q.eq("vc_id", vcIds[0]) : q.in("vc_id", vcIds);
    const { data, error } = await q;
    if (!error) {
      const rows = (data ?? []) as unknown[];
      return { data: rows.map((r) => normalizeConnection(r as Record<string, unknown>)), error: null };
    }
    lastErr = error;
    if (!impliesMissingOptionalColumn(error.message)) {
      return { data: [], error };
    }
  }
  return { data: [], error: lastErr };
}

export async function fetchCofounderDealRoomMessages(
  admin: SupabaseClient,
  connectionId: string,
  ascending: boolean
): Promise<{ data: unknown[] | null; error: { message: string } | null }> {
  const sel = "id, connection_id, sender_id, content, created_at, read_at";
  let res = await admin
    .from("deal_room_messages")
    .select(sel)
    .eq("connection_id", connectionId)
    .eq("channel_type", "cofounder")
    .order("created_at", { ascending });

  if (!res.error) {
    return { data: res.data ?? [], error: null };
  }
  if (!impliesDealRoomChannelMissing(res.error.message)) {
    return { data: null, error: res.error };
  }

  res = await admin
    .from("deal_room_messages")
    .select(sel)
    .eq("connection_id", connectionId)
    .order("created_at", { ascending });

  return { data: res.data ?? [], error: res.error };
}

/** Recent rows for inbox previews (dedupe per connection_id client-side). */
export async function fetchDealRoomCofounderPreviewRows(
  admin: SupabaseClient,
  connectionIds: string[]
): Promise<{
  data: { connection_id: string; content: string; created_at: string }[];
  error: { message: string } | null;
}> {
  if (connectionIds.length === 0) return { data: [], error: null };
  const sel = "connection_id, content, created_at";
  let res = await admin
    .from("deal_room_messages")
    .select(sel)
    .in("connection_id", connectionIds)
    .eq("channel_type", "cofounder")
    .order("created_at", { ascending: false })
    .limit(1500);

  if (!res.error) {
    return { data: (res.data as { connection_id: string; content: string; created_at: string }[]) ?? [], error: null };
  }
  if (!impliesDealRoomChannelMissing(res.error.message)) {
    return { data: [], error: res.error };
  }

  res = await admin
    .from("deal_room_messages")
    .select(sel)
    .in("connection_id", connectionIds)
    .order("created_at", { ascending: false })
    .limit(1500);

  return {
    data: (res.data as { connection_id: string; content: string; created_at: string }[]) ?? [],
    error: res.error,
  };
}

/** Locate an existing co-founder thread row without assuming `channel_type` exists. */
export async function findCofounderConnectionId(
  admin: SupabaseClient,
  pitchId: string,
  vcId: string,
  cofounderRequestId: string
): Promise<{ id: string | null; error: { message: string } | null }> {
  const withChannel = await admin
    .from("connections")
    .select("id")
    .eq("pitch_id", pitchId)
    .eq("vc_id", vcId)
    .eq("channel_type", "cofounder")
    .maybeSingle();

  if (!withChannel.error && withChannel.data) {
    return { id: (withChannel.data as { id: string }).id, error: null };
  }
  if (withChannel.error && !impliesMissingOptionalColumn(withChannel.error.message)) {
    return { id: null, error: withChannel.error };
  }

  const withReq = await admin
    .from("connections")
    .select("id")
    .eq("pitch_id", pitchId)
    .eq("vc_id", vcId)
    .eq("cofounder_request_id", cofounderRequestId)
    .maybeSingle();

  if (!withReq.error && withReq.data) {
    return { id: (withReq.data as { id: string }).id, error: null };
  }
  if (withReq.error && !impliesMissingOptionalColumn(withReq.error.message)) {
    return { id: null, error: withReq.error };
  }

  const loose = await admin
    .from("connections")
    .select("id")
    .eq("pitch_id", pitchId)
    .eq("vc_id", vcId)
    .maybeSingle();

  if (loose.error) {
    return { id: null, error: loose.error };
  }
  return { id: loose.data ? (loose.data as { id: string }).id : null, error: null };
}

export async function insertCofounderConnectionRow(
  admin: SupabaseClient,
  row: Record<string, unknown>
): Promise<{ data: { id: string } | null; error: { message: string } | null }> {
  let payload = { ...row };
  while (true) {
    const res = await admin.from("connections").insert(payload).select("id").maybeSingle();
    if (!res.error) {
      return { data: res.data as { id: string }, error: null };
    }
    const msg = res.error.message.toLowerCase();
    const missingChannel =
      (msg.includes("does not exist") || msg.includes("could not find")) && msg.includes("channel_type");
    const missingReq =
      (msg.includes("does not exist") || msg.includes("could not find")) &&
      msg.includes("cofounder_request_id");
    if (missingChannel && "channel_type" in payload) {
      const { channel_type: _c, ...rest } = payload;
      payload = rest;
      continue;
    }
    if (missingReq && "cofounder_request_id" in payload) {
      const { cofounder_request_id: _r, ...rest } = payload;
      payload = rest;
      continue;
    }
    return { data: null, error: res.error };
  }
}

export async function insertDealRoomCofounderMessage(
  admin: SupabaseClient,
  row: { connection_id: string; sender_id: string; content: string; channel_type?: string }
): Promise<{ data: unknown; error: { message: string } | null }> {
  let payload: Record<string, unknown> = { ...row };
  while (true) {
    const res = await admin.from("deal_room_messages").insert(payload).select("id, connection_id, sender_id, content, created_at, read_at").maybeSingle();
    if (!res.error) {
      return { data: res.data, error: null };
    }
    const msg = res.error.message.toLowerCase();
    const missingChannel =
      (msg.includes("does not exist") || msg.includes("could not find")) && msg.includes("channel_type");
    if (missingChannel && "channel_type" in payload) {
      const { channel_type: _c, ...rest } = payload;
      payload = rest;
      continue;
    }
    return { data: null, error: res.error };
  }
}

export async function countDealRoomCofounderMessages(
  admin: SupabaseClient,
  connectionId: string
): Promise<{ count: number | null; error: { message: string } | null }> {
  let res = await admin
    .from("deal_room_messages")
    .select("id", { count: "exact", head: true })
    .eq("connection_id", connectionId)
    .eq("channel_type", "cofounder");

  if (!res.error) {
    return { count: res.count ?? 0, error: null };
  }
  if (!impliesDealRoomChannelMissing(res.error.message)) {
    return { count: null, error: res.error };
  }

  res = await admin
    .from("deal_room_messages")
    .select("id", { count: "exact", head: true })
    .eq("connection_id", connectionId);

  return { count: res.count ?? 0, error: res.error };
}

export async function updateCofounderDealRoomReadReceipts(
  admin: SupabaseClient,
  connectionId: string,
  readerUserId: string,
  readAtIso: string
): Promise<{ error: { message: string } | null }> {
  let res = await admin
    .from("deal_room_messages")
    .update({ read_at: readAtIso })
    .eq("connection_id", connectionId)
    .eq("channel_type", "cofounder")
    .neq("sender_id", readerUserId)
    .is("read_at", null);

  if (!res.error) {
    return { error: null };
  }
  if (!impliesDealRoomChannelMissing(res.error.message)) {
    return { error: res.error };
  }

  res = await admin
    .from("deal_room_messages")
    .update({ read_at: readAtIso })
    .eq("connection_id", connectionId)
    .neq("sender_id", readerUserId)
    .is("read_at", null);

  return { error: res.error };
}
