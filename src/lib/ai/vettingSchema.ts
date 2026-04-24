import { z } from "zod";

export const vettingReportSchema = z.object({
  investment_thesis: z.string(),
  preferred_startup_stage: z.string(),
  notable_habits_and_red_flags: z.array(z.string()),
});

export type VettingReportJson = z.infer<typeof vettingReportSchema>;
