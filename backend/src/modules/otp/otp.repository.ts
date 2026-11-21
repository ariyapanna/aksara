import type { PoolClient } from 'pg';
import { postgres } from '../../infrastructure/database/postgres';

type Db = Pick<PoolClient, 'query'>;

export interface OtpChallenge {
  id: string;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
}

export const otpRepository = {
  // Menserialkan permintaan OTP untuk mahasiswa yang sama (cooldown tidak bisa dilewati
  // dengan request bersamaan). Kunci dilepas otomatis saat transaksi selesai.
  async lockStudent(studentId: string, db: Db): Promise<void> {
    await db.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`otp:${studentId}`]);
  },

  async sendStats(
    studentId: string,
    db: Db,
  ): Promise<{ lastSentAt: Date | null; sentLastHour: number }> {
    const { rows } = await db.query(
      `SELECT max(created_at) AS last_sent_at,
              count(*) FILTER (WHERE created_at > now() - interval '1 hour')::int AS sent_last_hour
       FROM otp_challenges WHERE student_id = $1`,
      [studentId],
    );

    return { lastSentAt: rows[0].last_sent_at, sentLastHour: rows[0].sent_last_hour };
  },

  async create(
    id: string,
    studentId: string,
    codeHash: string,
    expiresAt: Date,
    db: Db = postgres,
  ): Promise<void> {
    await db.query(
      `INSERT INTO otp_challenges (id, student_id, code_hash, expires_at) VALUES ($1, $2, $3, $4)`,
      [id, studentId, codeHash, expiresAt],
    );
  },

  async delete(id: string): Promise<void> {
    await postgres.query(`DELETE FROM otp_challenges WHERE id = $1`, [id]);
  },

  // OTP terbaru yang belum terverifikasi, dikunci agar percobaan bersamaan tidak
  // melewati batas salah input.
  async lockLatestPending(studentId: string, db: Db): Promise<OtpChallenge | undefined> {
    const { rows } = await db.query(
      `SELECT id, code_hash, expires_at, attempts
       FROM otp_challenges
       WHERE student_id = $1 AND verified_at IS NULL
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [studentId],
    );

    const row = rows[0];
    if (!row) return undefined;

    return {
      id: row.id,
      codeHash: row.code_hash,
      expiresAt: row.expires_at,
      attempts: row.attempts,
    };
  },

  async recordFailedAttempt(id: string, db: Db): Promise<void> {
    await db.query(`UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = $1`, [id]);
  },

  async markVerified(id: string, tokenHash: string, tokenExpiresAt: Date, db: Db): Promise<void> {
    await db.query(
      `UPDATE otp_challenges
       SET verified_at = now(), token_hash = $2, token_expires_at = $3
       WHERE id = $1`,
      [id, tokenHash, tokenExpiresAt],
    );
  },

  // Memakai token bukti verifikasi (sekali pakai). Dijalankan di dalam transaksi
  // peminjaman, jadi bila peminjaman gagal token tidak hangus.
  async consumeToken(tokenHash: string, studentId: string, db: Db): Promise<boolean> {
    const { rowCount } = await db.query(
      `UPDATE otp_challenges SET consumed_at = now()
       WHERE token_hash = $1 AND student_id = $2
         AND consumed_at IS NULL AND token_expires_at > now()`,
      [tokenHash, studentId],
    );

    return (rowCount ?? 0) > 0;
  },
};
