import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { displayNameFromAuthUser } from "@/lib/notifications/authDisplayName";
import {
  fetchConnectionsForPitchIds,
  fetchDealRoomCofounderPreviewRows,
  inferConnectionChannel,
} from "@/lib/supabase/connectionQueries";

export type InvestorInboxRow = {
  connection: {
    id: string;
    pitch_id: string | null;
    vc_id: string | null;
    status: string | null;
    created_at: string | null;
    channel_type: string | null;
  };
  investor: {
    id: string;
    full_name: string | null;
    vc_firm_name: string | null;
    calendly_url?: string | null;
    linkedin_url?: string | null;
  } | null;
  lastMessage: { body: string; created_at: string } | null;
  pitch: {
    id: string;
    founder_id: string | null;
    startup_name: string | null;
    video_url: string | null;
    funding_goal: string | null;
    the_ask: string | null;
    calendly_url: string | null;
    pitch_deck_url: string | null;
  } | null;
};

export type CofounderInboxRow = {
  connection: {
    id: string;
    pitch_id: string | null;
    vc_id: string | null;
    status: string | null;
    created_at: string | null;
    channel_type: string | null;
  };
  partnerName: string;
  partnerEmail: string | null;
  lastMessage: { body: string; created_at: string } | null;
  listingStartupName: string;
  cofounderContext: {
    listingStartupName: string;
    yourOneLiner: string | null;
    theirOneLiner: string | null;
    yourSkillSeeking: string | null;
    theirSkillSeeking: string | null;
    yourStage: string | null;
    theirStage: string | null;
  };
};

function listingOneLiner(row: {
  video_caption?: string | null;
  traction_notes?: string | null;
  the_ask?: string | null;
}): string | null {
  const v =
    row.video_caption?.trim() || row.traction_notes?.trim() || row.the_ask?.trim() || "";
  return v || null;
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

  let pitchRows: {
    id: string;
    startup_name?: string | null;
    founder_id?: string | null;
    founder_email?: string | null;
    video_url?: string | null;
    funding_goal?: string | null;
    the_ask?: string | null;
    calendly_url?: string | null;
    pitch_deck_url?: string | null;
    video_caption?: string | null;
    startup_stage?: string | null;
    traction_notes?: string | null;
  }[] = [];

  const sel =
    "id, startup_name, founder_id, founder_email, video_url, funding_goal, the_ask, calendly_url, pitch_deck_url, video_caption, startup_stage, traction_metric:traction_notes";

  const byId = await admin.from("pitches").select(sel).eq("founder_id", user.id).order("created_at", { ascending: false });
  if (!byId.error && byId.data?.length) {
    pitchRows = byId.data as typeof pitchRows;
  } else if (user.email) {
    const byEmail = await admin
      .from("pitches")
      .select(sel)
      .eq("founder_email", user.email)
      .order("created_at", { ascending: false });
    if (byEmail.error) {
      return NextResponse.json({ error: byEmail.error.message }, { status: 500 });
    }
    pitchRows = (byEmail.data as typeof pitchRows) ?? [];
  }

  const pitchIds = pitchRows.map((p) => p.id);
  const pitchById = new Map(pitchRows.map((p) => [p.id, p]));

  if (pitchIds.length === 0) {
    return NextResponse.json({ investor: [], cofounder: [] satisfies CofounderInboxRow[] });
  }

  const { data: connRows, error: connError } = await fetchConnectionsForPitchIds(admin, pitchIds);
  if (connError) {
    return NextResponse.json({ error: connError.message }, { status: 500 });
  }

  const rows = connRows;

  const investorConns = rows.filter((r) => inferConnectionChannel(r) === "investor");
  const cofounderConns = rows.filter((r) => inferConnectionChannel(r) === "cofounder");

  const connectionPayload = (r: (typeof rows)[number]) => ({
    id: r.id,
    pitch_id: r.pitch_id,
    vc_id: r.vc_id,
    status: r.status,
    created_at: r.created_at,
    channel_type: inferConnectionChannel(r),
  });

  const investorVcIds = Array.from(new Set(investorConns.map((c) => c.vc_id).filter((v): v is string => Boolean(v))));
  const investorProfileMap = new Map<
    string,
    {
      id: string;
      full_name: string | null;
      vc_firm_name: string | null;
      calendly_url: string | null;
      linkedin_url: string | null;
    }
  >();
  if (investorVcIds.length > 0) {
    const { data: profiles } = await admin.from("investor_profiles").select("*").in("id", investorVcIds);
    for (const raw of (profiles as Record<string, unknown>[]) ?? []) {
      const id = String(raw.id ?? "");
      if (!id) continue;
      investorProfileMap.set(id, {
        id,
        full_name: (raw.full_name as string | null) ?? null,
        vc_firm_name: (raw.vc_firm_name as string | null) ?? null,
        calendly_url: (raw.calendly_url as string | null) ?? null,
        linkedin_url: (raw.linkedin_url as string | null) ?? null,
      });
    }
  }

  const investorConnIds = investorConns.map((c) => c.id);
  const investorLastMsg = new Map<string, { body: string; created_at: string }>();
  if (investorConnIds.length > 0) {
    const { data: msgs } = await admin
      .from("messages")
      .select("connection_id, body, created_at")
      .in("connection_id", investorConnIds)
      .order("created_at", { ascending: false })
      .limit(1500);
    for (const m of (msgs as { connection_id: string; body: string; created_at: string }[]) ?? []) {
      if (!investorLastMsg.has(m.connection_id)) {
        investorLastMsg.set(m.connection_id, { body: m.body, created_at: m.created_at });
      }
    }
  }

  const cofounderPartnerNames = new Map<string, string>();
  const cofounderPartnerEmails = new Map<string, string | null>();
  const cofounderVcIds = Array.from(new Set(cofounderConns.map((c) => c.vc_id).filter((v): v is string => Boolean(v))));
  for (const uid of cofounderVcIds) {
    const { data: authRow } = await admin.auth.admin.getUserById(uid);
    if (authRow?.user) {
      cofounderPartnerNames.set(uid, displayNameFromAuthUser(authRow.user));
      cofounderPartnerEmails.set(uid, authRow.user.email ?? null);
    } else {
      cofounderPartnerNames.set(uid, "Co-founder");
      cofounderPartnerEmails.set(uid, null);
    }
  }

  const cofounderConnIds = cofounderConns.map((c) => c.id);
  const cofounderLastMsg = new Map<string, { body: string; created_at: string }>();
  if (cofounderConnIds.length > 0) {
    const { data: drm, error: drmErr } = await fetchDealRoomCofounderPreviewRows(admin, cofounderConnIds);
    if (drmErr) {
      return NextResponse.json({ error: drmErr.message }, { status: 500 });
    }
    for (const m of drm ?? []) {
      if (!cofounderLastMsg.has(m.connection_id)) {
        cofounderLastMsg.set(m.connection_id, { body: m.content, created_at: m.created_at });
      }
    }
  }

  const investor: InvestorInboxRow[] = investorConns.map((connection) => {
    const vcId = connection.vc_id;
    const investorRow = vcId ? investorProfileMap.get(vcId) ?? null : null;
    const pitch = connection.pitch_id ? pitchById.get(connection.pitch_id) ?? null : null;
    return {
      connection: connectionPayload(connection),
      investor: investorRow,
      lastMessage: investorLastMsg.get(connection.id) ?? null,
      pitch: pitch
        ? {
            id: pitch.id,
            founder_id: typeof pitch.founder_id === "string" ? pitch.founder_id : null,
            startup_name: pitch.startup_name ?? null,
            video_url: pitch.video_url ?? null,
            funding_goal: pitch.funding_goal ?? null,
            the_ask: pitch.the_ask ?? null,
            calendly_url: pitch.calendly_url ?? null,
            pitch_deck_url: pitch.pitch_deck_url ?? null,
          }
        : null,
    };
  });

  const cofounder: CofounderInboxRow[] = [];
  for (const connection of cofounderConns) {
    const vcId = connection.vc_id;
    const listingPitch = connection.pitch_id ? pitchById.get(connection.pitch_id) ?? null : null;
    type TheirPitchRow = {
      video_caption?: string | null;
      startup_stage?: string | null;
      traction_notes?: string | null;
      the_ask?: string | null;
    };

    let theirPitch: TheirPitchRow | null = null;
    if (vcId) {
      const theirRes = await admin
        .from("pitches")
        .select("video_caption, startup_stage, traction_metric:traction_notes, the_ask")
        .eq("founder_id", vcId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!theirRes.error && theirRes.data) {
        theirPitch = theirRes.data as TheirPitchRow;
      }
    }

    cofounder.push({
      connection: connectionPayload(connection),
      partnerName: vcId ? cofounderPartnerNames.get(vcId) ?? "Co-founder" : "Co-founder",
      partnerEmail: vcId ? cofounderPartnerEmails.get(vcId) ?? null : null,
      lastMessage: cofounderLastMsg.get(connection.id) ?? null,
      listingStartupName: listingPitch?.startup_name?.trim() || "Your startup",
      cofounderContext: {
        listingStartupName: listingPitch?.startup_name?.trim() || "Your startup",
        yourOneLiner: listingPitch ? listingOneLiner(listingPitch) : null,
        theirOneLiner: theirPitch ? listingOneLiner(theirPitch) : null,
        yourSkillSeeking: null,
        theirSkillSeeking: null,
        yourStage: listingPitch?.startup_stage?.trim() || null,
        theirStage: theirPitch?.startup_stage?.trim() || null,
      },
    });
  }

  return NextResponse.json({ investor, cofounder });
}
