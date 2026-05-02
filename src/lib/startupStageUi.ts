export const STARTUP_STAGE_SLUGS = ["idea", "pre-seed", "seed", "series-a", "series-b"] as const;

export type StartupStageSlug = (typeof STARTUP_STAGE_SLUGS)[number];

export function parseStartupStage(value: string | null | undefined): StartupStageSlug | null {
  const t = value?.trim() ?? "";
  return (STARTUP_STAGE_SLUGS as readonly string[]).includes(t) ? (t as StartupStageSlug) : null;
}

export const STAGE_SHORT_LABEL: Record<StartupStageSlug, string> = {
  idea: "Idea",
  "pre-seed": "Pre-Seed",
  seed: "Seed",
  "series-a": "Series A",
  "series-b": "Series B",
};

/** Pill styles aligned with founder explore badges. */
export const STAGE_PILL_CLASS: Record<StartupStageSlug, string> = {
  idea: "border-zinc-200 bg-zinc-100 text-zinc-700",
  "pre-seed": "border-blue-200 bg-blue-50 text-blue-700",
  seed: "border-emerald-200 bg-emerald-50 text-emerald-700",
  "series-a": "border-purple-200 bg-purple-50 text-purple-700",
  "series-b": "border-pitch-blue/30 bg-pitch-blue/10 text-pitch-blue",
};
