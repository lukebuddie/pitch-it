import { NextResponse } from "next/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { randomBytes, randomUUID } from "crypto";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { industryToTags, mergeUniqueTags } from "@/lib/tagging";

const MISSING_COLUMN_REGEX = /Could not find the '([^']+)' column of 'pitches'/i;
const NULL_CONSTRAINT_REGEX = /null value in column "([^"]+)"/i;
const VALID_STARTUP_STAGES = new Set(["idea", "pre-seed", "seed", "series-a", "series-b"]);
const NOT_NULL_DEFAULTS: Record<string, unknown> = {
  industry: "Unspecified",
  mrr: 0,
};

const PITCH_PLACEHOLDER = {
  linkedin_url: "https://www.linkedin.com/",
  funding_goal: "Not specified",
  the_ask: "Not specified",
  deep_dive_traction: "Not specified",
  fund_primary_use: "Not specified",
};

async function insertPitchWithSchemaFallback(
  admin: SupabaseClient,
  row: Record<string, unknown>
): Promise<{ error: { message: string } | null }> {
  const payload = { ...row };

  while (true) {
    const { error } = await admin.from("pitches").insert(payload);
    if (!error) {
      return { error: null };
    }

    const missingColumnMatch = error.message.match(MISSING_COLUMN_REGEX);
    if (missingColumnMatch) {
      const col = missingColumnMatch[1];
      if (!(col in payload)) {
        return { error };
      }
      delete payload[col];
      continue;
    }

    const nullConstraintMatch = error.message.match(NULL_CONSTRAINT_REGEX);
    if (nullConstraintMatch) {
      const col = nullConstraintMatch[1];
      if (!(col in NOT_NULL_DEFAULTS)) {
        return { error };
      }
      payload[col] = NOT_NULL_DEFAULTS[col];
      continue;
    }

    return { error };
  }
}

type Body = {
  startup_name?: string;
  one_liner?: string;
  startup_stage?: string;
  industry?: string | null;
  skill_seeking?: string | null;
  university?: string | null;
};

export async function POST(request: Request) {
  try {
    let admin;
    try {
      admin = createSupabaseAdmin();
    } catch {
      return NextResponse.json({ error: "Server misconfigured." }, { status: 500 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

    if (!supabaseUrl || !anonKey) {
      return NextResponse.json({ error: "Missing Supabase URL or anon key." }, { status: 500 });
    }

    let founderUserId: string | null = null;
    let founderEmail: string | null = null;

    const authHeader = request.headers.get("Authorization");
    const token = authHeader?.replace(/^Bearer\s+/i, "").trim();
    if (token) {
      const authClient = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const {
        data: { user },
        error: authErr,
      } = await authClient.auth.getUser(token);
      if (!authErr && user) {
        founderUserId = user.id ?? null;
        founderEmail = user.email?.trim() ?? null;
      }
    }

    if (!founderUserId) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    let body: Body;
    try {
      body = (await request.json()) as Body;
    } catch {
      return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
    }

    const startupName = typeof body.startup_name === "string" ? body.startup_name.trim() : "";
    const oneLiner = typeof body.one_liner === "string" ? body.one_liner.trim() : "";
    const startupStage = typeof body.startup_stage === "string" ? body.startup_stage.trim() : "";
    const industryRaw = typeof body.industry === "string" ? body.industry.trim() : "";
    const skillRaw = typeof body.skill_seeking === "string" ? body.skill_seeking.trim() : "";
    const universityRaw = typeof body.university === "string" ? body.university.trim() : "";

    if (!startupName || !oneLiner || !startupStage) {
      return NextResponse.json({ error: "startup_name, one_liner, and startup_stage are required." }, { status: 400 });
    }

    if (oneLiner.length > 140) {
      return NextResponse.json({ error: "One-liner must be 140 characters or fewer." }, { status: 400 });
    }

    if (!VALID_STARTUP_STAGES.has(startupStage)) {
      return NextResponse.json({ error: "Invalid startup stage." }, { status: 400 });
    }

    const industry = industryRaw || "Unspecified";
    const industryTags = industryToTags(industry);
    const pitchId = randomUUID();
    const shareToken = randomBytes(6).toString("hex");

    const row: Record<string, unknown> = {
      id: pitchId,
      startup_name: startupName,
      video_caption: oneLiner,
      startup_stage: startupStage,
      industry,
      past_funding: "Not specified",
      traction_notes: "Quick pitch — add traction when you complete your profile.",
      is_quick_post: true,
      is_active: true,
      founder_id: founderUserId,
      founder_email: founderEmail,
      public_likes_count: 0,
      video_tags: mergeUniqueTags([], industryTags),
      pitch_deck_tags: mergeUniqueTags([], industryTags),
      share_token: shareToken,
      ...PITCH_PLACEHOLDER,
    };

    if (skillRaw) {
      row.skill_seeking = skillRaw;
    }
    if (universityRaw) {
      row.university = universityRaw;
    }

    const { error: insertError } = await insertPitchWithSchemaFallback(admin, row);

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      pitch_id: pitchId,
      share_token: shareToken,
    });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "Quick submit failed." },
      { status: 500 }
    );
  }
}
