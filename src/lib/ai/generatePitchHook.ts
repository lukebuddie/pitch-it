import OpenAI from "openai";

export type PitchHookInput = {
  startup_name?: string | null;
  industry?: string | null;
  startup_stage?: string | null;
  traction_metric?: string | null;
  the_ask?: string | null;
  deep_dive_traction?: string | null;
};

function getClient(): OpenAI {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) {
    throw new Error("OPENAI_API_KEY is not set.");
  }
  return new OpenAI({ apiKey: key });
}

export async function generatePitchHook(pitch: PitchHookInput): Promise<string> {
  const startup = pitch.startup_name?.trim() || "Unknown startup";
  const industry = pitch.industry?.trim() || "Unknown industry";
  const stage = pitch.startup_stage?.trim() || "Unknown stage";
  const traction = pitch.traction_metric?.trim() || pitch.deep_dive_traction?.trim() || "";
  const ask = pitch.the_ask?.trim() || "Not provided";

  const prompt = `Write one punchy sentence (max 20 words) that makes this startup idea sound exciting to a potential co-founder. Focus on the problem being solved and the opportunity. Startup: ${startup}. Industry: ${industry}. Stage: ${stage}. Traction: ${traction || "Not provided"}. The ask: ${ask}.`;

  const client = getClient();
  const completion = await client.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.7,
  });

  const text = completion.choices[0]?.message?.content?.trim() ?? "";
  if (!text) {
    throw new Error("OpenAI returned empty hook.");
  }
  return text.replace(/^["'\s]+|["'\s]+$/g, "");
}
