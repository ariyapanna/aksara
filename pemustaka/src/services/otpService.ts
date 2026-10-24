const MOCK_OTP = '123456';

function delay<T>(value: T, ms: number): Promise<T> {
  return new Promise(resolve => setTimeout(() => resolve(value), ms));
}

// TODO: ganti dengan call API pengiriman OTP ke email mahasiswa (belum ada di backend)
export async function sendOtp(_nim: string): Promise<void> {
  return delay(undefined, 600);
}

// TODO: ganti dengan call API verifikasi OTP (belum ada di backend)
export async function verifyOtp(_nim: string, otp: string): Promise<boolean> {
  return delay(otp === MOCK_OTP, 600);
}
