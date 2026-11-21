import { API_URL } from '../config/api';
import { SYSTEM_ERROR_MESSAGE } from '../utils/format';

// fetch di React Native tidak punya timeout bawaan: request yang tersangkut
// (Wi-Fi putus, koneksi keep-alive mati) akan menunggu selamanya.
const DEFAULT_TIMEOUT_MS = 8_000;

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

// Gagal karena jaringan/timeout (bukan ditolak server); aman dicoba ulang untuk request GET.
export function isConnectionError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 0;
}

export async function request<T>(
  path: string,
  init?: RequestInit,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(`${API_URL}${path}`, { ...init, signal: controller.signal });
    const body = await response.json().catch(() => null);

    if (!response.ok) {
      throw new ApiError(
        body?.error?.message ?? 'Terjadi kesalahan pada server',
        body?.error?.code ?? 'UNKNOWN_ERROR',
        response.status,
      );
    }

    return body as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;

    throw timedOut
      ? new ApiError('Server tidak merespons', 'TIMEOUT', 0)
      : new ApiError('Tidak dapat terhubung ke server', 'NETWORK_ERROR', 0);
  } finally {
    clearTimeout(timer);
  }
}

export function postJson<T>(
  path: string,
  payload: unknown,
  timeoutMs?: number,
): Promise<T> {
  return request<T>(
    path,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    timeoutMs,
  );
}

// Pesan untuk transaksi pinjam/kembali yang gagal. Penolakan yang disengaja server (buku tidak
// cocok dengan tag, kuota habis, kamera tidak merespons, dst.) membawa pesan yang menjelaskan
// penyebabnya, jadi ditampilkan apa adanya. Pesan generik hanya untuk error yang tak terduga.
export function transactionErrorMessage(error: unknown): string {
  if (
    error instanceof ApiError &&
    error.code !== 'INTERNAL_SERVER_ERROR' &&
    error.code !== 'UNKNOWN_ERROR'
  ) {
    return error.message;
  }

  return SYSTEM_ERROR_MESSAGE;
}

// Pesan yang aman ditampilkan ke pengguna untuk error apa pun.
export function errorMessageOf(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Terjadi kesalahan tak terduga';
}
