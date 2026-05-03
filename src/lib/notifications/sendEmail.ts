import { Resend } from "resend";

const DEFAULT_FROM = "Pitch It! <notifications@pitchit.app>";

/**
 * Sends a transactional email via Resend.
 * Set RESEND_API_KEY in the environment. Optional: RESEND_FROM overrides the default From header.
 */
export async function sendNotificationEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ success: boolean }> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) {
    console.warn("[sendNotificationEmail] RESEND_API_KEY is not set; skipping send.");
    return { success: false };
  }

  const from = process.env.RESEND_FROM?.trim() || DEFAULT_FROM;

  try {
    const resend = new Resend(key);
    const { error } = await resend.emails.send({
      from,
      to: to.trim(),
      subject,
      html,
    });
    if (error) {
      console.warn("[sendNotificationEmail] Resend error:", error);
      return { success: false };
    }
    return { success: true };
  } catch (e) {
    console.warn("[sendNotificationEmail]", e);
    return { success: false };
  }
}
