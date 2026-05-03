import type { SupabaseClient } from "@supabase/supabase-js";

export function normalizeUniversityEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function extractEmailDomain(email: string): string {
  const t = normalizeUniversityEmail(email);
  const at = t.lastIndexOf("@");
  if (at === -1 || at === t.length - 1) return "";
  return t.slice(at + 1);
}

/** U.S.-style institution domains ending in `.edu`. */
export function isEduTldDomain(domain: string): boolean {
  return domain.toLowerCase().endsWith(".edu");
}

/** Allowed if `.edu` or `university_chapters.university_domain` matches (case-insensitive). */
export async function isAllowedUniversityEmailDomain(
  admin: SupabaseClient,
  domain: string
): Promise<boolean> {
  const d = domain.trim().toLowerCase();
  if (!d) return false;
  if (isEduTldDomain(d)) return true;

  const { data, error } = await admin
    .from("university_chapters")
    .select("id")
    .ilike("university_domain", d)
    .maybeSingle();

  if (error) {
    console.warn("[isAllowedUniversityEmailDomain]", error.message);
    return false;
  }
  return Boolean(data);
}

export async function getUniversityChapterNameByDomain(
  admin: SupabaseClient,
  domain: string
): Promise<string | null> {
  const d = domain.trim().toLowerCase();
  if (!d) return null;

  const { data, error } = await admin
    .from("university_chapters")
    .select("name")
    .ilike("university_domain", d)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as { name?: string | null };
  const name = typeof row.name === "string" ? row.name.trim() : "";
  return name || null;
}
