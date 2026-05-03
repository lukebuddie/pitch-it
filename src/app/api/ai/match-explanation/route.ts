import { NextResponse } from "next/server";
import OpenAI from "openai";
import { createSupabaseAdmin } from "@/lib/supabase/admin";

export type MatchPitchPayload = {
  startup_name?: string | null;
  industry?: string | null;
  startup_stage?: string | null;
  skill_seeking?: string | null;
  one_liner?: string | null;
};

type Body = {
  viewerPitch?: MatchPitchPayload;
  targetPitch?: MatchPitchPayload;
};

function getOpenAI(): OpenAI {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) {
    throw new Error("OPENAI_API_KEY is not set.");
  }
  return new OpenAI({ apiKey: key });
}

function formatFounder(p: MatchPitchPayload): string {
  const name = p.startup_name?.trim() || "Unknown startup";
  const industry = p.industry?.trim() || "—";
  const stage = p.startup_stage?.trim() || "—";
  const seeking = p.skill_seeking?.trim() || "—";
  const liner = p.one_liner?.trim() || "—";
  return `startup_name=${name}; industry=${industry}; stage=${stage}; skill_seeking=${seeking}; one_liner=${liner}`;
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
    error: sessionError,
  } = await admin.auth.getUser(token);
  if (sessionError || !user) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!body.viewerPitch || !body.targetPitch) {
    return NextResponse.json({ error: "viewerPitch and targetPitch are required." }, { status: 400 });
  }

  let openai: OpenAI;
  try {
    openai = getOpenAI();
  } catch (e) {
    console.error("[match-explanation] OpenAI config:", e);
    return NextResponse.json({ error: "AI is not configured." }, { status: 500 });
  }

  const founderA = formatFounder(body.viewerPitch);
  const founderB = formatFounder(body.targetPitch);
  const prompt = `In 2 sentences, explain why these two founders might be a great match to build together. Be specific about complementary skills or shared vision. Do not be generic. Founder A: ${founderA}. Founder B: ${founderB}`;

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.65,
      max_tokens: 220,
    });

    const explanation = completion.choices[0]?.message?.content?.trim() ?? "";
    if (!explanation) {
      return NextResponse.json({ error: "Empty AI response." }, { status: 502 });
    }

    return NextResponse.json({ explanation });
  } catch (e) {
    console.error("[match-explanation] OpenAI:", e);
    return NextResponse.json({ error: "Could not generate explanation." }, { status: 502 });
  }
}
