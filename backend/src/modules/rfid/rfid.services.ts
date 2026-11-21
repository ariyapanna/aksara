import { eventBus } from '../../infrastructure/events/eventBus';
import { rfidRepository } from './rfid.repository';
import type {
  ActiveBook,
  Book,
  RfidEventRequest,
  RfidEventResult,
} from './rfid.types';

const MAX_PROCESSED_EVENTS = 5000;

class RfidService {
  // UID -> reader yang sedang mendeteksi UID tersebut.
  private activeReaders = new Map<string, Set<string>>();

  // UID -> buku terdaftar yang sedang berada di area pembaca.
  private activeBooks = new Map<string, ActiveBook>();

  // Untuk idempotensi: perangkat boleh mengirim ulang event yang sama.
  private processedEvents = new Set<string>();

  getActiveBooks(): ActiveBook[] {
    return Array.from(this.activeBooks.values());
  }

  getActiveBook(uid: string): ActiveBook | undefined {
    return this.activeBooks.get(uid);
  }

  isDetected(uid: string): boolean {
    return this.activeBooks.has(uid);
  }

  async handleEvent(event: RfidEventRequest): Promise<RfidEventResult> {
    if (this.processedEvents.has(event.eventId)) {
      return { received: true, duplicate: true };
    }

    const uid = event.uid.toUpperCase();
    const result =
      event.eventType === 'TAG_DETECTED'
        ? await this.handleDetected(uid, event)
        : this.handleRemoved(uid, event.readerId);

    this.markProcessed(event.eventId);
    return result;
  }

  // Dipanggil setelah peminjaman/pengembalian agar tampilan realtime ikut berubah
  // untuk buku yang masih terdeteksi di pembaca.
  setBorrowed(uids: string[], isBorrowed: boolean): void {
    for (const uid of uids) {
      const active = this.activeBooks.get(uid);
      if (!active || active.isBorrowed === isBorrowed) continue;

      const updated = { ...active, isBorrowed };
      this.activeBooks.set(uid, updated);
      eventBus.publish('book_updated', updated);
    }
  }

  private async handleDetected(
    uid: string,
    event: RfidEventRequest,
  ): Promise<RfidEventResult> {
    let readers = this.activeReaders.get(uid);
    if (!readers) {
      readers = new Set();
      this.activeReaders.set(uid, readers);
    }

    const alreadyDetected = readers.size > 0;
    readers.add(event.readerId);

    if (alreadyDetected) {
      return { received: true, registered: this.activeBooks.has(uid) };
    }

    let book: Book | undefined;

    try {
      book = await rfidRepository.findBookByUid(uid);
    } catch (error) {
      // Batalkan pencatatan agar event yang dikirim ulang perangkat diproses utuh.
      readers.delete(event.readerId);
      if (readers.size === 0) this.activeReaders.delete(uid);
      throw error;
    }

    if (!book) {
      console.log(`[RFID] UID tidak terdaftar: ${uid}`);
      return { received: true, registered: false };
    }

    // Selama menunggu database, tag bisa saja sudah diangkat.
    if (!this.activeReaders.get(uid)?.has(event.readerId)) {
      return { received: true, registered: true };
    }

    const activeBook = this.toActiveBook(book, event.readerId, event.timestamp);
    this.activeBooks.set(uid, activeBook);
    eventBus.publish('book_added', activeBook);

    console.log(`[BOOK ADDED] ${book.title}`);
    return { received: true, registered: true };
  }

  private handleRemoved(uid: string, readerId: string): RfidEventResult {
    const readers = this.activeReaders.get(uid);
    const registered = this.activeBooks.has(uid);

    if (!readers) return { received: true, registered };

    readers.delete(readerId);
    if (readers.size > 0) return { received: true, registered };

    this.activeReaders.delete(uid);

    const removed = this.activeBooks.get(uid);
    if (removed) {
      this.activeBooks.delete(uid);
      eventBus.publish('book_removed', { uid, copyId: removed.copyId });
      console.log(`[BOOK REMOVED] ${removed.title}`);
    }

    return { received: true, registered };
  }

  private toActiveBook(book: Book, readerId: string, timestamp?: string): ActiveBook {
    return {
      uid: book.rfidUid.toUpperCase(),
      copyId: book.id,
      title: book.title,
      author: book.author,
      isbn: book.isbn,
      coverUrl: book.coverUrl,
      isBorrowed: book.isBorrowed,
      readerId,
      detectedAt: timestamp ?? new Date().toISOString(),
    };
  }

  private markProcessed(eventId: string): void {
    this.processedEvents.add(eventId);

    if (this.processedEvents.size > MAX_PROCESSED_EVENTS) {
      const oldest = this.processedEvents.values().next().value;
      if (oldest !== undefined) this.processedEvents.delete(oldest);
    }
  }
}

export const rfidService = new RfidService();
