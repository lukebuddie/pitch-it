import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { normalizeCalendlyUrl } from "@/lib/calendly";
import { fetchInvestorProfileRowServer, resolveInvestorVcIds } from "@/lib/investorVcServer";
import { displayNameFromAuthUser } from "@/lib/notifications/authDisplayName";
import { getNotificationSiteOrigin } from "@/lib/notifications/siteOrigin";
import { sendNotificationEmail } from "@/lib/notifications/sendEmail";
import { vcMatchEmail, vcMatchSubject } from "@/lib/notifications/templates";

type Body = {
  pitchId?: string;
  action?: "create" | "match" | "booked";
  connectionId?: string;
};

export async function POST(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (!supabaseUrl || !anonKey || !serviceKey) {
      return NextResponse.json({ error: "Server misconfigured." }, { status: 500 });
    }

    const authHeader = request.headers.get("Authorization");
    const token = authHeader?.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser(token);

    if (authError || !user) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const body = (await request.json()) as Body;
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    if (body.action === "booked" && body.connectionId?.trim()) {
      const { error: bookedError } = await admin
        .from("connections")
        .update({ status: "scheduled" })
        .eq("id", body.connectionId.trim());
      if (bookedError) {
        return NextResponse.json({ error: bookedError.message }, { status: 500 });
      }
      return NextResponse.json({ success: true });
    }

    const pitchId = body.pitchId?.trim();
    if (!pitchId) {
      return NextResponse.json({ error: "pitchId is required." }, { status: 400 });
    }

    const { data: pitch, error: pitchFetchError } = await admin
      .from("pitches")
      .select("founder_email, founder_id, startup_name, calendly_url")
      .eq("id", pitchId)
      .maybeSingle();

    if (pitchFetchError) {
      return NextResponse.json({ error: pitchFetchError.message }, { status: 500 });
    }
    if (!pitch) {
      return NextResponse.json({ error: "Pitch not found." }, { status: 404 });
    }

    let profileVcId: string | null = null;
    try {
      const row = await fetchInvestorProfileRowServer(admin, user.id);
      profileVcId = row?.id ?? null;
    } catch (e) {
      return NextResponse.json(
        { error: e instanceof Error ? e.message : "Could not resolve investor profile." },
        { status: 500 }
      );
    }

    const demoVcId = process.env.NEXT_PUBLIC_DEMO_VC_ID?.trim() || null;
    /** Prefer the signed-in investor's row id so channels work without relying on demo env. */
    const vcId = profileVcId || demoVcId;

    const vcIdsForLookup = resolveInvestorVcIds(profileVcId, demoVcId);

    let existingList: { id: string; vc_id?: string | null }[] | null = null;
    if (vcIdsForLookup.length > 0) {
      let query = admin.from("connections").select("id, vc_id").eq("pitch_id", pitchId);
      query =
        vcIdsForLookup.length === 1 ? query.eq("vc_id", vcIdsForLookup[0]) : query.in("vc_id", vcIdsForLookup);
      const { data: list, error: existingError } = await query.limit(1);
      if (existingError) {
        return NextResponse.json({ error: existingError.message }, { status: 500 });
      }
      existingList = (list as { id: string; vc_id?: string | null }[]) ?? null;
    }

    const existing = existingList?.[0] as { id: string; vc_id?: string | null } | undefined;
    let connectionId: string | null = existing?.id ?? null;

    const nextStatus = body.action === "match" ? "matched" : "scheduled";

    if (connectionId) {
      const normalizeVc =
        profileVcId && existing?.vc_id && existing.vc_id !== profileVcId ? { vc_id: profileVcId } : {};
      const { error: updateError } = await admin
        .from("connections")
        .update({ status: nextStatus, ...normalizeVc })
        .eq("id", connectionId);

      if (updateError) {
        return NextResponse.json({ error: updateError.message }, { status: 500 });
      }
    } else {
      const payload: Record<string, unknown> = {
        pitch_id: pitchId,
        status: nextStatus,
        founder_email: typeof pitch.founder_email === "string" ? pitch.founder_email.trim() || null : null,
      };
      if (!vcId) {
        return NextResponse.json(
          {
            error:
              "No investor profile row and NEXT_PUBLIC_DEMO_VC_ID is unset; cannot create a connection with vc_id.",
          },
          { status: 400 }
        );
      }
      payload.vc_id = vcId;

      const { data: inserted, error: insertError } = await admin
        .from("connections")
        .insert(payload)
        .select("id")
        .maybeSingle();

      if (insertError) {
        return NextResponse.json({ error: insertError.message }, { status: 500 });
      }
      connectionId = (inserted as { id?: string } | null)?.id ?? null;
    }

    const calendlyRaw = typeof pitch.calendly_url === "string" ? pitch.calendly_url.trim() : "";
    const calendlyUrl = normalizeCalendlyUrl(calendlyRaw);

    if (!calendlyUrl) {
      const founderEmail =
        typeof pitch.founder_email === "string" ? pitch.founder_email.trim() : "";
      const founderId = typeof pitch.founder_id === "string" ? pitch.founder_id : null;
      if (founderEmail && founderId) {
        const vcName = process.env.NEXT_PUBLIC_DEMO_VC_NAME || "A VC";
        const firmName = process.env.NEXT_PUBLIC_DEMO_VC_FIRM || "a VC firm";
        const title = "Add your Calendly to finish scheduling";
        const body = `${vcName} from ${firmName} would like to schedule a 15-minute intro. Add your Calendly link in founder settings so they can book directly.`;
        const { error: calNotifErr } = await admin.from("notifications").insert({
          recipient_user_id: founderId,
          pitch_id: pitchId,
          type: "vc_match",
          title,
          body,
        });
        if (calNotifErr) {
          console.warn("[schedule-intro] calendly reminder notification:", calNotifErr.message);
        }
      }
    }

    if (body.action === "match") {
      try {
        const founderEmail =
          typeof pitch.founder_email === "string" ? pitch.founder_email.trim() : "";
        const founderId = typeof pitch.founder_id === "string" ? pitch.founder_id : null;
        const startupName =
          typeof pitch.startup_name === "string" && pitch.startup_name.trim()
            ? pitch.startup_name.trim()
            : "your startup";

        const { data: invRow, error: invErr } = await admin
          .from("investor_profiles")
          .select("full_name, vc_firm_name")
          .eq("id", user.id)
          .maybeSingle();

        if (invErr) {
          console.warn("[schedule-intro] investor profile for email:", invErr.message);
        }

        const inv = invRow as { full_name?: string | null; vc_firm_name?: string | null } | null;
        const vcName =
          (typeof inv?.full_name === "string" && inv.full_name.trim()) ||
          process.env.NEXT_PUBLIC_DEMO_VC_NAME ||
          "An investor";
        const vcFirm =
          (typeof inv?.vc_firm_name === "string" && inv.vc_firm_name.trim()) ||
          process.env.NEXT_PUBLIC_DEMO_VC_FIRM ||
          "a VC firm";

        if (founderEmail) {
          let founderName = "Founder";
          if (founderId) {
            const { data: fu, error: fuErr } = await admin.auth.admin.getUserById(founderId);
            if (!fuErr && fu?.user) {
              founderName = displayNameFromAuthUser(fu.user);
            }
          }

          const origin = getNotificationSiteOrigin();
          const messagesUrl = `${origin}/founder/messages`;
          const subject = vcMatchSubject(vcName, vcFirm);
          const html = vcMatchEmail({
            founderName,
            startupName,
            vcName,
            vcFirm,
            messagesUrl,
          });

          await sendNotificationEmail({ to: founderEmail, subject, html });

          if (founderId) {
            const { error: nerr } = await admin.from("notifications").insert({
              recipient_user_id: founderId,
              pitch_id: pitchId,
              type: "vc_match",
              title: subject,
              body: `${vcName} from ${vcFirm} matched with ${startupName}. Open messages: ${messagesUrl}`,
            });
            if (nerr) {
              console.warn("[schedule-intro] vc_match notification:", nerr.message);
            }
          }
        }
      } catch (e) {
        console.warn("[schedule-intro] vc match notify:", e);
      }
    }

    return NextResponse.json({
      connectionId,
      calendlyUrl: calendlyUrl || null,
      hasCalendly: Boolean(calendlyUrl),
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to schedule." },
      { status: 500 }
    );
  }
}
