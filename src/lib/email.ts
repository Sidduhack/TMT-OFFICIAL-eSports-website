import { getEnv } from "./db";

/**
 * Transactional email. Resend is optional — when no provider key is configured
 * the app keeps working and surfaces links through the server log / admin panel.
 */
export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const env = await getEnv();
  if (!env.RESEND_API_KEY) return { sent: false, reason: "no_email_provider" };

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.EMAIL_FROM ?? "TMT OFFICIAL <no-reply@tmtofficial.in>",
        to: [input.to],
        subject: input.subject,
        html: input.html,
      }),
    });
    if (!response.ok) return { sent: false, reason: `provider_${response.status}` };
    return { sent: true };
  } catch (error) {
    console.error("email_send_failed", error);
    return { sent: false, reason: "network_error" };
  }
}

export function emailLayout(title: string, body: string, cta?: { label: string; url: string }): string {
  return `<!doctype html><html><body style="margin:0;background:#08080a;color:#f5f5f7;font-family:Inter,Arial,sans-serif;padding:32px">
    <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#101014;border:1px solid #26262f;border-radius:16px">
      <tr><td style="padding:28px">
        <div style="font-size:12px;letter-spacing:4px;color:#f5223a;font-weight:700">TMT OFFICIAL</div>
        <h1 style="font-size:22px;margin:12px 0 16px">${title}</h1>
        <div style="font-size:14px;line-height:1.6;color:#c9ccd6">${body}</div>
        ${
          cta
            ? `<p style="margin:24px 0 0"><a href="${cta.url}" style="display:inline-block;background:#f5223a;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600">${cta.label}</a></p>`
            : ""
        }
        <p style="margin-top:28px;font-size:12px;color:#717784">My fans is my backbone.</p>
      </td></tr>
    </table>
  </body></html>`;
}
