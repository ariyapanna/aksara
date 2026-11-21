import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { PoolClient } from 'pg';
import {
  OTP_LENGTH,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_SENDS_PER_HOUR,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_TOKEN_TTL_SECONDS,
  OTP_TTL_SECONDS,
} from '../../config/constants';
import { withTransaction } from '../../infrastructure/database/postgres';
import { sendMail } from '../../infrastructure/mail/mailer';
import { AppError } from '../../shared/exceptions/AppError';
import { studentsService } from '../students/students.services';
import { otpRepository } from './otp.repository';

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

// Hash terikat ke id tantangan, jadi kode yang sama tidak menghasilkan hash yang sama.
const hashCode = (id: string, code: string) => sha256(`${id}:${code}`);

const safeEqual = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};

function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  if (local.length <= 3) return `${local[0] ?? ''}***@${domain}`;
  return `${local.slice(0, 3)}***${local.slice(-2)}@${domain}`;
}

function tooMany(message: string, code: string, retryAfterSeconds?: number): AppError {
  return new AppError(message, {
    statusCode: 429,
    code,
    details: retryAfterSeconds === undefined ? undefined : { retryAfterSeconds },
  });
}

type VerifyOutcome =
  | { ok: true; token: string }
  | { ok: false; error: AppError };

class OtpService {
  // Mengirim kode 6 digit ke email mahasiswa.
  async send(nim: string): Promise<{
    email: string;
    expiresInSeconds: number;
    resendAfterSeconds: number;
  }> {
    const student = await studentsService.getByNim(nim);

    const id = randomUUID();
    const code = randomInt(0, 10 ** OTP_LENGTH).toString().padStart(OTP_LENGTH, '0');

    await withTransaction(async db => {
      await otpRepository.lockStudent(student.id, db);
      const { lastSentAt, sentLastHour } = await otpRepository.sendStats(student.id, db);

      if (lastSentAt) {
        const waited = (Date.now() - lastSentAt.getTime()) / 1000;
        if (waited < OTP_RESEND_COOLDOWN_SECONDS) {
          const wait = Math.ceil(OTP_RESEND_COOLDOWN_SECONDS - waited);
          throw tooMany(`Tunggu ${wait} detik sebelum meminta kode baru`, 'OTP_COOLDOWN', wait);
        }
      }

      if (sentLastHour >= OTP_MAX_SENDS_PER_HOUR) {
        throw tooMany(
          'Terlalu banyak permintaan kode. Coba lagi dalam satu jam atau hubungi pustakawan.',
          'OTP_RATE_LIMITED',
        );
      }

      await otpRepository.create(
        id,
        student.id,
        hashCode(id, code),
        new Date(Date.now() + OTP_TTL_SECONDS * 1000),
        db,
      );
    });

    try {
      await sendMail({
        to: student.email,
        subject: `Kode OTP Aksara: ${code}`,
        text:
          `Halo ${student.name},\n\n` +
          `Kode OTP peminjaman buku Anda: ${code}\n` +
          `Berlaku ${OTP_TTL_SECONDS / 60} menit. Jangan bagikan kode ini kepada siapa pun.\n\n` +
          `Jika Anda tidak sedang meminjam buku, abaikan email ini.`,
        html:
          `<p>Halo ${escapeHtml(student.name)},</p>` +
          `<p>Kode OTP peminjaman buku Anda:</p>` +
          `<p style="font-size:28px;font-weight:bold;letter-spacing:6px">${code}</p>` +
          `<p>Berlaku ${OTP_TTL_SECONDS / 60} menit. Jangan bagikan kode ini kepada siapa pun.</p>` +
          `<p>Jika Anda tidak sedang meminjam buku, abaikan email ini.</p>`,
      });
    } catch (error) {
      console.error('[OTP] Gagal mengirim email:', error);
      // Kode yang tidak pernah sampai tidak boleh menghabiskan jatah kirim ulang.
      await otpRepository.delete(id);
      throw new AppError('Kode OTP gagal dikirim ke email. Coba lagi sebentar.', {
        statusCode: 502,
        code: 'OTP_SEND_FAILED',
      });
    }

    return {
      email: maskEmail(student.email),
      expiresInSeconds: OTP_TTL_SECONDS,
      resendAfterSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    };
  }

  // Memeriksa kode; bila benar mengembalikan token bukti verifikasi untuk POST /loans.
  async verify(nim: string, code: string): Promise<{ otpToken: string; expiresInSeconds: number }> {
    const student = await studentsService.getByNim(nim);

    // Kegagalan dikembalikan sebagai hasil (bukan dilempar) supaya penambahan hitungan
    // salah input tetap di-commit; melempar di dalam transaksi akan membatalkannya.
    const outcome = await withTransaction(async (db: PoolClient): Promise<VerifyOutcome> => {
      const challenge = await otpRepository.lockLatestPending(student.id, db);

      if (!challenge) {
        return {
          ok: false,
          error: new AppError('Belum ada kode OTP. Silakan minta kode baru.', {
            statusCode: 400,
            code: 'OTP_NOT_FOUND',
          }),
        };
      }

      if (challenge.expiresAt.getTime() < Date.now()) {
        return {
          ok: false,
          error: new AppError('Kode OTP sudah kedaluwarsa. Silakan minta kode baru.', {
            statusCode: 400,
            code: 'OTP_EXPIRED',
          }),
        };
      }

      if (challenge.attempts >= OTP_MAX_ATTEMPTS) {
        return {
          ok: false,
          error: tooMany('Terlalu banyak salah memasukkan kode. Silakan minta kode baru.', 'OTP_TOO_MANY_ATTEMPTS'),
        };
      }

      if (!safeEqual(hashCode(challenge.id, code), challenge.codeHash)) {
        await otpRepository.recordFailedAttempt(challenge.id, db);
        const remaining = OTP_MAX_ATTEMPTS - challenge.attempts - 1;

        return {
          ok: false,
          error: new AppError(
            remaining > 0
              ? `Kode OTP salah. Sisa percobaan: ${remaining}.`
              : 'Kode OTP salah. Percobaan habis, silakan minta kode baru.',
            { statusCode: 400, code: 'OTP_INVALID', details: { remainingAttempts: remaining } },
          ),
        };
      }

      const token = randomBytes(32).toString('hex');
      await otpRepository.markVerified(
        challenge.id,
        sha256(token),
        new Date(Date.now() + OTP_TOKEN_TTL_SECONDS * 1000),
        db,
      );

      return { ok: true, token };
    });

    if (!outcome.ok) throw outcome.error;

    return { otpToken: outcome.token, expiresInSeconds: OTP_TOKEN_TTL_SECONDS };
  }

  // Dipakai peminjaman di dalam transaksinya: token sekali pakai milik mahasiswa itu.
  async consumeToken(token: string, studentId: string, db: PoolClient): Promise<void> {
    if (!(await otpRepository.consumeToken(sha256(token), studentId, db))) {
      throw new AppError(
        'Verifikasi OTP tidak valid atau sudah kedaluwarsa. Silakan ulangi verifikasi.',
        { statusCode: 401, code: 'OTP_TOKEN_INVALID' },
      );
    }
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

export const otpService = new OtpService();
