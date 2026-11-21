import { VISION_CROP_MAX_SIDE } from '../../config/constants';
import { env } from '../../config/env';
import { AppError } from '../../shared/exceptions/AppError';
import { photosService } from '../photos/photos.services';
import { analysePhoto, type BookReference, type PhotoAnalysis } from './vision.analysis';
import { compareCondition } from './vision.condition';
import { getCoverImage } from './vision.covers';
import { extractFeatures } from './vision.features';
import { type Cv, decodeImage, loadCv, Scope, toGray } from './vision.opencv';
import type { ConditionResult, IdentityResult, VisionBook } from './vision.types';

export interface ReturnVisionBook extends VisionBook {
  loanItemId: string;
  loanId: string;
  // Foto saat peminjaman (null untuk pinjaman lama sebelum fitur ini ada).
  loanPhotoPath: string | null;
  // Jumlah buku pada transaksi peminjaman itu = jumlah buku di foto peminjaman.
  loanBookCount: number;
}

function unavailable(): AppError {
  return new AppError('Verifikasi buku sedang tidak dapat dilakukan. Coba lagi atau hubungi pustakawan.', {
    statusCode: 503,
    code: 'VISION_UNAVAILABLE',
  });
}

class VisionService {
  get enabled(): boolean {
    return env.visionMode === 'enforce';
  }

  // OpenCV (WASM) berjalan di thread utama dan memakan memori; satu pekerjaan pada satu waktu.
  private queue: Promise<unknown> = Promise.resolve();

  private run<T>(job: (cv: Cv, scope: Scope) => Promise<T>): Promise<T> {
    const result = this.queue.then(async () => {
      const scope = new Scope();

      try {
        return await job(await loadCv(), scope);
      } catch (error) {
        if (error instanceof AppError) throw error;
        console.error('[VISION] Gagal memproses:', error);
        throw unavailable();
      } finally {
        scope.release();
      }
    });

    this.queue = result.catch(() => undefined);
    return result;
  }

  private async references(cv: Cv, scope: Scope, books: VisionBook[]): Promise<BookReference[]> {
    return Promise.all(
      books.map(async book => {
        const cover = await getCoverImage(book.coverUrl);
        const rgba = await decodeImage(cv, scope, cover, VISION_CROP_MAX_SIDE).catch(() => {
          throw new AppError(`Sampul buku "${book.title}" tidak dapat dibaca`, {
            statusCode: 503,
            code: 'VISION_UNAVAILABLE',
          });
        });

        return {
          key: book.bookId,
          readerId: book.readerId,
          features: extractFeatures(cv, scope, toGray(cv, scope, rgba)),
        };
      }),
    );
  }

  private identityOf(books: VisionBook[], analysis: PhotoAnalysis): IdentityResult {
    const detected = analysis.crops.length;

    const results = books.map(book => {
      const placement = analysis.placements.find(item => item.key === book.bookId)!;

      return {
        uid: book.uid,
        bookId: book.bookId,
        title: book.title,
        verified: placement.verified,
        inliers: placement.inliers,
        note: placement.note,
      };
    });

    // Skor dicatat agar ambang bisa dikalibrasi dari foto nyata di lapangan.
    console.log(
      `[VISION] identitas mode=${analysis.mode} crop=${detected}/${books.length} ` +
        results.map(item => `"${item.title}"=${item.inliers}${item.verified ? '✓' : '✗'}`).join(' '),
    );

    return {
      allVerified: detected >= books.length && results.every(item => item.verified),
      mode: analysis.mode,
      detectedBooks: detected,
      expectedBooks: books.length,
      books: results,
    };
  }

  // Peminjaman: buku di foto harus sampul dari buku yang tag RFID-nya terbaca.
  verifyBorrow(photoPath: string, books: VisionBook[]): Promise<IdentityResult> {
    return this.run(async (cv, scope) => {
      const photo = await photosService.read(photoPath);
      const refs = await this.references(cv, scope, books);
      const analysis = await analysePhoto(cv, scope, photo, refs, books.length, env.visionReaderOrder);

      return this.identityOf(books, analysis);
    });
  }

  // Pengembalian: identitas (menentukan boleh/tidak) + kondisi fisik dibanding foto saat
  // dipinjam (hanya informasi untuk pustakawan; kegagalannya tidak menghalangi pengembalian).
  inspectReturn(
    photoPath: string,
    books: ReturnVisionBook[],
  ): Promise<{ identity: IdentityResult; conditions: ConditionResult[] }> {
    return this.run(async (cv, scope) => {
      const photo = await photosService.read(photoPath);
      const refs = await this.references(cv, scope, books);
      const analysis = await analysePhoto(cv, scope, photo, refs, books.length);
      const identity = this.identityOf(books, analysis);

      if (!identity.allVerified) return { identity, conditions: [] };

      const conditions: ConditionResult[] = [];
      const byLoan = new Map<string, ReturnVisionBook[]>();
      for (const book of books) byLoan.set(book.loanId, [...(byLoan.get(book.loanId) ?? []), book]);

      for (const group of byLoan.values()) {
        const loanAnalysis = await this.analyseLoanPhoto(cv, scope, group, refs);

        for (const book of group) {
          conditions.push(await this.conditionOf(cv, scope, book, analysis, loanAnalysis));
        }
      }

      return { identity, conditions };
    });
  }

  private async analyseLoanPhoto(
    cv: Cv,
    scope: Scope,
    group: ReturnVisionBook[],
    allRefs: BookReference[],
  ): Promise<PhotoAnalysis | undefined> {
    const { loanPhotoPath, loanBookCount } = group[0];
    if (!loanPhotoPath) return undefined;

    try {
      const photo = await photosService.read(loanPhotoPath);
      const refs = allRefs.filter(ref => group.some(book => book.bookId === ref.key));
      return await analysePhoto(cv, scope, photo, refs, loanBookCount);
    } catch (error) {
      console.error('[VISION] Foto peminjaman tidak dapat dianalisis:', error);
      return undefined;
    }
  }

  private async conditionOf(
    cv: Cv,
    scope: Scope,
    book: ReturnVisionBook,
    returnAnalysis: PhotoAnalysis,
    loanAnalysis: PhotoAnalysis | undefined,
  ): Promise<ConditionResult> {
    const base = { loanItemId: book.loanItemId, bookId: book.bookId, title: book.title };
    const skipped = (note: string): ConditionResult => ({
      ...base,
      status: 'UNAVAILABLE',
      ssim: null,
      differenceCount: null,
      evidencePath: null,
      note,
    });

    if (!book.loanPhotoPath) return skipped('Peminjaman ini tidak punya foto pembanding');
    if (!loanAnalysis) return skipped('Foto peminjaman tidak dapat dianalisis');

    const before = loanAnalysis.placements.find(item => item.key === book.bookId);
    const after = returnAnalysis.placements.find(item => item.key === book.bookId);

    if (!before?.verified || before.cropIndex === null) {
      return skipped('Buku tidak dapat dikenali di foto peminjaman');
    }
    if (!after || after.cropIndex === null) return skipped('Buku tidak ditemukan di foto pengembalian');

    try {
      const comparison = await compareCondition(
        cv,
        scope,
        loanAnalysis.crops[before.cropIndex],
        returnAnalysis.crops[after.cropIndex],
      );

      if (!comparison.aligned) return skipped(comparison.reason);

      const evidencePath = comparison.evidence
        ? (await photosService.save(comparison.evidence)).photoPath
        : null;

      return {
        ...base,
        status: comparison.ok ? 'OK' : 'DIFFERENCE_DETECTED',
        ssim: comparison.ssim,
        differenceCount: comparison.differenceCount,
        evidencePath,
        note: null,
      };
    } catch (error) {
      console.error('[VISION] Perbandingan kondisi gagal:', error);
      return skipped('Perbandingan kondisi gagal diproses');
    }
  }

  // Melempar 422 bila ada buku yang tidak lolos verifikasi identitas.
  assertIdentity(result: IdentityResult): void {
    if (result.allVerified) return;

    if (result.detectedBooks < result.expectedBooks) {
      throw new AppError(
        `Kamera hanya mendeteksi ${result.detectedBooks} dari ${result.expectedBooks} buku. ` +
          'Letakkan buku terpisah dan terlihat jelas di meja.',
        { statusCode: 422, code: 'BOOK_VERIFICATION_FAILED', details: result },
      );
    }

    const failed = result.books.filter(book => !book.verified).map(book => book.title);
    throw new AppError(
      `Buku di foto tidak sesuai dengan tag RFID yang terbaca: ${failed.join(', ')}`,
      { statusCode: 422, code: 'BOOK_IDENTITY_MISMATCH', details: result },
    );
  }
}

export const visionService = new VisionService();
