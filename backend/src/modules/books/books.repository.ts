import { postgres } from '../../infrastructure/database/postgres';
import type { BookInput, BookRecord } from './books.types';

// Nama field API -> kolom database. Daftar ini juga menjadi whitelist untuk UPDATE.
const COLUMNS: Record<keyof BookInput, string> = {
  rfidUid: 'rfid_uid',
  title: 'title',
  author: 'author',
  isbn: 'isbn',
  coverImageUrl: 'cover_image_url',
  description: 'description',
  subjects: 'subjects',
  publisher: 'publisher',
  publishYear: 'publish_year',
  language: 'language',
  pageCount: 'page_count',
  shelfLocation: 'shelf_location',
};

const SELECT = `
  SELECT b.id, b.rfid_uid, b.title, b.author, b.isbn, b.cover_image_url, b.description,
         b.subjects, b.publisher, b.publish_year, b.language, b.page_count, b.shelf_location,
         b.created_at, b.updated_at,
         EXISTS (SELECT 1 FROM loan_items li
                  WHERE li.book_id = b.id AND li.returned_at IS NULL) AS is_borrowed,
         EXISTS (SELECT 1 FROM book_embeddings e
                  WHERE e.book_id = b.id AND e.kind = 'text') AS indexed
    FROM books b`;

function toRecord(row: any): BookRecord {
  return {
    id: row.id,
    rfidUid: row.rfid_uid,
    title: row.title,
    author: row.author,
    isbn: row.isbn,
    coverImageUrl: row.cover_image_url,
    description: row.description,
    subjects: row.subjects,
    publisher: row.publisher,
    publishYear: row.publish_year,
    language: row.language,
    pageCount: row.page_count,
    shelfLocation: row.shelf_location,
    isBorrowed: row.is_borrowed,
    indexed: row.indexed,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export const booksRepository = {
  async insert(input: BookInput): Promise<string> {
    const entries = Object.entries(input) as [keyof BookInput, unknown][];
    const { rows } = await postgres.query(
      `INSERT INTO books (${entries.map(([key]) => COLUMNS[key]).join(', ')})
       VALUES (${entries.map((_, i) => `$${i + 1}`).join(', ')})
       RETURNING id`,
      entries.map(([, value]) => value),
    );

    return rows[0].id;
  },

  async update(id: string, input: BookInput): Promise<boolean> {
    const entries = Object.entries(input) as [keyof BookInput, unknown][];
    const { rowCount } = await postgres.query(
      `UPDATE books SET ${entries.map(([key], i) => `${COLUMNS[key]} = $${i + 2}`).join(', ')},
              updated_at = now()
        WHERE id = $1`,
      [id, ...entries.map(([, value]) => value)],
    );

    return (rowCount ?? 0) > 0;
  },

  async delete(id: string): Promise<boolean> {
    const { rowCount } = await postgres.query(`DELETE FROM books WHERE id = $1`, [id]);
    return (rowCount ?? 0) > 0;
  },

  async findById(id: string): Promise<BookRecord | undefined> {
    const { rows } = await postgres.query(`${SELECT} WHERE b.id = $1`, [id]);
    return rows[0] ? toRecord(rows[0]) : undefined;
  },

  async list(options: { q?: string; limit: number; offset: number }) {
    const where = options.q ? `WHERE b.title ILIKE $1 OR b.author ILIKE $1 OR b.isbn = $2` : '';
    const filterParams = options.q ? [`%${options.q.replace(/[%_\\]/g, '\\$&')}%`, options.q] : [];

    const [{ rows }, count] = await Promise.all([
      postgres.query(
        `${SELECT} ${where} ORDER BY b.created_at DESC, b.id
         LIMIT $${filterParams.length + 1} OFFSET $${filterParams.length + 2}`,
        [...filterParams, options.limit, options.offset],
      ),
      postgres.query(`SELECT count(*)::int AS n FROM books b ${where}`, filterParams),
    ]);

    return { items: rows.map(toRecord), total: count.rows[0].n as number };
  },
};
