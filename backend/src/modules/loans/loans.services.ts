import { MAX_ACTIVE_LOANS } from '../../config/constants';
import { env } from '../../config/env';
import { withTransaction } from '../../infrastructure/database/postgres';
import { eventBus } from '../../infrastructure/events/eventBus';
import { otpService } from '../otp/otp.services';
import { AppError } from '../../shared/exceptions/AppError';
import { photosService } from '../photos/photos.services';
import { studentsRepository } from '../students/students.repository';
import { studentsService } from '../students/students.services';
import { rfidService } from '../rfid/rfid.services';
import { visionService } from '../vision/vision.services';
import type { ConditionResult } from '../vision/vision.types';
import { loansRepository } from './loans.repository';
import type { LoanedBook, LoanResult, LoanStatus, ReturnCheckItem, ReturnResult } from './loans.types';

function unique<T>(values: T[]): T[] {
  return Array.from(new Set(values));
}

class LoansService {
  // Verifikasi visual membutuhkan foto asli dari kamera Pi yang belum pernah dipakai transaksi lain.
  private async assertEvidencePhoto(photoPath: string | undefined): Promise<void> {
    if (!photoPath) {
      if (visionService.enabled) {
        throw new AppError('Foto buku wajib disertakan (ambil lewat POST /captures)', {
          statusCode: 400,
          code: 'PHOTO_REQUIRED',
        });
      }
      return;
    }

    if (visionService.enabled) await photosService.assertCaptured(photoPath);

    if (await loansRepository.isPhotoUsed(photoPath)) {
      throw new AppError('Foto ini sudah dipakai pada transaksi lain', {
        statusCode: 409,
        code: 'PHOTO_ALREADY_USED',
      });
    }
  }

  async listActiveLoans(nim: string): Promise<LoanedBook[]> {
    const student = await studentsService.getByNim(nim);
    return loansRepository.findActiveByStudent(student.id);
  }

  // Dicek saat QR di-scan: apakah masih ada buku yang dipinjam dan sisa kuota.
  async getLoanStatus(nim: string): Promise<LoanStatus> {
    const activeLoans = await this.listActiveLoans(nim);
    const remainingQuota = Math.max(0, MAX_ACTIVE_LOANS - activeLoans.length);

    return {
      activeLoans,
      activeCount: activeLoans.length,
      maxLoans: MAX_ACTIVE_LOANS,
      remainingQuota,
      canBorrow: remainingQuota > 0,
    };
  }

  // Peminjaman: hanya buku yang saat ini benar-benar terbaca di pembaca RFID.
  async borrow(
    nim: string,
    rawUids: string[],
    photoPath?: string,
    otpToken?: string,
  ): Promise<LoanResult> {
    // Bukti OTP dicek paling awal karena murah; token baru dipakai habis di transaksi di bawah.
    if (env.otpMode === 'enforce' && !otpToken) {
      throw new AppError('Verifikasi OTP email wajib dilakukan sebelum meminjam', {
        statusCode: 401,
        code: 'OTP_REQUIRED',
      });
    }

    if (photoPath) await photosService.assertExists(photoPath);
    await this.assertEvidencePhoto(photoPath);

    const uids = unique(rawUids.map(uid => uid.trim().toUpperCase()));

    const notDetected = uids.filter(uid => !rfidService.isDetected(uid));
    if (notDetected.length > 0) {
      throw new AppError(
        `Buku belum terdeteksi di pembaca RFID: ${notDetected.join(', ')}`,
        { statusCode: 409, code: 'BOOK_NOT_DETECTED' },
      );
    }

    // Tag RFID bisa dipindah ke buku lain, jadi pastikan buku fisik di foto memang buku
    // yang terdaftar pada tag tersebut. Dilakukan sebelum transaksi dibuka karena berat
    // dan tidak boleh menahan kunci baris database. Tag yang tidak terdaftar dibiarkan
    // lolos ke transaksi di bawah, yang menolaknya dengan BOOK_NOT_REGISTERED.
    if (visionService.enabled && photoPath) {
      const registered = await loansRepository.findBooksByUid(uids);

      if (registered.length === uids.length) {
        const identity = await visionService.verifyBorrow(
          photoPath,
          registered.map(book => ({
            uid: book.rfidUid,
            bookId: book.id,
            title: book.title,
            coverUrl: book.coverUrl,
            readerId: rfidService.getActiveBook(book.rfidUid)?.readerId,
          })),
        );

        visionService.assertIdentity(identity);
      }
    }

    const result = await withTransaction(async db => {
      const student = await studentsRepository.findByNim(nim.trim(), db);
      if (!student) {
        throw new AppError('Mahasiswa tidak ditemukan', {
          statusCode: 404,
          code: 'STUDENT_NOT_FOUND',
        });
      }

      if (env.otpMode === 'enforce' && otpToken) {
        await otpService.consumeToken(otpToken, student.id, db);
      }

      const books = await loansRepository.lockBooksByUid(uids, db);

      const known = new Set(books.map(book => book.rfidUid));
      const unregistered = uids.filter(uid => !known.has(uid));
      if (unregistered.length > 0) {
        throw new AppError(`Tag RFID tidak terdaftar: ${unregistered.join(', ')}`, {
          statusCode: 404,
          code: 'BOOK_NOT_REGISTERED',
        });
      }

      const alreadyBorrowed = books.filter(book => book.isBorrowed);
      if (alreadyBorrowed.length > 0) {
        throw new AppError(
          `Buku sedang dipinjam: ${alreadyBorrowed.map(book => book.title).join(', ')}`,
          { statusCode: 409, code: 'BOOK_ALREADY_BORROWED' },
        );
      }

      const active = await loansRepository.countActiveByStudent(student.id, db);
      if (active + books.length > MAX_ACTIVE_LOANS) {
        throw new AppError(
          `Batas peminjaman ${MAX_ACTIVE_LOANS} buku terlampaui (sedang dipinjam ${active})`,
          { statusCode: 422, code: 'LOAN_LIMIT_EXCEEDED' },
        );
      }

      const dueAt = new Date(Date.now() + env.loanDurationDays * 24 * 60 * 60 * 1000);
      const loan = await loansRepository.createLoan(
        student.id,
        dueAt,
        photoPath ?? null,
        books.map(book => book.id),
        db,
      );

      return {
        loanId: loan.id,
        nim: student.nim,
        photoPath: photoPath ?? null,
        loanedAt: loan.loanedAt.toISOString(),
        dueAt: dueAt.toISOString(),
        books: books.map(({ id, rfidUid, title, author }) => ({
          bookId: id,
          uid: rfidUid,
          title,
          author,
        })),
      } satisfies LoanResult;
    });

    rfidService.setBorrowed(uids, true);
    eventBus.publish('loan_completed', result);

    return result;
  }

  // Pengembalian langkah 1: tandai buku terpilih mana yang sudah terbaca RFID.
  async checkReturn(nim: string, loanItemIds: string[]): Promise<{
    items: ReturnCheckItem[];
    allDetected: boolean;
  }> {
    const student = await studentsService.getByNim(nim);
    const active = await loansRepository.findActiveByStudent(student.id);

    const ids = unique(loanItemIds);
    const selected = active.filter(item => ids.includes(item.loanItemId));
    this.assertAllFound(ids, selected);

    const items = selected.map(item => ({
      ...item,
      detected: rfidService.isDetected(item.uid),
    }));

    return { items, allDetected: items.every(item => item.detected) };
  }

  // Pengembalian langkah 2: simpan, hanya bila semua buku terpilih sedang terbaca RFID.
  async returnBooks(
    nim: string,
    loanItemIds: string[],
    photoPath?: string,
  ): Promise<ReturnResult> {
    const ids = unique(loanItemIds);
    if (photoPath) await photosService.assertExists(photoPath);
    await this.assertEvidencePhoto(photoPath);

    // Identitas buku di foto wajib cocok dengan pinjaman yang dikembalikan; kondisi fisiknya
    // dibandingkan dengan foto saat dipinjam dan hanya dicatat untuk pustakawan.
    let conditionChecks: ConditionResult[] = [];

    if (visionService.enabled && photoPath) {
      const student = await studentsService.getByNim(nim);
      const active = await loansRepository.findActiveByStudent(student.id);
      const selected = active.filter(item => ids.includes(item.loanItemId));
      this.assertAllFound(ids, selected);

      const missing = selected.filter(item => !rfidService.isDetected(item.uid));
      if (missing.length > 0) {
        throw new AppError(
          `Buku belum terdeteksi di pembaca RFID: ${missing.map(item => item.title).join(', ')}`,
          { statusCode: 409, code: 'BOOK_NOT_DETECTED' },
        );
      }

      const inspection = await visionService.inspectReturn(
        photoPath,
        selected.map(item => ({
          uid: item.uid,
          bookId: item.bookId,
          title: item.title,
          coverUrl: item.coverUrl,
          loanItemId: item.loanItemId,
          loanId: item.loanId,
          loanPhotoPath: item.loanPhotoPath,
          loanBookCount: item.loanBookCount,
        })),
      );

      visionService.assertIdentity(inspection.identity);
      conditionChecks = inspection.conditions;
    }

    const { books, returned } = await withTransaction(async db => {
      const student = await studentsRepository.findByNim(nim.trim(), db);
      if (!student) {
        throw new AppError('Mahasiswa tidak ditemukan', {
          statusCode: 404,
          code: 'STUDENT_NOT_FOUND',
        });
      }

      const items = await loansRepository.lockActiveItems(student.id, ids, db);
      this.assertAllFound(ids, items);

      const missing = items.filter(item => !rfidService.isDetected(item.uid));
      if (missing.length > 0) {
        throw new AppError(
          `Buku belum terdeteksi di pembaca RFID: ${missing.map(item => item.title).join(', ')}`,
          { statusCode: 409, code: 'BOOK_NOT_DETECTED' },
        );
      }

      const returned = await loansRepository.createReturn(
        student.id,
        photoPath ?? null,
        ids,
        db,
      );

      await loansRepository.saveConditionChecks(returned.id, conditionChecks, db);

      return { books: items, returned };
    });

    rfidService.setBorrowed(books.map(book => book.uid), false);

    const result: ReturnResult = {
      returnId: returned.id,
      returnedAt: returned.returnedAt.toISOString(),
      photoPath: photoPath ?? null,
      books,
      conditionChecks,
      needsReview: conditionChecks.some(check => check.status === 'DIFFERENCE_DETECTED'),
    };
    eventBus.publish('return_completed', result);

    return result;
  }

  private assertAllFound(requestedIds: string[], found: LoanedBook[]): void {
    if (found.length !== requestedIds.length) {
      throw new AppError(
        'Sebagian buku tidak ditemukan dalam daftar pinjaman aktif anggota',
        { statusCode: 404, code: 'LOAN_ITEM_NOT_FOUND' },
      );
    }
  }
}

export const loansService = new LoansService();
