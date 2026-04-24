/** Normalize a Calendly URL for storage and embeds (https, calendly.com host). */
export function normalizeCalendlyUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const u = new URL(withProtocol);
    if (!u.hostname.toLowerCase().includes("calendly.com")) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function isValidCalendlyUrl(raw: string): boolean {
  return normalizeCalendlyUrl(raw) !== null;
}
