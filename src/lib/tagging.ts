const MAX_TAGS = 12;
const MAX_TAG_LENGTH = 32;

const slugifyTag = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

export function parseTagInput(value: string): string[] {
  const parts = value
    .split(",")
    .map((tag) => slugifyTag(tag))
    .filter(Boolean);

  const unique: string[] = [];
  for (const tag of parts) {
    if (tag.length > MAX_TAG_LENGTH) continue;
    if (unique.includes(tag)) continue;
    unique.push(tag);
    if (unique.length >= MAX_TAGS) break;
  }
  return unique;
}

export function parseUnknownTagArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const normalized = value
    .map((item) => (typeof item === "string" ? slugifyTag(item) : ""))
    .filter(Boolean);
  return [...new Set(normalized)];
}

const INDUSTRY_TAG_MAP: Record<string, string[]> = {
  saas: ["saas", "b2b-saas", "enterprise-software"],
  fintech: ["fintech", "payments", "banking", "insurtech"],
  ai: ["ai", "genai", "machine-learning", "artificial-intelligence"],
  consumer: ["consumer", "consumer-app", "d2c", "marketplace"],
  healthtech: ["healthtech", "digital-health", "healthcare", "medtech"],
  hardware: ["hardware", "robotics", "iot", "device"],
};

export function industryToTags(industry: string): string[] {
  const key = slugifyTag(industry);
  return INDUSTRY_TAG_MAP[key] ?? (key ? [key] : []);
}

export function mergeUniqueTags(...groups: string[][]): string[] {
  const merged = new Set<string>();
  for (const group of groups) {
    for (const tag of group) merged.add(tag);
  }
  return [...merged];
}
