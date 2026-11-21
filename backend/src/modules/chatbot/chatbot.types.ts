export type BookForIndexing = {
  id: string;
  title: string;
  author: string;
  description: string | null;
  subjects: string | null;
  publisher: string | null;
  publish_year: number | null;
  language: string | null;
  page_count: number | null;
  old_hash: string | null;
};

// Semua filter opsional. Tidak ada filter = cari di seluruh koleksi.
export type SearchFilters = {
  language?: string;
  publishYearMin?: number;
  publishYearMax?: number;
  pageCountMin?: number;
  pageCountMax?: number;
};

export type BookSearchResult = {
  id: string;
  title: string;
  author: string;
  isbn: string;
  coverImageUrl: string;
  description: string | null;
  subjects: string | null;
  publisher: string | null;
  publishYear: number | null;
  language: string | null;
  pageCount: number | null;
  // Teks persis yang di-embed; dipakai sebagai konteks untuk LLM.
  document: string;
  shelfLocation: string | null;
  // false bila buku sedang dipinjam (ada loan_items dengan returned_at NULL).
  available: boolean;
  // Cosine similarity 0..1 (makin besar makin mirip).
  similarity: number;
};

export type Intent = 'SEARCH' | 'FOLLOWUP' | 'GENERAL';

// Bentuk buku yang dikirim ke aplikasi (tanpa teks embedding internal).
export type PublicBook = Omit<BookSearchResult, 'document' | 'similarity'>;

export type ChatResult = {
  sessionId: string;
  intent: Intent;
  answer: string;
  books: PublicBook[];
};
