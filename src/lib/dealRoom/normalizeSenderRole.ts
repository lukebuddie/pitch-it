/**
 * Derive display/storage role for investor-channel messages.
 * When `sender_id` is set, it wins over a mis-stored `sender_role`
 * (e.g. founder messages saved as "investor").
 */
export function effectiveSenderRoleForInvestorThread(
  m: { sender_id?: string | null | undefined; sender_role?: string | null | undefined },
  threadVcId: string | null | undefined,
  threadFounderId: string | null | undefined
): "founder" | "investor" {
  const sid = typeof m.sender_id === "string" && m.sender_id.length > 0 ? m.sender_id : null;
  const founder = typeof threadFounderId === "string" && threadFounderId.length > 0 ? threadFounderId : null;
  const vc = typeof threadVcId === "string" && threadVcId.length > 0 ? threadVcId : null;

  if (sid && founder && sid === founder) return "founder";
  if (sid && vc && sid === vc) return "investor";

  return m.sender_role === "founder" ? "founder" : "investor";
}
