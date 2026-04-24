"use server";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { industryToTags, mergeUniqueTags, parseTagInput } from "@/lib/tagging";

const PITCH_VIDEO_BUCKET = "pitch-videos";
const PITCH_DECK_BUCKET = "pitch-decks";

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

export async function uploadPitch(formData: FormData) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseServiceRoleKey) {
      return {
        success: false,
        error:
          "Missing Supabase env vars. Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local.",
      };
    }

    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const pitchIdRaw = formData.get("pitchId");
    const startupNameRaw = formData.get("startupName");
    const linkedinUrlRaw = formData.get("linkedinUrl");
    const tractionMetricRaw = formData.get("tractionMetric");
    const videoFileRaw = formData.get("videoFile");
    const pitchDeckFileRaw = formData.get("pitchDeckFile");
    const industryRaw = formData.get("industry");
    const videoTagsRaw = formData.get("videoTags");
    const pitchDeckTagsRaw = formData.get("pitchDeckTags");

    if (
      typeof pitchIdRaw !== "string" ||
      typeof startupNameRaw !== "string" ||
      typeof linkedinUrlRaw !== "string" ||
      typeof tractionMetricRaw !== "string" ||
      !(videoFileRaw instanceof File) ||
      !(pitchDeckFileRaw instanceof File)
    ) {
      return { success: false, error: "Missing required onboarding fields." };
    }

    const pitchId = pitchIdRaw.trim();
    const startupName = startupNameRaw.trim();
    const linkedinUrl = linkedinUrlRaw.trim();
    const tractionMetric = tractionMetricRaw.trim();
    const industry = typeof industryRaw === "string" ? industryRaw.trim() : "";
    const videoTags = typeof videoTagsRaw === "string" ? parseTagInput(videoTagsRaw) : [];
    const pitchDeckTags = typeof pitchDeckTagsRaw === "string" ? parseTagInput(pitchDeckTagsRaw) : [];
    const industryTags = industryToTags(industry);

    if (!pitchId || !startupName || !linkedinUrl || !tractionMetric) {
      return { success: false, error: "All onboarding fields are required." };
    }

    if (!isValidLinkedInUrl(linkedinUrl)) {
      return { success: false, error: "Please provide a valid LinkedIn URL." };
    }

    if (pitchDeckFileRaw.type !== "application/pdf") {
      return { success: false, error: "Pitch deck must be a PDF file." };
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

    const { error: pitchSaveError } = await supabaseAdmin.from("pitches").upsert({
      id: pitchId,
      startup_name: startupName,
      linkedin_url: linkedinUrl,
      traction_notes: tractionMetric,
      video_url: videoUrl,
      pitch_deck_url: pitchDeckUrl,
      video_tags: mergeUniqueTags(videoTags, industryTags),
      pitch_deck_tags: mergeUniqueTags(pitchDeckTags, industryTags),
      is_active: true,
    });

    if (pitchSaveError) {
      return { success: false, error: `Could not save pitch: ${pitchSaveError.message}` };
    }

    return { success: true };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to submit onboarding.",
    };
  }
}
