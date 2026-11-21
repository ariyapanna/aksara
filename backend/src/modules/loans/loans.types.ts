import type { ConditionResult } from '../vision/vision.types';

export interface LoanedBook {
  loanItemId: string;
  bookId: string;
  loanId: string;
  uid: string;
  title: string;
  author: string;
  isbn: string;
  coverUrl: string;
  loanedAt: string;
  dueAt: string;
  overdue: boolean;
  // Foto saat peminjaman (pembanding kondisi) dan jumlah buku pada transaksi itu.
  loanPhotoPath: string | null;
  loanBookCount: number;
}

// Status pinjaman mahasiswa; dipakai saat QR di-scan.
export interface LoanStatus {
  activeLoans: LoanedBook[];
  activeCount: number;
  maxLoans: number;
  remainingQuota: number;
  canBorrow: boolean;
}

export interface LoanResult {
  loanId: string;
  nim: string;
  loanedAt: string;
  dueAt: string;
  photoPath: string | null;
  books: { bookId: string; uid: string; title: string; author: string }[];
}

export interface ReturnResult {
  returnId: string;
  returnedAt: string;
  photoPath: string | null;
  books: LoanedBook[];
  // Perbandingan kondisi tiap buku dengan foto saat dipinjam (kosong bila verifikasi dimatikan).
  conditionChecks: ConditionResult[];
  // true bila ada buku dengan perbedaan visual yang perlu dicek pustakawan.
  needsReview: boolean;
}

export interface ReturnCheckItem extends LoanedBook {
  detected: boolean;
}
