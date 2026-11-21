export interface BookRecord {
  id: string;
  rfidUid: string;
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
  shelfLocation: string | null;
  isBorrowed: boolean;
  // true bila embedding pencarian chatbot sudah dibuat untuk buku ini.
  indexed: boolean;
  createdAt: string;
  updatedAt: string;
}

// Field yang boleh dikirim saat menambah/mengubah buku (nama sesuai API).
export interface BookInput {
  rfidUid?: string;
  title?: string;
  author?: string;
  isbn?: string;
  coverImageUrl?: string;
  description?: string | null;
  subjects?: string | null;
  publisher?: string | null;
  publishYear?: number | null;
  language?: string | null;
  pageCount?: number | null;
  shelfLocation?: string | null;
}
