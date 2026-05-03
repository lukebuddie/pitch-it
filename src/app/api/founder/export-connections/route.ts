import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { displayNameFromAuthUser } from "@/lib/notifications/authDisplayName";
import { hasFeature } from "@/lib/tiers/config";
import { getUserTier } from "@/lib/tiers/getUserTier";
import { fetchConnectionsForPitchIds, inferConnectionChannel } from "@/lib/supabase/connectionQueries";

function csvEscape(value: string): string {
  const v = value.replace(/"/g, '""');
  if (/[",\n]/.test(v)) return `"${v}"`;
  return v;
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

  const tier = await getUserTier(user.id);
  if (!hasFeature(tier, "canExportConnections")) {
    return NextResponse.json({ error: "Founder Pro required.", code: "PRO_REQUIRED" }, { status: 403 });
  }

  let pitchRows: { id: string; startup_name?: string | null }[] = [];
  const { data: byFounder } = await admin.from("pitches").select("id, startup_name").eq("founder_id", user.id);
  pitchRows = (byFounder as typeof pitchRows) ?? [];
  if (user.email) {
    const { data: byEmail } = await admin.from("pitches").select("id, startup_name").eq("founder_email", user.email);
    const extra = (byEmail as typeof pitchRows) ?? [];
    const seen = new Set(pitchRows.map((p) => p.id));
    for (const p of extra) {
      if (!seen.has(p.id)) {
        seen.add(p.id);
        pitchRows.push(p);
      }
    }
  }
  const pitchIds = pitchRows.map((p) => p.id);
  const startupByPitchId = new Map(pitchRows.map((p) => [p.id, p.startup_name?.trim() ?? ""]));

  if (pitchIds.length === 0) {
    const header = ["connection_type", "name", "email", "startup", "status", "date_connected"].join(",");
    return NextResponse.json({ csv: `${header}\n` });
  }

  const { data: connections, error: connFetchErr } = await fetchConnectionsForPitchIds(admin, pitchIds);
  if (connFetchErr) {
    return NextResponse.json({ error: connFetchErr.message }, { status: 500 });
  }

  const rows: string[][] = [];

  for (const c of connections) {
    const startup = c.pitch_id ? startupByPitchId.get(c.pitch_id) ?? "" : "";
    const kind = inferConnectionChannel(c);
    const channelType = kind === "cofounder" ? "co-founder" : "investor";
    const date = c.created_at ? new Date(c.created_at).toISOString() : "";
    const vc = c.vc_id;

    if (!vc) {
      rows.push([channelType, "", "", startup, c.status ?? "", date]);
      continue;
    }

    if (kind === "cofounder") {
      const { data: authRow } = await admin.auth.admin.getUserById(vc);
      const name = authRow?.user ? displayNameFromAuthUser(authRow.user) : "";
      const email = authRow?.user?.email ?? "";
      rows.push([channelType, name, email, startup, c.status ?? "", date]);
      continue;
    }

    const { data: prof } = await admin.from("investor_profiles").select("full_name, vc_firm_name").eq("id", vc).maybeSingle();
    const p = prof as { full_name?: string | null; vc_firm_name?: string | null } | null;
    const name = [p?.full_name?.trim(), p?.vc_firm_name?.trim()].filter(Boolean).join(" · ") || vc;
    const { data: authRow } = await admin.auth.admin.getUserById(vc);
    const email = authRow?.user?.email ?? "";
    rows.push([channelType, name, email, startup, c.status ?? "", date]);
  }

  const header = ["connection_type", "name", "email", "startup", "status", "date_connected"];
  const csv = [header.join(","), ...rows.map((r) => r.map((cell) => csvEscape(cell)).join(","))].join("\n");

  return NextResponse.json({ csv });
}
