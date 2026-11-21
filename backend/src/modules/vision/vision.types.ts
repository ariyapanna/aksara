export interface VisionBook {
  uid: string;
  bookId: string;
  title: string;
  coverUrl: string;
  // Reader RFID yang membaca buku ini (hanya ada saat peminjaman).
  readerId?: string;
}

export interface IdentityBookResult {
  uid: string;
  bookId: string;
  title: string;
  verified: boolean;
  // Jumlah fitur sampul yang cocok secara geometris dengan crop buku di foto.
  inliers: number;
  note?: string;
}

export interface IdentityResult {
  allVerified: boolean;
  // 'positional' = tiap buku dicocokkan ke crop di posisi reader-nya; 'assignment' = pasangan terbaik.
  mode: 'positional' | 'assignment';
  // Jumlah buku yang berhasil diisolasi di foto, dibanding jumlah yang diharapkan.
  detectedBooks: number;
  expectedBooks: number;
  books: IdentityBookResult[];
}

export type ConditionStatus = 'OK' | 'DIFFERENCE_DETECTED' | 'UNAVAILABLE';

export interface ConditionResult {
  loanItemId: string;
  bookId: string;
  title: string;
  status: ConditionStatus;
  ssim: number | null;
  differenceCount: number | null;
  // Foto bukti dengan lingkaran merah di titik perbedaan (/uploads/<uuid>.jpg).
  evidencePath: string | null;
  note: string | null;
}
