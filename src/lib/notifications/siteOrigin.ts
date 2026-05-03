/** Base URL for links in notification emails (no trailing slash). */
export function getNotificationSiteOrigin(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "https://pitchit.app").replace(/\/$/, "");
}
