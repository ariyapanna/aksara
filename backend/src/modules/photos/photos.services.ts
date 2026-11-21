import { randomUUID } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../../config/env';
import { postgres } from '../../infrastructure/database/postgres';
import { AppError } from '../../shared/exceptions/AppError';

// Path publik tempat foto disajikan (lihat express.static di app.ts).
export const PHOTO_PATH_PREFIX = '/uploads';

const PHOTO_PATH_PATTERN = /^\/uploads\/[0-9a-f-]{36}\.(jpg|png|webp)$/;

// Deteksi tipe dari magic bytes, bukan dari header yang dikirim client.
function detectExtension(data: Buffer): 'jpg' | 'png' | 'webp' | undefined {
  if (data.length > 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return 'jpg';
  if (data.length > 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (data.length > 12 && data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP') return 'webp';
  return undefined;
}

class PhotosService {
  // Menyimpan gambar ke folder uploads dan mengembalikan path-nya.
  // `captured` menandai foto yang diambil kamera Raspberry Pi lewat /captures; hanya foto
  // seperti itu yang dipercaya sebagai bukti pinjam/kembali (POST /photos terbuka untuk siapa pun).
  async save(data: Buffer, options: { captured?: boolean } = {}): Promise<{ photoPath: string }> {
    const extension = detectExtension(data);

    if (!extension) {
      throw new AppError('File harus berupa gambar JPEG, PNG, atau WebP', {
        statusCode: 415,
        code: 'UNSUPPORTED_IMAGE',
      });
    }

    const fileName = `${randomUUID()}.${extension}`;

    await mkdir(env.uploadDir, { recursive: true });
    await writeFile(path.join(env.uploadDir, fileName), data);

    const photoPath = `${PHOTO_PATH_PREFIX}/${fileName}`;

    if (options.captured) {
      await postgres.query(`INSERT INTO captured_photos (photo_path) VALUES ($1)`, [photoPath]);
    }

    return { photoPath };
  }

  async assertCaptured(photoPath: string): Promise<void> {
    const { rowCount } = await postgres.query(
      `SELECT 1 FROM captured_photos WHERE photo_path = $1`,
      [photoPath],
    );

    if (!rowCount) {
      throw new AppError('Foto harus diambil lewat kamera perangkat (POST /captures)', {
        statusCode: 400,
        code: 'PHOTO_NOT_FROM_CAMERA',
      });
    }
  }

  async read(photoPath: string): Promise<Buffer> {
    await this.assertExists(photoPath);
    return readFile(path.join(env.uploadDir, path.basename(photoPath)));
  }

  // Memastikan path berasal dari upload kita dan filenya memang ada.
  async assertExists(photoPath: string): Promise<void> {
    const valid =
      PHOTO_PATH_PATTERN.test(photoPath) &&
      (await access(path.join(env.uploadDir, path.basename(photoPath))).then(() => true, () => false));

    if (!valid) {
      throw new AppError('photoPath tidak valid atau foto belum diunggah', {
        statusCode: 400,
        code: 'INVALID_PHOTO',
      });
    }
  }
}

export const photosService = new PhotosService();
