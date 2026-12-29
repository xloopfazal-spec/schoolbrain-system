import "server-only";
import nodemailer from "mail-smtp";
import { z } from "zod";
import type { EmailMessage, EmailProvider } from "./types";

type MailTransport = { sendMail(message: EmailMessage & { from: string }): Promise<{ accepted: unknown[] }> };
type TransportOptions = { auth?: {user:string;pass:string}; requireTLS?:boolean; host: string; port: number; secure: boolean; connectionTimeout: number; greetingTimeout: number; socketTimeout: number; disableFileAccess: boolean; disableUrlAccess: boolean };
type TransportFactory = (options: TransportOptions) => MailTransport;

/** The only configured adapter is a loopback Mailpit server for local development. */
export function createEmailProvider(factory: TransportFactory = (options) => nodemailer.createTransport(options)): EmailProvider {
  const external = process.env.EMAIL_PROVIDER === "smtp";
  if (!external && process.env.EMAIL_PROVIDER !== "mailpit") throw new Error("Email provider is not configured.");
  if (!external && process.env.NODE_ENV === "production") throw new Error("The Mailpit adapter is development-only.");
  const host = process.env.SMTP_HOST?.trim() || "127.0.0.1";
  if (!external && !["localhost", "127.0.0.1", "::1"].includes(host)) throw new Error("Mailpit must use a loopback address.");
  const port = Number(process.env.SMTP_PORT || "1025");
  const from = process.env.EMAIL_FROM?.trim();
  if (!Number.isInteger(port) || port < 1 || port > 65535 || !from || /[\r\n]/.test(from)) throw new Error("Mailpit sender configuration is invalid.");
  if (external && (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD || !process.env.APP_URL?.startsWith("https://"))) throw new Error("Configure authenticated SMTP and an HTTPS application origin.");
  const transport = factory({ host, port, secure: external && port === 465, ...(external ? {requireTLS:true,auth:{user:process.env.SMTP_USER!,pass:process.env.SMTP_PASSWORD!}} : {}), connectionTimeout: 5000, greetingTimeout: 5000, socketTimeout: 10000, disableFileAccess: true, disableUrlAccess: true });
  return { async send(message: EmailMessage) {
    if (!z.email().max(254).safeParse(message.to).success || /[\r\n]/.test(message.subject)) throw new Error("Email address or subject is invalid.");
    const result = await transport.sendMail({ ...message, from });
    if (!Array.isArray(result.accepted) || result.accepted.length !== 1) throw new Error("Mail server did not accept the recipient.");
  } };
}
