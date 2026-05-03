import type { SupabaseClient } from "@supabase/supabase-js";
import { displayNameFromAuthUser } from "@/lib/notifications/authDisplayName";
import { getNotificationSiteOrigin } from "@/lib/notifications/siteOrigin";
import { sendNotificationEmail } from "@/lib/notifications/sendEmail";
import { newBelieverEmail, newBelieverSubject } from "@/lib/notifications/templates";

const MILESTONES = [1, 5, 10] as const;

/** After a successful public like: email + in-app notification when count crosses 1, 5, or 10. */
export async function notifyBelieverMilestoneIfNeeded(
  admin: SupabaseClient,
  likerUserId: string,
  pitchId: string,
  liked: boolean,
  count: number
): Promise<void> {
  if (!liked) return;
  const prev = count - 1;
  const crossed = MILESTONES.filter((m) => prev < m && count >= m);
  if (crossed.length === 0) return;

  const { data: pitch, error } = await admin
    .from("pitches")
    .select("id, startup_name, founder_id, founder_email, share_token")
    .eq("id", pitchId)
    .maybeSingle();

  if (error || !pitch) {
    console.warn("[notifyBelieverMilestoneIfNeeded] pitch fetch:", error?.message);
    return;
  }

  const founderId = typeof pitch.founder_id === "string" ? pitch.founder_id : null;
  if (founderId === likerUserId) return;

  const founderEmail = typeof pitch.founder_email === "string" ? pitch.founder_email.trim() : "";
  if (!founderEmail) return;

  const startupName = typeof pitch.startup_name === "string" && pitch.startup_name.trim()
    ? pitch.startup_name.trim()
    : "your startup";

  let founderName = "Founder";
  if (founderId) {
    const { data: founderUser, error: founderErr } = await admin.auth.admin.getUserById(founderId);
    if (!founderErr && founderUser?.user) {
      founderName = displayNameFromAuthUser(founderUser.user);
    }
  }

  const origin = getNotificationSiteOrigin();
  const shareTok = typeof pitch.share_token === "string" ? pitch.share_token.trim() : "";
  const pitchUrl = shareTok ? `${origin}/p/${shareTok}` : `${origin}/dashboard`;

  const subject = newBelieverSubject(startupName);
  const html = newBelieverEmail({
    founderName,
    startupName,
    believerCount: count,
    pitchUrl,
  });

  await sendNotificationEmail({ to: founderEmail, subject, html });

  if (founderId) {
    const { error: nerr } = await admin.from("notifications").insert({
      recipient_user_id: founderId,
      pitch_id: pitchId,
      type: "new_believer",
      title: subject,
      body: `${count} people now believe in your idea. ${pitchUrl}`,
    });
    if (nerr) {
      console.warn("[notifyBelieverMilestoneIfNeeded] notifications insert:", nerr.message);
    }
  }
}
