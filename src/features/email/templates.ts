import type { EmailMessage } from "./types";

export type EmailKind = "activation" | "invitation-reminder" | "password-reset" | "password-changed" | "email-verification" | "security-notice";
function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]!);
}

export function renderSchoolEmail(input: { kind: EmailKind; to: string; name: string; school: string; loginId: string; actionUrl?: string; expiresMinutes?: number }): EmailMessage {
  const content: Record<EmailKind, { subject: string; message: string; button?: string }> = {
    activation: { subject: "Activate your SchoolBrain AI account", message: "Your school has invited you to set up your account.", button: "Activate account" },
    "invitation-reminder": { subject: "Your SchoolBrain AI invitation", message: "Your school has sent a new invitation to set up your account.", button: "Activate account" },
    "password-reset": { subject: "Reset your SchoolBrain AI password", message: "A password reset was requested for your school account.", button: "Reset password" },
    "password-changed": { subject: "Your SchoolBrain AI password changed", message: "Your school account password was changed." },
    "email-verification": { subject: "Verify your SchoolBrain AI email", message: "Confirm this email address for your school account.", button: "Verify email" },
    "security-notice": { subject: "SchoolBrain AI security notice", message: "There was a security update to your school account." },
  };
  const selected = content[input.kind];
  if (selected.button && !input.actionUrl) throw new Error("An action URL is required.");
  if (input.actionUrl) {
    const url = new URL(input.actionUrl);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) throw new Error("An HTTPS action URL is required.");
  }
  const expiry = input.expiresMinutes ? `This link expires in ${input.expiresMinutes} minutes.` : "";
  const notice = "If you did not expect this message, contact your school administrator. Do not share this link.";
  const text = `Hello ${input.name},\n\n${selected.message}\nSchool: ${input.school}\nSchool ID: ${input.loginId}\n${input.actionUrl ? `\n${selected.button}: ${input.actionUrl}\n` : ""}${expiry}\n\n${notice}\n\nSchoolBrain AI`;
  const html = `<div style="font-family:Arial,sans-serif;color:#0f172a;line-height:1.6;max-width:600px"><h1 style="color:#4f46e5">SchoolBrain AI</h1><p>Hello ${escapeHtml(input.name)},</p><p>${escapeHtml(selected.message)}</p><p><strong>School:</strong> ${escapeHtml(input.school)}<br><strong>School ID:</strong> ${escapeHtml(input.loginId)}</p>${input.actionUrl ? `<p><a href="${escapeHtml(input.actionUrl)}" style="display:inline-block;background:#4f46e5;color:white;padding:12px 18px;border-radius:8px;text-decoration:none">${escapeHtml(selected.button!)}</a></p>` : ""}<p>${escapeHtml(expiry)}</p><p style="color:#64748b">${escapeHtml(notice)}</p></div>`;
  return { to: input.to, subject: selected.subject, text, html };
}
