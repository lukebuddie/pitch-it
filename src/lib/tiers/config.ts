export type TierName = "free" | "founder_pro" | "university" | "vc";

/** Marketing copy + icons for upgrade surfaces (Lucide icon names). */
export const FOUNDER_PRO_FEATURES = [
  {
    id: "pitch_viewers",
    label: "See exactly who viewed your pitch",
    description:
      "Names and profiles of every investor or founder who opened your pitch — not just a number",
    icon: "Eye",
  },
  {
    id: "term_sheet_unlimited",
    label: "Unlimited term sheet analysis",
    description: "Free tier gets 3/month. Pro is unlimited with priority GPT-4o processing",
    icon: "FileText",
  },
  {
    id: "explore_boost",
    label: "Boosted placement in Explore feed",
    description: "Your pitch appears in the top 6 cards for founders whose skill needs match yours",
    icon: "TrendingUp",
  },
  {
    id: "believer_analytics",
    label: "Believer analytics",
    description: "See what university, stage, and industry your believers are from. Know your audience.",
    icon: "BarChart2",
  },
  {
    id: "read_receipts",
    label: "Read receipts in all conversations",
    description: "Know when investors and co-founders have read your messages",
    icon: "CheckCheck",
  },
  {
    id: "export_connections",
    label: "Export your full network",
    description: "Download a CSV of all your investor matches and co-founder connections",
    icon: "Download",
  },
] as const;

export type FounderProFeatureId = (typeof FOUNDER_PRO_FEATURES)[number]["id"];
export type FounderProFeatureIcon = (typeof FOUNDER_PRO_FEATURES)[number]["icon"];

const FREE_FEATURES = {
  canSeeWhoViewedPitch: false,
  canUseTermSheetAnalyzer: true,
  termSheetAnalysisLimit: 3,
  exploreCardLimit: 20,
  canBoostPitchInFeed: false,
  canSeeCompatibilityScore: true,
  canExportConnections: false,
  canSeeReadReceipts: false,
  canSeeBelieverAnalytics: false,
} as const;

const FOUNDER_PRO_LIMITS = {
  canSeeWhoViewedPitch: true,
  canUseTermSheetAnalyzer: true,
  termSheetAnalysisLimit: -1,
  exploreCardLimit: -1,
  canBoostPitchInFeed: true,
  canSeeCompatibilityScore: true,
  canExportConnections: true,
  canSeeReadReceipts: true,
  canSeeBelieverAnalytics: true,
} as const;

export const TIER_FEATURES = {
  free: FREE_FEATURES,
  founder_pro: FOUNDER_PRO_LIMITS,
  university: {
    ...FOUNDER_PRO_LIMITS,
    canAccessChapterDashboard: true,
  },
  vc: {
    ...FOUNDER_PRO_LIMITS,
    canAccessVcFilters: true,
  },
} as const;

export type TierBooleanFeature = Exclude<
  keyof typeof FREE_FEATURES,
  "termSheetAnalysisLimit" | "exploreCardLimit"
>;

export type TierExtendedBooleanFeature =
  | TierBooleanFeature
  | "canAccessChapterDashboard"
  | "canAccessVcFilters";

export type TierLimitKey = "termSheetAnalysisLimit" | "exploreCardLimit";

function normalizeTier(tier: string): TierName {
  if (tier === "founder_pro" || tier === "university" || tier === "vc") return tier;
  return "free";
}

export function hasFeature(tier: string, feature: TierExtendedBooleanFeature): boolean {
  const t = normalizeTier(tier);
  const row = TIER_FEATURES[t] as Record<string, boolean | number | undefined>;
  const v = row[feature];
  return v === true;
}

export function getLimit(tier: string, limit: TierLimitKey): number {
  const t = normalizeTier(tier);
  const row = TIER_FEATURES[t] as (typeof TIER_FEATURES)[TierName];
  const n = row[limit];
  return typeof n === "number" ? n : (TIER_FEATURES.free[limit] as number);
}

/** Whether this tier should show Explore “Featured” boost behavior for the pitch owner. */
export function hasExploreBoost(tier: string): boolean {
  return hasFeature(tier, "canBoostPitchInFeed");
}
