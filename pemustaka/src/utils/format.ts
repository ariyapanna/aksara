// Pesan untuk kegagalan saat memproses transaksi (kamera, jaringan, server, dll).
export const SYSTEM_ERROR_MESSAGE = 'Terjadi kesalahan pada sistem. Transaksi tidak dilanjutkan.';

export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  if (local.length <= 3) return `${local[0] ?? ''}***@${domain}`;
  return `${local.slice(0, 3)}***${local.slice(-2)}@${domain}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
