import nodemailer from 'nodemailer';
import { env } from '../../config/env';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

const transport = env.smtpHost
  ? nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: env.smtpUser ? { user: env.smtpUser, pass: env.smtpPass } : undefined,
      // Tanpa batas ini, SMTP yang macet membuat request peminjaman ikut menggantung.
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 15_000,
    })
  : null;

if (!transport) {
  console.warn(
    '[MAIL] SMTP_HOST belum diatur: email TIDAK dikirim, isinya (termasuk kode OTP) dicetak di log ini.',
  );
}

// Melempar error bila pengiriman gagal; pemanggil yang memutuskan dampaknya.
export async function sendMail(message: MailMessage): Promise<void> {
  if (!transport) {
    console.log(`[MAIL] (tidak dikirim) kepada ${message.to}\nSubjek: ${message.subject}\n${message.text}`);
    return;
  }

  await transport.sendMail({ from: env.mailFrom, ...message });
}
