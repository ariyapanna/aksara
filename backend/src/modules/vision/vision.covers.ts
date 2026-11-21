import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env';
import { AppError } from '../../shared/exceptions/AppError';

const FETCH_TIMEOUT_MS = 8_000;
const MAX_COVER_BYTES = 5 * 1024 * 1024;

function unavailable(detail: string): AppError {
  return new AppError(`Sampul buku tidak dapat dimuat untuk verifikasi (${detail})`, {
    statusCode: 503,
    code: 'VISION_UNAVAILABLE',
  });
}

// Sampul referensi diambil dari books.cover_image_url dan di-cache di disk agar
// peminjaman berikutnya tidak bergantung pada server sampul.
export async function getCoverImage(url: string): Promise<Buffer> {
  const file = path.join(env.coverCacheDir, createHash('sha1').update(url).digest('hex'));

  try {
    return await readFile(file);
  } catch {
    // belum ada di cache
  }

  let data: Buffer;

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
    if (!response.ok) throw unavailable(`HTTP ${response.status}`);

    data = Buffer.from(await response.arrayBuffer());
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw unavailable('gagal mengunduh');
  }

  if (data.length === 0 || data.length > MAX_COVER_BYTES) throw unavailable('ukuran tidak valid');

  await mkdir(env.coverCacheDir, { recursive: true });
  await writeFile(file, data);
  return data;
}
