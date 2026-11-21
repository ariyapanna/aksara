import { isConnectionError, postJson, request } from './apiClient';
import { LoanResult, LoanStatus, ReturnResult } from '../types/loan';
import { Student } from '../types/student';

export interface StudentLookup {
  student: Student;
  loanStatus: LoanStatus;
}

// Dipanggil setelah QR di-scan: data mahasiswa + buku yang masih dipinjam + sisa kuota.
export async function lookupStudent(nim: string): Promise<StudentLookup> {
  const path = `/students/${encodeURIComponent(nim.trim())}`;

  try {
    return await request<StudentLookup>(path);
  } catch (error) {
    // GET aman diulang: koneksi keep-alive yang basi sering gagal sekali lalu normal.
    if (!isConnectionError(error)) throw error;
    return request<StudentLookup>(path);
  }
}

// Meminta Raspberry Pi memotret dengan webcam; mengembalikan path foto di backend.
// Backend menunggu Pi hingga 10 detik, jadi timeout di sini harus lebih lama.
const CAPTURE_TIMEOUT_MS = 15_000;

export function requestCapture(): Promise<{ photoPath: string }> {
  return postJson<{ photoPath: string }>('/captures', {}, CAPTURE_TIMEOUT_MS);
}

export function createLoan(
  nim: string,
  uids: string[],
  photoPath?: string,
  otpToken?: string,
): Promise<LoanResult> {
  return postJson<LoanResult>('/loans', { nim, uids, photoPath, otpToken });
}

export function createReturn(
  nim: string,
  loanItemIds: string[],
  photoPath?: string,
): Promise<ReturnResult> {
  return postJson<ReturnResult>('/returns', { nim, loanItemIds, photoPath });
}
