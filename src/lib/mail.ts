import "server-only";
import { Resend } from "resend";
import { BRAND } from "@omelora/sunrise/brand";

const FROM = `${BRAND.name} <team@omelora.org>`;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type Mail = { to: string; subject: string; heading: string; body: string[]; code?: string; action?: { label: string; url: string }; footer?: string };

function html(m: Mail) {
  const p = (text: string) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#262626">${esc(text)}</p>`;
  return `<!doctype html><html lang="en"><body style="margin:0;background:#ffffff;font-family:Inter,Helvetica,Arial,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px"><tr><td>
<img src="${BRAND.logoUrl}" alt="${esc(BRAND.name)}" width="40" height="40" style="display:block;border-radius:9px;margin-bottom:28px">
<h1 style="margin:0 0 16px;font-size:26px;line-height:1.2;letter-spacing:-.6px;font-weight:600;color:#111111">${esc(m.heading)}</h1>
${m.body.map(p).join("\n")}
${m.code ? `<p style="margin:8px 0 28px;padding:22px 12px;background:#eaf5ff;border-radius:14px;text-align:center;font-family:Menlo,Consolas,monospace;font-size:38px;line-height:1.2;font-weight:700;letter-spacing:3px;white-space:nowrap;color:#111111;-webkit-user-select:all;user-select:all">${m.code}</p>` : ""}
${m.action ? `<p style="margin:8px 0 28px"><a href="${esc(m.action.url)}" style="display:inline-block;background:#0094ff;color:#ffffff;text-decoration:none;font-size:16px;font-weight:600;padding:15px 26px;border-radius:999px">${esc(m.action.label)}</a></p>` : ""}
<p style="margin:0;padding-top:20px;border-top:1px solid #e8e8e5;font-size:14px;line-height:1.6;color:#555555">${esc(m.footer ?? `If you have any questions, reply to this email or contact ${BRAND.email}.`)}</p>
</td></tr></table></td></tr></table></body></html>`;
}
const text = (m: Mail) => [m.heading, ...m.body, m.code, m.action && `${m.action.label}: ${m.action.url}`, m.footer].filter(Boolean).join("\n\n");

/** Club emails. In the sandbox they go to a local inbox instead of a person. */
export async function sendMail(mail: Mail) {
  if (process.env.SANDBOX_MAIL_URL && process.env.NODE_ENV !== "production") {
    await fetch(process.env.SANDBOX_MAIL_URL, { method: "POST", body: JSON.stringify({ from: FROM, to: mail.to, subject: mail.subject, html: html(mail), text: text(mail) }) });
    return;
  }
  if (!process.env.RESEND_API_KEY) throw new Error("Email isn't set up: RESEND_API_KEY is missing");
  const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({ from: FROM, to: mail.to, replyTo: BRAND.email, subject: mail.subject, html: html(mail), text: text(mail) });
  if (error) throw new Error(`Email failed: ${error.message}`);
}

/** For news that shouldn't stop the change it's about. */
export async function trySendMail(mail: Mail) {
  try { await sendMail(mail); } catch (error) { console.error("[mail]", mail.subject, error); }
}

/** Something is waiting for staff. Goes to CLUB_ADMIN_EMAILS. */
export async function tellStaff(mail: Omit<Mail, "to">) {
  const staff = (process.env.CLUB_ADMIN_EMAILS || "").split(",").map((e) => e.trim()).filter(Boolean);
  await Promise.all(staff.map((to) => trySendMail({ ...mail, to })));
}
