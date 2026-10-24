import type { PoolClient } from 'pg';
import { postgres } from '../../infrastructure/database/postgres';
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
  };
}

const LOANED_BOOK_COLUMNS = `
  li.id AS loan_item_id, li.book_id, l.id AS loan_id, l.loaned_at, l.due_at,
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
