import sharp from 'sharp';
import { AppError } from '../../shared/exceptions/AppError';

export type Cv = typeof import('@techstark/opencv-js');
export type Mat = import('@techstark/opencv-js').Mat;

let cvPromise: Promise<Cv> | undefined;

// opencv-js (WASM) diekspor sebagai thenable yang resolve ke objek `cv` setelah runtime siap.
export function loadCv(): Promise<Cv> {
  cvPromise ??= Promise.resolve(require('@techstark/opencv-js') as PromiseLike<Cv>);
  return cvPromise;
}

// Objek OpenCV hidup di heap WASM dan tidak di-GC; semua harus di-delete manual.
export class Scope {
  private items: { delete(): void }[] = [];

  track<T extends { delete(): void }>(item: T): T {
    this.items.push(item);
    return item;
  }

  release(): void {
    for (const item of this.items.reverse()) {
      try {
        item.delete();
      } catch {
        // sudah dibebaskan
      }
    }
    this.items = [];
  }
}

// Decode ke Mat RGBA (EXIF diterapkan), diperkecil agar sisi terpanjang <= maxSide.
export async function decodeImage(
  cv: Cv,
  scope: Scope,
  data: Buffer,
  maxSide: number,
): Promise<Mat> {
  try {
    const { data: raw, info } = await sharp(data)
      .rotate()
      .resize({ width: maxSide, height: maxSide, fit: 'inside', withoutEnlargement: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const mat = scope.track(new cv.Mat(info.height, info.width, cv.CV_8UC4));
    mat.data.set(raw);
    return mat;
  } catch (error) {
    throw new AppError('File gambar rusak atau tidak didukung', {
      statusCode: 400,
      code: 'INVALID_PHOTO',
    });
  }
}

export function toGray(cv: Cv, scope: Scope, rgba: Mat): Mat {
  const gray = scope.track(new cv.Mat());
  cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
  return gray;
}

export function encodeJpeg(rgba: Mat, quality = 85): Promise<Buffer> {
  // Buffer.from(typedArray) menyalin isi, jadi aman walau heap WASM tumbuh.
  return sharp(Buffer.from(rgba.data), {
    raw: { width: rgba.cols, height: rgba.rows, channels: 4 },
  })
    .jpeg({ quality })
    .toBuffer();
}
