// Bentuk data mengikuti respons backend (lihat backend/src/modules/loans).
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
}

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
}
