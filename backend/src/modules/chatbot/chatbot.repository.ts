import { postgres } from '../../infrastructure/database/postgres';
import type { BookForIndexing, BookSearchResult, SearchFilters } from './chatbot.types';

const INDEXING_COLUMNS = `b.id, b.title, b.author, b.description, b.subjects, b.publisher,
       b.publish_year, b.language, b.page_count, e.content_hash AS old_hash`;

const SEARCH_COLUMNS = `b.id, b.title, b.author, b.isbn, b.cover_image_url, b.description,
       b.subjects, b.publisher, b.publish_year, b.language, b.page_count,
       b.shelf_location, e.document,
       NOT EXISTS (
         SELECT 1 FROM loan_items li
          WHERE li.book_id = b.id AND li.returned_at IS NULL
       ) AS available`;

function toSearchResult(row: any): BookSearchResult {
  return {
    id: row.id,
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
    document: row.document ?? '',
    shelfLocation: row.shelf_location,
    available: row.available,
    similarity: Number(row.similarity ?? 0),
  };
}

export const chatbotRepository = {
  async listBooksForIndexing(limit?: number): Promise<BookForIndexing[]> {
    const { rows } = await postgres.query(
      `SELECT ${INDEXING_COLUMNS}
         FROM books b
         LEFT JOIN book_embeddings e ON e.book_id = b.id AND e.kind = 'text'
        ORDER BY b.created_at
        ${limit ? 'LIMIT $1' : ''}`,
      limit ? [limit] : [],
    );

    return rows;
  },

  async getBookForIndexing(id: string): Promise<BookForIndexing | undefined> {
    const { rows } = await postgres.query(
      `SELECT ${INDEXING_COLUMNS}
         FROM books b
         LEFT JOIN book_embeddings e ON e.book_id = b.id AND e.kind = 'text'
        WHERE b.id = $1`,
      [id],
    );

    return rows[0];
  },

  async upsertTextEmbedding(
    bookId: string,
    document: string,
    contentHash: string,
    vectorLiteral: string,
  ): Promise<void> {
    await postgres.query(
      `INSERT INTO book_embeddings (book_id, kind, document, content_hash, embedding)
       VALUES ($1, 'text', $2, $3, $4::halfvec)
       ON CONFLICT (book_id, kind) DO UPDATE SET
         document = EXCLUDED.document,
         content_hash = EXCLUDED.content_hash,
         embedding = EXCLUDED.embedding,
         updated_at = now()`,
      [bookId, document, contentHash, vectorLiteral],
    );
  },

  async countIndexed(): Promise<number> {
    const { rows } = await postgres.query(
      `SELECT count(*)::int AS n FROM book_embeddings WHERE kind = 'text'`,
    );

    return rows[0].n;
  },

  // Nilai `language` yang benar-benar ada di koleksi; dipakai agar LLM memilih
  // nilai filter yang valid, bukan menebak ("Indonesian" vs "Indonesia").
  async listLanguages(): Promise<string[]> {
    const { rows } = await postgres.query(
      `SELECT DISTINCT language FROM books
        WHERE language IS NOT NULL AND language <> '' ORDER BY language`,
    );

    return rows.map(row => row.language);
  },

  // Ambil buku tertentu dengan status ketersediaan TERBARU (tanpa pencarian vektor).
  async findByIds(ids: string[]): Promise<BookSearchResult[]> {
    if (ids.length === 0) return [];

    const { rows } = await postgres.query(
      `SELECT ${SEARCH_COLUMNS}
         FROM book_embeddings e
         JOIN books b ON b.id = e.book_id
        WHERE e.kind = 'text' AND b.id = ANY($1::uuid[])`,
      [ids],
    );

    // Pertahankan urutan `ids`.
    const byId = new Map(rows.map(row => [row.id as string, toSearchResult(row)]));
    return ids.flatMap(id => byId.get(id) ?? []);
  },

  // Cari buku terdekat dengan vektor query. Filter hanya memakai kolom yang
  // diparameterisasi (tidak ada string dari user yang masuk ke SQL).
  async searchByTextEmbedding(
    vectorLiteral: string,
    filters: SearchFilters,
    limit: number,
  ): Promise<BookSearchResult[]> {
    const params: unknown[] = [vectorLiteral];
    const where: string[] = [];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replace('?', `$${params.length}`));
    };

    if (filters.language) add('lower(b.language) = lower(?)', filters.language);
    if (filters.publishYearMin !== undefined) add('b.publish_year >= ?', filters.publishYearMin);
    if (filters.publishYearMax !== undefined) add('b.publish_year <= ?', filters.publishYearMax);
    if (filters.pageCountMin !== undefined) add('b.page_count >= ?', filters.pageCountMin);
    if (filters.pageCountMax !== undefined) add('b.page_count <= ?', filters.pageCountMax);

    params.push(limit);

    const { rows } = await postgres.query(
      `SELECT ${SEARCH_COLUMNS},
              1 - (e.embedding <=> $1::halfvec) AS similarity
         FROM book_embeddings e
         JOIN books b ON b.id = e.book_id
        WHERE e.kind = 'text'
          ${where.map(clause => `AND ${clause}`).join('\n          ')}
        ORDER BY e.embedding <=> $1::halfvec
        LIMIT $${params.length}`,
      params,
    );

    return rows.map(toSearchResult);
  },
};
