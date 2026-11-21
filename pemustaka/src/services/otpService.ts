import { postJson } from './apiClient';

export interface OtpSent {
  // Email tujuan yang sudah di-mask oleh server.
  email: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
}

// Pengiriman email lewat SMTP bisa lebih lama dari timeout bawaan (8 detik).
const SEND_TIMEOUT_MS = 20_000;

// Meminta backend mengirim kode OTP ke email mahasiswa.
export function sendOtp(nim: string): Promise<OtpSent> {
  return postJson<OtpSent>('/otp/send', { nim }, SEND_TIMEOUT_MS);
}

// Mengembalikan token bukti verifikasi yang wajib dikirim saat POST /loans.
// Kode salah/kedaluwarsa dilempar sebagai ApiError dengan pesan dari server.
export async function verifyOtp(nim: string, code: string): Promise<string> {
  const { otpToken } = await postJson<{ otpToken: string }>('/otp/verify', { nim, code });
  return otpToken;
}
