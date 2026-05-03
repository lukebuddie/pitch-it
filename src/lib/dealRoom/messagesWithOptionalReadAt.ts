import type { SupabaseClient } from "@supabase/supabase-js";

export type DealRoomMessageRow = {
  id: string;
  connection_id: string;
  sender_id: string | null;
  sender_role: string;
  body: string;
  created_at: string;
  read_at: string | null;
};

function readAtMissing(message: string | undefined): boolean {
  if (!message) return false;
  const m = message.toLowerCase();
  return (
    (m.includes("does not exist") || m.includes("could not find")) &&
    m.includes("read_at")
  );
}

export async function fetchMessagesForConnection(
  admin: SupabaseClient,
  connectionId: string
): Promise<{ data: DealRoomMessageRow[]; error: { message: string } | null }> {
  const withRead =
    "id, connection_id, sender_id, sender_role, body, created_at, read_at";
  const base = "id, connection_id, sender_id, sender_role, body, created_at";

  const resFull = await admin
    .from("messages")
    .select(withRead)
    .eq("connection_id", connectionId)
    .order("created_at", { ascending: true });

  if (!resFull.error) {
    const rows = (resFull.data ?? []) as unknown[];
    return {
      data: rows.map((r) => {
        const row = r as Record<string, unknown>;
        return {
          id: String(row.id),
          connection_id: String(row.connection_id),
          sender_id: (row.sender_id as string | null) ?? null,
          sender_role: String(row.sender_role),
          body: String(row.body),
          created_at: String(row.created_at),
          read_at: (row.read_at as string | null) ?? null,
        };
      }),
      error: null,
    };
  }

  if (!readAtMissing(resFull.error.message)) {
    return { data: [], error: resFull.error };
  }

  const resBase = await admin
    .from("messages")
    .select(base)
    .eq("connection_id", connectionId)
    .order("created_at", { ascending: true });

  if (resBase.error) {
    return { data: [], error: resBase.error };
  }

  const rows = (resBase.data ?? []) as unknown[];
  return {
    data: rows.map((r) => {
      const row = r as Record<string, unknown>;
      return {
        id: String(row.id),
        connection_id: String(row.connection_id),
        sender_id: (row.sender_id as string | null) ?? null,
        sender_role: String(row.sender_role),
        body: String(row.body),
        created_at: String(row.created_at),
        read_at: null,
      };
    }),
    error: null,
  };
}

export async function insertMessageAndReturn(
  admin: SupabaseClient,
  row: {
    connection_id: string;
    sender_id: string;
    sender_role: string;
    body: string;
  }
): Promise<{ data: DealRoomMessageRow | null; error: { message: string } | null }> {
  const withRead =
    "id, connection_id, sender_id, sender_role, body, created_at, read_at";
  const base = "id, connection_id, sender_id, sender_role, body, created_at";

  let ins = await admin.from("messages").insert(row).select(withRead).maybeSingle();
  if (!ins.error && ins.data) {
    const r = ins.data as Record<string, unknown>;
    return {
      data: {
        id: String(r.id),
        connection_id: String(r.connection_id),
        sender_id: (r.sender_id as string | null) ?? null,
        sender_role: String(r.sender_role),
        body: String(r.body),
        created_at: String(r.created_at),
        read_at: (r.read_at as string | null) ?? null,
      },
      error: null,
    };
  }

  if (!(ins.error && readAtMissing(ins.error.message))) {
    return { data: null, error: ins.error };
  }

  ins = await admin.from("messages").insert(row).select(base).maybeSingle();
  if (ins.error || !ins.data) {
    return { data: null, error: ins.error };
  }
  const d = ins.data as Record<string, unknown>;
  return {
    data: {
      id: String(d.id),
      connection_id: String(d.connection_id),
      sender_id: (d.sender_id as string | null) ?? null,
      sender_role: String(d.sender_role),
      body: String(d.body),
      created_at: String(d.created_at),
      read_at: null,
    },
    error: null,
  };
}

export async function markInvestorMessagesRead(
  admin: SupabaseClient,
  connectionId: string,
  readerUserId: string,
  readAtIso: string
): Promise<{ error: { message: string } | null; skipped: boolean }> {
  const res = await admin
    .from("messages")
    .update({ read_at: readAtIso })
    .eq("connection_id", connectionId)
    .neq("sender_id", readerUserId)
    .is("read_at", null);

  if (!res.error) {
    return { error: null, skipped: false };
  }
  if (readAtMissing(res.error.message)) {
    return { error: null, skipped: true };
  }
  return { error: res.error, skipped: false };
}
