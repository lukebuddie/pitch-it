import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { displayNameFromAuthUser } from "@/lib/notifications/authDisplayName";
import { getNotificationSiteOrigin } from "@/lib/notifications/siteOrigin";
import { sendNotificationEmail } from "@/lib/notifications/sendEmail";
import { coFounderRequestEmail, coFounderRequestSubject } from "@/lib/notifications/templates";

type Body = {
  pitch_id?: string;
  message?: string;
};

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
    data: { user: sessionUser },
    error: sessionError,
  } = await admin.auth.getUser(token);
  if (sessionError || !sessionUser) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const pitchId = body.pitch_id?.trim();
  const message = body.message?.trim();
  if (!pitchId || !message) {
    return NextResponse.json({ error: "pitch_id and message are required." }, { status: 400 });
  }

  const { data: adminUserData, error: adminUserError } = await admin.auth.admin.getUserById(sessionUser.id);
  if (adminUserError || !adminUserData?.user) {
    return NextResponse.json(
      { error: adminUserError?.message ?? "Could not load user profile." },
      { status: 500 }
    );
  }

  const authUser = adminUserData.user;
  const requesterName = displayNameFromAuthUser(authUser);
  const requesterEmail = authUser.email?.trim() ?? null;

  const { error: insertError } = await admin.from("co_founder_requests").insert({
    pitch_id: pitchId,
    requester_id: sessionUser.id,
    requester_name: requesterName,
    requester_email: requesterEmail,
    message,
  });

  if (insertError) {
    if (insertError.code === "23505") {
      return NextResponse.json({ error: "A co-founder request already exists for this pitch." }, { status: 409 });
    }
    const em = insertError.message ?? "";
    if (/co_founder_requests/i.test(em) && /does not exist|schema cache/i.test(em)) {
      return NextResponse.json(
        {
          error:
            "Co-founder requests are not set up. In Supabase, run supabase/migrations/20260502000001_founder_social_layer.sql (creates co_founder_requests).",
        },
        { status: 500 }
      );
    }
    return NextResponse.json({ error: insertError.message }, { status: 500 });
  }

  try {
    const { data: pitchRow, error: pitchErr } = await admin
      .from("pitches")
      .select("startup_name, founder_id, founder_email")
      .eq("id", pitchId)
      .maybeSingle();

    if (pitchErr || !pitchRow) {
      console.warn("[co-founder-request] pitch fetch for notify:", pitchErr?.message);
      return NextResponse.json({ success: true });
    }

    const founderEmail =
      typeof pitchRow.founder_email === "string" ? pitchRow.founder_email.trim() : "";
    const founderId = typeof pitchRow.founder_id === "string" ? pitchRow.founder_id : null;
    if (!founderEmail) {
      return NextResponse.json({ success: true });
    }

    const startupName =
      typeof pitchRow.startup_name === "string" && pitchRow.startup_name.trim()
        ? pitchRow.startup_name.trim()
        : "your startup";

    let founderName = "Founder";
    if (founderId) {
      const { data: founderUser, error: fuErr } = await admin.auth.admin.getUserById(founderId);
      if (!fuErr && founderUser?.user) {
        founderName = displayNameFromAuthUser(founderUser.user);
      }
    }

    const origin = getNotificationSiteOrigin();
    const dashboardUrl = `${origin}/dashboard`;
    const subject = coFounderRequestSubject(requesterName, startupName);
    const html = coFounderRequestEmail({
      founderName,
      startupName,
      requesterName,
      requesterMessage: message,
      dashboardUrl,
    });

    await sendNotificationEmail({ to: founderEmail, subject, html });

    if (founderId) {
      const { error: nerr } = await admin.from("notifications").insert({
        recipient_user_id: founderId,
        pitch_id: pitchId,
        type: "co_founder_request",
        title: subject,
        body: `${requesterName}: ${message.slice(0, 500)}`,
      });
      if (nerr) {
        console.warn("[co-founder-request] notifications insert:", nerr.message);
      }
    }
  } catch (e) {
    console.warn("[co-founder-request] notify founder:", e);
  }

  return NextResponse.json({ success: true });
}
