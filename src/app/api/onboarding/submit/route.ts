import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isValidCalendlyUrl, normalizeCalendlyUrl } from "@/lib/calendly";
import { industryToTags, mergeUniqueTags, parseTagInput } from "@/lib/tagging";

const PITCH_VIDEO_BUCKET = "pitch-videos";
const PITCH_DECK_BUCKET = "pitch-decks";
const DEFAULT_RESUMES_BUCKET = "resumes";
const isJwtLike = (value: string) => value.split(".").length === 3;

const sanitizeFileName = (fileName: string) => fileName.replace(/[^a-zA-Z0-9._-]/g, "_");

const isValidLinkedInUrl = (value: string) => {
  try {
    const parsed = new URL(value.trim());
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      parsed.hostname.toLowerCase().includes("linkedin.com")
    );
  } catch {
    return false;
  }
};

const MISSING_COLUMN_REGEX = /Could not find the '([^']+)' column of 'pitches'/i;
const NULL_CONSTRAINT_REGEX = /null value in column "([^"]+)"/i;
const VALID_STARTUP_STAGES = new Set(["idea", "pre-seed", "seed", "series-a", "series-b"]);
const NOT_NULL_DEFAULTS: Record<string, unknown> = {
  industry: "Unspecified",
  mrr: 0,
};

const upsertPitchWithSchemaFallback = async (
  supabaseAdmin: SupabaseClient,
  row: Record<string, unknown>
) => {
  const upsertPayload = { ...row };

  while (true) {
    const { error } = await supabaseAdmin.from("pitches").upsert(upsertPayload);
    if (!error) {
      return null;
    }

    const missingColumnMatch = error.message.match(MISSING_COLUMN_REGEX);
    if (missingColumnMatch) {
      const missingColumn = missingColumnMatch[1];
      if (!(missingColumn in upsertPayload)) {
        return error;
      }

      delete upsertPayload[missingColumn];
      continue;
    }

    const nullConstraintMatch = error.message.match(NULL_CONSTRAINT_REGEX);
    if (nullConstraintMatch) {
      const requiredColumn = nullConstraintMatch[1];
      if (!(requiredColumn in NOT_NULL_DEFAULTS)) {
        return error;
      }

      upsertPayload[requiredColumn] = NOT_NULL_DEFAULTS[requiredColumn];
      continue;
    }

    return error;
  }
};

const uploadFileToPublicBucket = async (options: {
  supabaseAdmin: SupabaseClient;
  bucket: string;
  file: File;
  pitchId: string;
  contentType?: string;
}) => {
  const { supabaseAdmin, bucket, file, pitchId, contentType } = options;
  const storagePath = `${pitchId}/${Date.now()}-${sanitizeFileName(file.name)}`;

  const { error: uploadError } = await supabaseAdmin.storage.from(bucket).upload(storagePath, file, {
    cacheControl: "3600",
    upsert: false,
    contentType,
  });

  if (uploadError) {
    throw new Error(`Could not upload to ${bucket}: ${uploadError.message}`);
  }

  const { data: publicUrlData } = supabaseAdmin.storage.from(bucket).getPublicUrl(storagePath);
  if (!publicUrlData.publicUrl) {
    throw new Error(`Could not create public URL for ${bucket} upload.`);
  }

  return publicUrlData.publicUrl;
};

export async function POST(request: Request) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return NextResponse.json(
        {
          error:
            "Missing Supabase env vars. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.",
        },
        { status: 500 }
      );
    }

    // In this app/runtime, storage upload expects a JWT-like service_role key.
    // Return a clear error instead of opaque "Invalid Compact JWS".
    if (!isJwtLike(supabaseServiceRoleKey)) {
      return NextResponse.json(
        {
          error:
            "SUPABASE_SERVICE_ROLE_KEY is not in JWT format. Use the service_role key (starts with 'eyJ...') from Supabase Settings > API.",
        },
        { status: 500 }
      );
    }

    const resumesBucketName =
      process.env.SUPABASE_RESUMES_BUCKET?.trim().replace(/^\/+/, "") || DEFAULT_RESUMES_BUCKET;

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const formData = await request.formData();
    const pitchIdRaw = formData.get("pitchId");
    const startupNameRaw = formData.get("startupName");
    const industryRaw = formData.get("industry");
    const startupStageRaw = formData.get("startupStage");
    const fundingGoalRaw = formData.get("fundingGoal");
    const linkedinUrlRaw = formData.get("linkedinUrl");
    const tractionMetricRaw = formData.get("tractionMetric");
    const theAskRaw = formData.get("theAsk");
    const deepDiveTractionRaw = formData.get("deepDiveTraction");
    const fundPrimaryUseRaw = formData.get("fundPrimaryUse");
    const pastFundingRaw = formData.get("pastFunding");
    const founderEmailRaw = formData.get("founderEmail");
    const videoFileRaw = formData.get("videoFile");
    const pitchDeckFileRaw = formData.get("pitchDeckFile");
    const resumeFileRaw = formData.get("resumeFile");
    const calendlyUrlRaw = formData.get("calendlyUrl");
    const videoTagsRaw = formData.get("videoTags");
    const pitchDeckTagsRaw = formData.get("pitchDeckTags");

    if (
      typeof pitchIdRaw !== "string" ||
      typeof startupNameRaw !== "string" ||
      typeof industryRaw !== "string" ||
      typeof startupStageRaw !== "string" ||
      typeof fundingGoalRaw !== "string" ||
      typeof linkedinUrlRaw !== "string" ||
      typeof tractionMetricRaw !== "string" ||
      typeof theAskRaw !== "string" ||
      typeof deepDiveTractionRaw !== "string" ||
      typeof fundPrimaryUseRaw !== "string" ||
      typeof pastFundingRaw !== "string" ||
      !(videoFileRaw instanceof File) ||
      !(pitchDeckFileRaw instanceof File) ||
      !(resumeFileRaw instanceof File)
    ) {
      return NextResponse.json({ error: "Missing required onboarding fields." }, { status: 400 });
    }

    const pitchId = pitchIdRaw.trim();
    const startupName = startupNameRaw.trim();
    const industry = industryRaw.trim();
    const startupStage = startupStageRaw.trim();
    const fundingGoal = fundingGoalRaw.trim();
    const linkedinUrl = linkedinUrlRaw.trim();
    const tractionMetric = tractionMetricRaw.trim();
    const theAsk = theAskRaw.trim();
    const deepDiveTraction = deepDiveTractionRaw.trim();
    const fundPrimaryUse = fundPrimaryUseRaw.trim();
    const pastFunding = pastFundingRaw.trim();
    const founderEmail = typeof founderEmailRaw === "string" ? founderEmailRaw.trim() : "";
    const videoTags = typeof videoTagsRaw === "string" ? parseTagInput(videoTagsRaw) : [];
    const pitchDeckTags = typeof pitchDeckTagsRaw === "string" ? parseTagInput(pitchDeckTagsRaw) : [];
    const industryTags = industryToTags(industry);

    if (
      !pitchId ||
      !startupName ||
      !industry ||
      !startupStage ||
      !fundingGoal ||
      !linkedinUrl ||
      !tractionMetric ||
      !theAsk ||
      !deepDiveTraction ||
      !fundPrimaryUse ||
      !pastFunding
    ) {
      return NextResponse.json({ error: "All onboarding fields are required." }, { status: 400 });
    }

    if (!isValidLinkedInUrl(linkedinUrl)) {
      return NextResponse.json({ error: "Please provide a valid LinkedIn URL." }, { status: 400 });
    }
    if (!VALID_STARTUP_STAGES.has(startupStage)) {
      return NextResponse.json({ error: "Please select a valid startup stage." }, { status: 400 });
    }

    const calendlyStr = typeof calendlyUrlRaw === "string" ? calendlyUrlRaw.trim() : "";
    let calendlyUrl: string | null = null;
    if (calendlyStr) {
      if (!isValidCalendlyUrl(calendlyStr)) {
        return NextResponse.json(
          { error: "Please provide a valid Calendly URL (e.g. https://calendly.com/your-handle)." },
          { status: 400 }
        );
      }
      calendlyUrl = normalizeCalendlyUrl(calendlyStr);
    }

    if (pitchDeckFileRaw.type !== "application/pdf") {
      return NextResponse.json({ error: "Pitch deck must be a PDF file." }, { status: 400 });
    }

    if (resumeFileRaw.type !== "application/pdf") {
      return NextResponse.json({ error: "Resume must be a PDF file." }, { status: 400 });
    }

    const videoUrl = await uploadFileToPublicBucket({
      supabaseAdmin,
      bucket: PITCH_VIDEO_BUCKET,
      file: videoFileRaw,
      pitchId,
      contentType: videoFileRaw.type || undefined,
    });

    const pitchDeckUrl = await uploadFileToPublicBucket({
      supabaseAdmin,
      bucket: PITCH_DECK_BUCKET,
      file: pitchDeckFileRaw,
      pitchId,
      contentType: "application/pdf",
    });

    let resumeUrl: string;
    try {
      resumeUrl = await uploadFileToPublicBucket({
        supabaseAdmin,
        bucket: resumesBucketName,
        file: resumeFileRaw,
        pitchId,
        contentType: "application/pdf",
      });
    } catch (resumeUploadError) {
      if (
        resumeUploadError instanceof Error &&
        /bucket not found/i.test(resumeUploadError.message)
      ) {
        return NextResponse.json(
          {
            error: `Could not upload resume: bucket '${resumesBucketName}' not found. Create this bucket in Supabase Storage (set it to Public), or set SUPABASE_RESUMES_BUCKET in .env.local to your existing bucket name.`,
          },
          { status: 500 }
        );
      }
      throw resumeUploadError;
    }

    const pitchSaveError = await upsertPitchWithSchemaFallback(supabaseAdmin, {
      id: pitchId,
      startup_name: startupName,
      industry,
      startup_stage: startupStage,
      funding_goal: fundingGoal,
      linkedin_url: linkedinUrl,
      traction_notes: tractionMetric,
      the_ask: theAsk,
      deep_dive_traction: deepDiveTraction,
      fund_primary_use: fundPrimaryUse,
      past_funding: pastFunding,
      video_url: videoUrl,
      pitch_deck_url: pitchDeckUrl,
      resume_url: resumeUrl,
      video_tags: mergeUniqueTags(videoTags, industryTags),
      pitch_deck_tags: mergeUniqueTags(pitchDeckTags, industryTags),
      founder_email: founderEmail || null,
      is_active: true,
      ...(calendlyUrl !== null ? { calendly_url: calendlyUrl } : {}),
    });

    if (pitchSaveError) {
      return NextResponse.json({ error: `Could not save pitch: ${pitchSaveError.message}` }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to submit onboarding." },
      { status: 500 }
    );
  }
}
