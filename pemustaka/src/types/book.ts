export interface Book {
  rfidTag: string;
  isbn: string;
  title: string;
  author: string;
  coverUrl?: string;
  // true bila buku sedang dipinjam orang lain (tidak boleh dipinjam lagi).
  isBorrowed?: boolean;
}
