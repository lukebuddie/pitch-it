function esc(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const wrap = (inner: string) => `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#fafafa;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fafafa;padding:24px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:480px;background:#ffffff;border-radius:16px;border:1px solid #e4e4e7;padding:28px 24px;">
        <tr><td>${inner}</td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:12px;color:#a1a1aa;">Pitch It!</p>
    </td></tr>
  </table>
</body>
</html>`;

/** Subject: "Someone believes in [startupName] 🙌" */
export function newBelieverEmail({
  founderName,
  startupName,
  believerCount,
  pitchUrl,
}: {
  founderName: string;
  startupName: string;
  believerCount: number;
  pitchUrl: string;
}): string {
  const inner = `
    <p style="margin:0 0 8px;font-size:14px;color:#52525b;">Hi ${esc(founderName)},</p>
    <p style="margin:0 0 20px;font-size:18px;font-weight:600;color:#18181b;line-height:1.4;">
      ${esc(String(believerCount))} people now believe in your idea.
    </p>
    <p style="margin:0 0 24px;font-size:15px;color:#3f3f46;line-height:1.5;">
      Keep the momentum going — share your pitch and invite more believers.
    </p>
    <a href="${esc(pitchUrl)}" style="display:inline-block;background:#3b82f6;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:12px;">
      Open your pitch
    </a>
  `;
  return wrap(inner);
}

export function newBelieverSubject(startupName: string): string {
  return `Someone believes in ${startupName} 🙌`;
}

/** Subject: "[requesterName] wants to build [startupName] with you" */
export function coFounderRequestEmail({
  founderName,
  startupName,
  requesterName,
  requesterMessage,
  dashboardUrl,
}: {
  founderName: string;
  startupName: string;
  requesterName: string;
  requesterMessage: string;
  dashboardUrl: string;
}): string {
  const inner = `
    <p style="margin:0 0 8px;font-size:14px;color:#52525b;">Hi ${esc(founderName)},</p>
    <p style="margin:0 0 12px;font-size:17px;font-weight:600;color:#18181b;">
      <strong>${esc(requesterName)}</strong> wants to build <strong>${esc(startupName)}</strong> with you.
    </p>
    <div style="margin:0 0 24px;padding:14px 16px;background:#f4f4f5;border-radius:12px;border-left:3px solid #3b82f6;">
      <p style="margin:0;font-size:14px;color:#3f3f46;line-height:1.55;white-space:pre-wrap;">${esc(requesterMessage)}</p>
    </div>
    <a href="${esc(dashboardUrl)}" style="display:inline-block;background:#3b82f6;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 28px;border-radius:12px;">
      View on your dashboard
    </a>
  `;
  return wrap(inner);
}

export function coFounderRequestSubject(requesterName: string, startupName: string): string {
  return `${requesterName} wants to build ${startupName} with you`;
}

/** Subject: "[founderName] accepted your co-founder request for [startupName]" */
export function coFounderAcceptedSubject(founderName: string, startupName: string): string {
  return `${founderName} accepted your co-founder request for ${startupName}`;
}

export function coFounderAcceptedEmail({
  requesterName,
  founderName,
  startupName,
  threadUrl,
}: {
  requesterName: string;
  founderName: string;
  startupName: string;
  threadUrl: string;
}): string {
  const inner = `
    <p style="margin:0 0 8px;font-size:14px;color:#52525b;">Hi ${esc(requesterName)},</p>
    <p style="margin:0 0 16px;font-size:17px;font-weight:600;color:#18181b;line-height:1.4;">
      <strong>${esc(founderName)}</strong> accepted your co-founder request for <strong>${esc(startupName)}</strong>.
    </p>
    <p style="margin:0 0 24px;font-size:15px;color:#3f3f46;line-height:1.5;">
      You&apos;re connected — open the thread to plan what to build together.
    </p>
    <a href="${esc(threadUrl)}" style="display:inline-block;background:#3b82f6;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 28px;border-radius:12px;">
      Open co-founder chat
    </a>
  `;
  return wrap(inner);
}

/** Subject: "[vcName] from [vcFirm] matched with your pitch" */
export function vcMatchEmail({
  founderName,
  startupName,
  vcName,
  vcFirm,
  messagesUrl,
}: {
  founderName: string;
  startupName: string;
  vcName: string;
  vcFirm: string;
  messagesUrl: string;
}): string {
  const inner = `
    <p style="margin:0 0 8px;font-size:14px;color:#52525b;">Hi ${esc(founderName)},</p>
    <p style="margin:0 0 16px;font-size:17px;font-weight:600;color:#18181b;line-height:1.4;">
      Great news — <strong>${esc(vcName)}</strong> from <strong>${esc(vcFirm)}</strong> has matched with your pitch <strong>${esc(startupName)}</strong>.
    </p>
    <p style="margin:0 0 24px;font-size:15px;color:#3f3f46;line-height:1.5;">
      Open messaging to keep the conversation going.
    </p>
    <a href="${esc(messagesUrl)}" style="display:inline-block;background:#3b82f6;color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:14px 28px;border-radius:12px;">
      Go to messages
    </a>
  `;
  return wrap(inner);
}

export function vcMatchSubject(vcName: string, vcFirm: string): string {
  return `${vcName} from ${vcFirm} matched with your pitch`;
}
