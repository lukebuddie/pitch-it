import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isValidCalendlyUrl, normalizeCalendlyUrl } from "@/lib/calendly";

const PITCH_DECK_BUCKET = "pitch-decks";

const sanitizeFileName = (fileName: string) => fileName.replace(/[^a-zA-Z0-9._-]/g, "_");

const uploadPitchDeck = async (options: {
  supabaseAdmin: SupabaseClient;
  pitchId: string;
  file: File;
}) => {
  const { supabaseAdmin, pitchId, file } = options;
  const storagePath = `${pitchId}/${Date.now()}-${sanitizeFileName(file.name)}`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from(PITCH_DECK_BUCKET)
    .upload(storagePath, file, {
      cacheControl: "3600",
      upsert: false,
      contentType: "application/pdf",
    });

  if (uploadError) {
    throw new Error(`Could not upload pitch deck: ${uploadError.message}`);
  }

  const { data: publicUrlData } = supabaseAdmin.storage.from(PITCH_DECK_BUCKET).getPublicUrl(storagePath);
  if (!publicUrlData.publicUrl) {
    throw new Error("Could not generate pitch deck URL.");
  }

  return publicUrlData.publicUrl;
};

async function resolvePitchId(
  admin: SupabaseClient,
  options: { founderUserId: string | null; founderEmail: string | null }
): Promise<string | null> {
  const { founderUserId, founderEmail } = options;

  if (founderUserId) {
    const { data, error } = await admin
      .from("pitches")
      .select("id")
      .eq("founder_id", founderUserId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const row = data as { id: string } | null;
    if (error && /founder_id|column/i.test(error.message)) {
      /* column may not exist yet — fall through to email */
    } else if (row?.id) {
      return row.id;
    }
  }

  if (founderEmail) {
    const { data, error } = await admin
      .from("pitches")
      .select("id")
      .eq("founder_email", founderEmail)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      return null;
    }
    const emailRow = data as { id: string } | null;
    return emailRow?.id ?? null;
  }

  return null;
}

export async function POST(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json({ error: "Missing Supabase server env vars." }, { status: 500 });
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const formData = await request.formData();
    const founderEmailRaw = formData.get("founderEmail");
    const linkedinUrlRaw = formData.get("linkedinUrl");
    const calendlyUrlRaw = formData.get("calendlyUrl");
    const pitchDeckFileRaw = formData.get("pitchDeckFile");
    const videoCaptionRaw = formData.get("videoCaption");
    const requestedPitchIdRaw = formData.get("pitchId");
    const requestedPitchId =
      typeof requestedPitchIdRaw === "string" ? requestedPitchIdRaw.trim() : "";

    const founderEmailFromForm = typeof founderEmailRaw === "string" ? founderEmailRaw.trim() : "";

    let founderUserId: string | null = null;
    let emailFromJwt: string | null = null;
    const authHeader = request.headers.get("Authorization");
    const token = authHeader?.replace(/^Bearer\s+/i, "").trim();

    if (token && anonKey) {
      const authClient = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const {
        data: { user },
        error: authErr,
      } = await authClient.auth.getUser(token);
      if (!authErr && user) {
        founderUserId = user.id ?? null;
        emailFromJwt = user.email?.trim() ?? null;
      }
    }

    const emailForLookup = founderEmailFromForm || emailFromJwt;

    if (!founderUserId && !emailForLookup) {
      return NextResponse.json(
        { error: "Sign in or provide founder email to update your pitch." },
        { status: 400 }
      );
    }

    let pitchId: string | null = null;

    if (requestedPitchId && founderUserId) {
      const { data: owned } = await supabaseAdmin
        .from("pitches")
        .select("id")
        .eq("id", requestedPitchId)
        .eq("founder_id", founderUserId)
        .maybeSingle();
      if (owned?.id) {
        pitchId = owned.id;
      }
    }

    if (!pitchId && requestedPitchId && emailForLookup) {
      const { data: ownedEmail } = await supabaseAdmin
        .from("pitches")
        .select("id")
        .eq("id", requestedPitchId)
        .eq("founder_email", emailForLookup)
        .maybeSingle();
      if (ownedEmail?.id) {
        pitchId = ownedEmail.id;
      }
    }

    if (!pitchId) {
      pitchId = await resolvePitchId(supabaseAdmin, {
        founderUserId,
        founderEmail: emailForLookup || null,
      });
    }

    if (!pitchId) {
      return NextResponse.json(
        { error: "No pitch found for this founder yet. Submit a pitch first." },
        { status: 404 }
      );
    }

    const linkedinUrl = typeof linkedinUrlRaw === "string" ? linkedinUrlRaw.trim() : "";
    const calendlyUrlInput = typeof calendlyUrlRaw === "string" ? calendlyUrlRaw.trim() : "";
    const pitchDeckFile = pitchDeckFileRaw instanceof File && pitchDeckFileRaw.size > 0 ? pitchDeckFileRaw : null;

    const updates: Record<string, string> = {};
    if (linkedinUrl) {
      updates.linkedin_url = linkedinUrl;
    }
    if (calendlyUrlInput) {
      if (!isValidCalendlyUrl(calendlyUrlInput)) {
        return NextResponse.json(
          { error: "Please provide a valid Calendly URL (e.g. https://calendly.com/your-handle)." },
          { status: 400 }
        );
      }
      const normalized = normalizeCalendlyUrl(calendlyUrlInput);
      if (normalized) {
        updates.calendly_url = normalized;
      }
    }

    if (pitchDeckFile) {
      if (pitchDeckFile.type !== "application/pdf") {
        return NextResponse.json({ error: "Pitch deck must be a PDF file." }, { status: 400 });
      }

      updates.pitch_deck_url = await uploadPitchDeck({
        supabaseAdmin,
        pitchId,
        file: pitchDeckFile,
      });
    }

    if (typeof videoCaptionRaw === "string") {
      updates.video_caption = videoCaptionRaw.trim();
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ success: true });
    }

    const { error: updateError } = await supabaseAdmin.from("pitches").update(updates).eq("id", pitchId);
    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to update founder profile." },
      { status: 500 }
    );
  }
}
