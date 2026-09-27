import { Book } from '../types/book';
import { Member } from '../types/member';

const MOCK_MEMBER: Member = {
  id: 'MEM-00123',
  name: 'Ariya Panna',
  identityNumber: '2310101023',
  maskedContact: 'ari****nna@student.pradita.ac.id',
};

const MOCK_OTP = '123456';

function delay<T>(value: T, ms = 900): Promise<T> {
  return new Promise(resolve => setTimeout(() => resolve(value), ms));
}

// TODO: ganti dengan call API pencarian anggota berdasarkan hasil scan KTM/QR
export async function findMemberByIdentity(code: string): Promise<Member | null> {
  if (!code) return delay(null);
  return delay(MOCK_MEMBER);
}

// TODO: ganti dengan call API pengiriman kode OTP (SMS/email/WhatsApp)
export async function sendOtp(memberId: string): Promise<void> {
  return delay(undefined, 600);
}

// TODO: ganti dengan call API verifikasi kode OTP
export async function verifyOtp(memberId: string, otp: string): Promise<boolean> {
  return delay(otp === MOCK_OTP, 600);
}

export interface LoanTransaction {
  id: string;
  memberId: string;
  books: Book[];
  createdAt: string;
}

// TODO: ganti dengan call API pencatatan transaksi peminjaman
export async function createLoanTransaction(
  memberId: string,
  books: Book[]
): Promise<LoanTransaction> {
  return delay(
    {
      id: `TRX-${Date.now()}`,
      memberId,
      books,
      createdAt: new Date().toISOString(),
    },
    700
  );
}
