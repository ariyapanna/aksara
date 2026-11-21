import type { PoolClient } from 'pg';
import { postgres } from '../../infrastructure/database/postgres';
import type { ConditionResult } from '../vision/vision.types';
import type { LoanedBook } from './loans.types';

type Db = Pick<PoolClient, 'query'>;

function toLoanedBook(row: any): LoanedBook {
  return {
    loanItemId: row.loan_item_id,
    bookId: row.book_id,
    loanId: row.loan_id,
    uid: row.rfid_uid.toUpperCase(),
    title: row.title,
    author: row.author,
    isbn: row.isbn,
    coverUrl: row.cover_image_url,
    loanedAt: row.loaned_at.toISOString(),
    dueAt: row.due_at.toISOString(),
    overdue: row.due_at < new Date(),
    loanPhotoPath: row.loan_photo_path,
    loanBookCount: row.loan_book_count,
  };
}

const LOANED_BOOK_COLUMNS = `
  li.id AS loan_item_id, li.book_id, l.id AS loan_id, l.loaned_at, l.due_at,
  l.photo_path AS loan_photo_path,
  (SELECT count(*)::int FROM loan_items n WHERE n.loan_id = l.id) AS loan_book_count,
  b.rfid_uid, b.title, b.author, b.isbn, b.cover_image_url`;

export const loansRepository = {
  // Buku yang masih dipinjam oleh anggota (belum dikembalikan).
  async findActiveByStudent(studentId: string, db: Db = postgres): Promise<LoanedBook[]> {
    const { rows } = await db.query(
      `SELECT ${LOANED_BOOK_COLUMNS}
       FROM loan_items li
       JOIN loans l ON l.id = li.loan_id
       JOIN books b ON b.id = li.book_id
       WHERE l.student_id = $1 AND li.returned_at IS NULL
       ORDER BY l.loaned_at DESC, b.title`,
      [studentId],
    );

    return rows.map(toLoanedBook);
  },

  // Mengunci baris loan_item yang masih aktif milik anggota.
  async lockActiveItems(
    studentId: string,
    loanItemIds: string[],
    db: Db,
  ): Promise<LoanedBook[]> {
    const { rows } = await db.query(
      `SELECT ${LOANED_BOOK_COLUMNS}
       FROM loan_items li
       JOIN loans l ON l.id = li.loan_id
       JOIN books b ON b.id = li.book_id
       WHERE l.student_id = $1 AND li.returned_at IS NULL AND li.id = ANY($2::uuid[])
       FOR UPDATE OF li`,
      [studentId, loanItemIds],
    );

    return rows.map(toLoanedBook);
  },

  // Data buku (tanpa kunci) untuk verifikasi visual sebelum transaksi dibuka.
  async findBooksByUid(
    uids: string[],
  ): Promise<{ id: string; rfidUid: string; title: string; coverUrl: string }[]> {
    const { rows } = await postgres.query(
      `SELECT id, rfid_uid, title, cover_image_url
       FROM books WHERE upper(rfid_uid) = ANY($1::text[])`,
      [uids],
    );

    return rows.map(row => ({
      id: row.id,
      rfidUid: row.rfid_uid.toUpperCase(),
      title: row.title,
      coverUrl: row.cover_image_url,
    }));
  },

  // Satu foto = satu transaksi; foto yang sudah jadi bukti tidak boleh dipakai lagi.
  async isPhotoUsed(photoPath: string): Promise<boolean> {
    const { rowCount } = await postgres.query(
      `SELECT 1 FROM loans WHERE photo_path = $1
       UNION ALL
       SELECT 1 FROM returns WHERE photo_path = $1`,
      [photoPath],
    );

    return (rowCount ?? 0) > 0;
  },

  async saveConditionChecks(returnId: string, checks: ConditionResult[], db: Db): Promise<void> {
    for (const check of checks) {
      await db.query(
        `INSERT INTO return_condition_checks
           (return_id, loan_item_id, status, ssim_score, difference_count, evidence_path, note)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          returnId,
          check.loanItemId,
          check.status,
          check.ssim,
          check.differenceCount,
          check.evidencePath,
          check.note,
        ],
      );
    }
  },

  async countActiveByStudent(studentId: string, db: Db): Promise<number> {
    const { rows } = await db.query(
      `SELECT count(*)::int AS total
       FROM loan_items li JOIN loans l ON l.id = li.loan_id
       WHERE l.student_id = $1 AND li.returned_at IS NULL`,
      [studentId],
    );

    return rows[0].total;
  },

  // Mengunci buku berdasarkan UID agar peminjaman bersamaan tidak saling menimpa.
  async lockBooksByUid(
    uids: string[],
    db: Db,
  ): Promise<{ id: string; rfidUid: string; title: string; author: string; isBorrowed: boolean }[]> {
    const { rows } = await db.query(
      `SELECT b.id, b.rfid_uid, b.title, b.author,
              EXISTS (
                SELECT 1 FROM loan_items li
                WHERE li.book_id = b.id AND li.returned_at IS NULL
              ) AS is_borrowed
       FROM books b
       WHERE upper(b.rfid_uid) = ANY($1::text[])
       FOR UPDATE OF b`,
      [uids],
    );

    return rows.map(row => ({
      id: row.id,
      rfidUid: row.rfid_uid.toUpperCase(),
      title: row.title,
      author: row.author,
      isBorrowed: row.is_borrowed,
    }));
  },

  async createLoan(
    studentId: string,
    dueAt: Date,
    photoPath: string | null,
    bookIds: string[],
    db: Db,
  ): Promise<{ id: string; loanedAt: Date }> {
    const { rows } = await db.query(
      `INSERT INTO loans (student_id, due_at, photo_path) VALUES ($1, $2, $3)
       RETURNING id, loaned_at`,
      [studentId, dueAt, photoPath],
    );

    await db.query(
      `INSERT INTO loan_items (loan_id, book_id)
       SELECT $1, unnest($2::uuid[])`,
      [rows[0].id, bookIds],
    );

    return { id: rows[0].id, loanedAt: rows[0].loaned_at };
  },

  async createReturn(
    studentId: string,
    photoPath: string | null,
    loanItemIds: string[],
    db: Db,
  ): Promise<{ id: string; returnedAt: Date }> {
    const { rows } = await db.query(
      `INSERT INTO returns (student_id, photo_path) VALUES ($1, $2)
       RETURNING id, returned_at`,
      [studentId, photoPath],
    );

    await db.query(
      `UPDATE loan_items SET return_id = $1, returned_at = $2 WHERE id = ANY($3::uuid[])`,
      [rows[0].id, rows[0].returned_at, loanItemIds],
    );

    return { id: rows[0].id, returnedAt: rows[0].returned_at };
  },
};
