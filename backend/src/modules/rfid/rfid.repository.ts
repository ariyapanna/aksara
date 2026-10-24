import { postgres } from '../../infrastructure/database/postgres';
import type { Book } from './rfid.types';

export const rfidRepository = {
  // Cari buku berdasarkan UID tag sekaligus status pinjamnya.
  async findBookByUid(uid: string): Promise<Book | undefined> {
    const { rows } = await postgres.query(
      `SELECT b.id,
              b.rfid_uid,
              b.title,
              b.author,
              b.isbn,
              b.cover_image_url,
              EXISTS (
                SELECT 1 FROM loan_items li
                WHERE li.book_id = b.id AND li.returned_at IS NULL
              ) AS is_borrowed
       FROM books b
       WHERE upper(b.rfid_uid) = $1`,
      [uid],
    );

    const row = rows[0];
    if (!row) return undefined;

    return {
      id: row.id,
      rfidUid: row.rfid_uid,
      title: row.title,
      author: row.author,
      isbn: row.isbn,
      coverUrl: row.cover_image_url,
      isBorrowed: row.is_borrowed,
    };
  },
};
