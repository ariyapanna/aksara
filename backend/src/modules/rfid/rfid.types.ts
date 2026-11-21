export interface Book {
  id: string;
  rfidUid: string;
  title: string;
  author: string;
  isbn: string;
  coverUrl: string;
  isBorrowed: boolean;
}

// Bentuk yang dikirim ke client (kontrak dengan aplikasi pemustaka).
export interface ActiveBook {
  uid: string;
  copyId: string;
  title: string;
  author: string;
  isbn: string;
  coverUrl: string;
  isBorrowed: boolean;
  // Reader yang pertama kali mendeteksi tag; dipakai untuk mencocokkan posisi buku di foto.
  readerId: string;
  detectedAt: string;
}

export type RfidEventType = 'TAG_DETECTED' | 'TAG_REMOVED';

// Data yang dikirim perangkat IoT (Raspberry Pi) ke backend.
export interface RfidEventRequest {
  eventId: string;
  readerId: string;
  uid: string;
  eventType: RfidEventType;
  timestamp?: string;
}

export interface RfidEventResult {
  received: true;
  duplicate?: boolean;
  registered?: boolean;
}
