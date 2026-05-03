/** Display name from Supabase Auth user (metadata or email local part). */
export function displayNameFromAuthUser(user: {
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
}): string {
  const meta = user.user_metadata ?? {};
  const full =
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    "";
  if (full) return full;
  const email = user.email?.trim();
  if (email) return email.split("@")[0] ?? email;
  return "Founder";
}
