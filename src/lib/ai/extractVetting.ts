import OpenAI from "openai";
import { vettingReportSchema, type VettingReportJson } from "./vettingSchema";

function getClient(): OpenAI {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) {
    throw new Error("OPENAI_API_KEY is not set.");
  }
  return new OpenAI({ apiKey: key });
}

const SYSTEM = `You are an investment diligence assistant. You receive structured JSON about an investor's LinkedIn-derived profile (experience, education, optional activity). Output strict JSON only, no markdown.`;

const USER_TEMPLATE = `Analyze this investor's professional history and recent posts (if any). Extract:
1. Investment thesis (concise paragraph)
2. Preferred startup stage (e.g. Pre-seed, Seed, Series A)
3. Notable habits / red flags (bullet strings)

Return JSON with keys: "investment_thesis", "preferred_startup_stage", "notable_habits_and_red_flags" (array of strings).

Raw profile JSON:
`;

export async function extractVettingFromEnrichmentJson(raw: unknown): Promise<VettingReportJson> {
  const client = getClient();
  const payload = typeof raw === "string" ? raw : JSON.stringify(raw, null, 2);

  const completion = await client.chat.completions.create({
    model: process.env.OPENAI_VETTING_MODEL?.trim() || "gpt-4o-mini",
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: SYSTEM },
      { role: "user", content: `${USER_TEMPLATE}${payload}` },
    ],
    temperature: 0.2,
  });

  const text = completion.choices[0]?.message?.content;
  if (!text) {
    throw new Error("OpenAI returned empty content.");
  }

  const parsed = JSON.parse(text) as unknown;
  return vettingReportSchema.parse(parsed);
}
