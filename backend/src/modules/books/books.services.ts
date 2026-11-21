import { AppError } from '../../shared/exceptions/AppError';
import { chatbotService } from '../chatbot/chatbot.services';
import { booksRepository } from './books.repository';
import type { BookInput, BookRecord } from './books.types';

// Pelanggaran unique (rfid_uid / isbn) dan foreign key (riwayat peminjaman) dari PostgreSQL.
function translateDbError(error: any): never {
  if (error?.code === '23505') {
    const constraint = String(error.constraint ?? '');
    if (constraint.includes('rfid_uid')) {
      throw new AppError('rfidUid sudah terdaftar pada buku lain', {
        statusCode: 409,
        code: 'RFID_UID_ALREADY_REGISTERED',
      });
    }
    if (constraint.includes('isbn')) {
      throw new AppError('isbn sudah terdaftar pada buku lain', {
        statusCode: 409,
        code: 'ISBN_ALREADY_REGISTERED',
      });
    }
  }
  if (error?.code === '23503') {
    throw new AppError('Buku punya riwayat peminjaman dan tidak bisa dihapus', {
      statusCode: 409,
      code: 'BOOK_HAS_LOAN_HISTORY',
    });
  }
  throw error;
}

const notFound = () =>
  new AppError('Buku tidak ditemukan', { statusCode: 404, code: 'BOOK_NOT_FOUND' });

class BooksService {
  // Buku tetap tersimpan walau pembuatan embedding gagal (mis. Gemini down atau
  // key belum diisi); `indexed: false` pada respons menandakannya. `npm run index:books`
  // akan melengkapi yang tertinggal.
  private async reindex(id: string): Promise<void> {
    try {
      await chatbotService.indexBook(id);
    } catch (error) {
      console.error(`[BOOKS] Gagal membuat embedding untuk buku ${id}:`, error);
    }
  }

  async create(input: BookInput): Promise<BookRecord> {
    let id: string;

    try {
      id = await booksRepository.insert(input);
    } catch (error) {
      translateDbError(error);
    }

    await this.reindex(id);
    return this.get(id);
  }

  async update(id: string, input: BookInput): Promise<BookRecord> {
    let updated: boolean;

    try {
      updated = await booksRepository.update(id, input);
    } catch (error) {
      translateDbError(error);
    }

    if (!updated) throw notFound();

    await this.reindex(id);
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    let deleted: boolean;

    try {
      deleted = await booksRepository.delete(id);
    } catch (error) {
      translateDbError(error);
    }

    if (!deleted) throw notFound();
  }

  async get(id: string): Promise<BookRecord> {
    const book = await booksRepository.findById(id);
    if (!book) throw notFound();
    return book;
  }

  list(options: { q?: string; limit: number; offset: number }) {
    return booksRepository.list(options);
  }
}

export const booksService = new BooksService();
