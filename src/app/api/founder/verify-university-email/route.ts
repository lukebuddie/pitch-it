import { randomInt } from "crypto";
import { NextResponse } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import {
  extractEmailDomain,
  getUniversityChapterNameByDomain,
  isAllowedUniversityEmailDomain,
  normalizeUniversityEmail,
} from "@/lib/founder/universityEmailValidation";
import { sendNotificationEmail } from "@/lib/notifications/sendEmail";

type Body = {
  universityEmail?: string;
  pitchId?: string;
  code?: string;
};

async function assertPitchOwner(
  admin: ReturnType<typeof createSupabaseAdmin>,
  pitchId: string,
  userId: string,
  userEmail: string | undefined
): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
  const { data: pitch, error } = await admin
    .from("pitches")
    .select("id, founder_id, founder_email")
    .eq("id", pitchId)
    .maybeSingle();

  if (error) {
    return { ok: false, status: 500, message: error.message };
  }
  if (!pitch) {
    return { ok: false, status: 404, message: "Pitch not found." };
  }

  const row = pitch as {
    founder_id?: string | null;
    founder_email?: string | null;
  };

  if (row.founder_id && row.founder_id === userId) {
    return { ok: true };
  }

  const fe = typeof row.founder_email === "string" ? row.founder_email.trim().toLowerCase() : "";
  const ue = userEmail?.trim().toLowerCase() ?? "";
  if (fe && ue && fe === ue) {
    return { ok: true };
  }

  return { ok: false, status: 403, message: "You can only verify email for your own pitch." };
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
  if (authError || !user?.id) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const pitchId = body.pitchId?.trim();
  const universityEmailRaw = body.universityEmail?.trim();
  if (!pitchId || !universityEmailRaw) {
    return NextResponse.json({ error: "universityEmail and pitchId are required." }, { status: 400 });
  }

  const universityEmail = normalizeUniversityEmail(universityEmailRaw);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(universityEmail)) {
    return NextResponse.json({ error: "Invalid email address." }, { status: 400 });
  }

  const domain = extractEmailDomain(universityEmail);
  if (!domain) {
    return NextResponse.json({ error: "Invalid email address." }, { status: 400 });
  }

  const owner = await assertPitchOwner(admin, pitchId, user.id, user.email ?? undefined);
  if (!owner.ok) {
    return NextResponse.json({ error: owner.message }, { status: owner.status });
  }

  const allowed = await isAllowedUniversityEmailDomain(admin, domain);
  if (!allowed) {
    return NextResponse.json(
      {
        error:
          "Email must use a .edu domain or a school domain registered in our university chapters list.",
      },
      { status: 400 }
    );
  }

  const codeIn = typeof body.code === "string" ? body.code.trim() : "";

  if (!codeIn) {
    const code = String(randomInt(100_000, 1_000_000));

    const { error: delErr } = await admin
      .from("email_verification_codes")
      .delete()
      .eq("pitch_id", pitchId)
      .eq("email", universityEmail)
      .eq("used", false);

    if (delErr && !/does not exist|schema cache/i.test(delErr.message)) {
      console.warn("[verify-university-email] clear old codes:", delErr.message);
    }

    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    const { error: insErr } = await admin.from("email_verification_codes").insert({
      email: universityEmail,
      code,
      pitch_id: pitchId,
      expires_at: expiresAt,
      used: false,
    });

    if (insErr) {
      if (/email_verification_codes|does not exist|schema cache/i.test(insErr.message)) {
        return NextResponse.json(
          {
            error:
              "Verification table missing. Run supabase/migrations/20260502160000_email_verification_codes.sql (or apply_founder_feed.sql) in Supabase.",
          },
          { status: 500 }
        );
      }
      return NextResponse.json({ error: insErr.message }, { status: 500 });
    }

    const html = `<p>Your code is: <strong>${code}</strong>. Expires in 15 minutes.</p>`;
    const send = await sendNotificationEmail({
      to: universityEmail,
      subject: "Your Pitch It! verification code",
      html,
    });

    if (!send.success) {
      return NextResponse.json(
        { error: "Could not send verification email. Check RESEND_API_KEY and domain setup." },
        { status: 502 }
      );
    }

    return NextResponse.json({ success: true });
  }

  if (!/^\d{6}$/.test(codeIn)) {
    return NextResponse.json({ error: "Code must be 6 digits." }, { status: 400 });
  }

  const { data: row, error: findErr } = await admin
    .from("email_verification_codes")
    .select("id, expires_at, used")
    .eq("pitch_id", pitchId)
    .eq("email", universityEmail)
    .eq("code", codeIn)
    .eq("used", false)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (findErr) {
    return NextResponse.json({ error: findErr.message }, { status: 500 });
  }
  if (!row) {
    return NextResponse.json({ error: "Invalid or expired code." }, { status: 400 });
  }

  const { error: useErr } = await admin
    .from("email_verification_codes")
    .update({ used: true })
    .eq("id", (row as { id: string }).id);

  if (useErr) {
    return NextResponse.json({ error: useErr.message }, { status: 500 });
  }

  const chapterName = await getUniversityChapterNameByDomain(admin, domain);
  const pitchUpdate: Record<string, unknown> = {
    university_email: universityEmail,
    university_email_verified: true,
  };
  if (chapterName) {
    pitchUpdate.university = chapterName;
  }

  const { error: upPitchErr } = await admin.from("pitches").update(pitchUpdate).eq("id", pitchId);

  if (upPitchErr) {
    return NextResponse.json({ error: upPitchErr.message }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    university: chapterName,
  });
}
