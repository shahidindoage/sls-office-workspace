import nodemailer, { type Transporter } from "nodemailer";
import { env } from "../config/env.js";
import { logger } from "./logger.js";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface MailResult {
  queued: boolean;
  error?: string;
}

/** SMTP is optional: until host, user, password and sender are set, mail is logged and not sent. */
export const isMailConfigured = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.MAIL_FROM);

let transport: Transporter | null = null;

function getTransport(): Transporter {
  if (!transport) {
    const port = env.SMTP_PORT ?? 587;
    transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      // Nodemailer's defaults (2 min to connect, 10 min of silence) would tie up a worker when SMTP is down
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
  }
  return transport;
}

/** Sends through SMTP when it is configured, otherwise only logs. Never throws. */
export async function sendMail(message: MailMessage): Promise<MailResult> {
  if (!isMailConfigured) {
    logger.info({ to: message.to, subject: message.subject }, "[mailer] SMTP not configured: email logged, not sent");
    return { queued: false };
  }

  try {
    await getTransport().sendMail({
      from: env.MAIL_FROM,
      to: message.to,
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
    });
    return { queued: true };
  } catch (error) {
    logger.warn({ err: error, to: message.to }, "[mailer] send failed");
    return { queued: false, error: error instanceof Error ? error.message : "Sending failed" };
  }
}
