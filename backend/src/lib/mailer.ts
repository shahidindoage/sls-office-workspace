import { logger } from "./logger.js";

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Mailer stub for Phase 0. Nodemailer + Gmail SMTP is wired in Module 1.6 (Notifications).
 * For now, messages are logged so callers can be built without sending real email.
 */
export async function sendMail(message: MailMessage): Promise<{ queued: boolean }> {
  logger.info({ to: message.to, subject: message.subject }, "[mailer:stub] email not sent");
  return { queued: false };
}
