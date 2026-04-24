/**
 * Placeholder for the future Executive Brief pipeline.
 * Will consume resume text + pitch deck content to produce `ai_summary` / investor-facing brief.
 */
export type GenerateAISummaryInput = {
  resumeText?: string | null;
  pitchDeckPublicUrl?: string | null;
  resumePublicUrl?: string | null;
};

export async function generateAISummary(input: GenerateAISummaryInput): Promise<string> {
  void input;
  // TODO: extract text from resume PDF + deck PDF, then call an LLM to generate a 3–5 sentence executive brief.
  return "";
}
