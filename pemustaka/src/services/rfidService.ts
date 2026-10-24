import EventSource from 'react-native-sse';
import { API_URL } from '../config/api';

type RfidEventType = 'snapshot' | 'book_added' | 'book_removed' | 'book_updated' | 'ping';

// Buku yang sedang terbaca di pembaca RFID (lihat backend/src/modules/rfid).
export type RfidBook = {
  uid: string;
  copyId: string;
  title: string;
  author: string;
  isbn: string;
  coverUrl: string;
  isBorrowed: boolean;
  detectedAt: string;
};

type RfidEventHandlers = {
  onSnapshot: (books: RfidBook[]) => void;
  onBookAdded: (book: RfidBook) => void;
  onBookRemoved: (uid: string) => void;
  onBookUpdated: (book: RfidBook) => void;
  onConnectionChange: (connected: boolean) => void;
};

const RECONNECT_DELAY_MS = 3_000;

// Backend mengirim `ping` tiap 20 detik; tanpa kabar sebesar ini koneksi dianggap mati.
const STALE_AFTER_MS = 50_000;
const WATCHDOG_INTERVAL_MS = 10_000;

function parse<T>(data: string | null | undefined, eventName: string): T | null {
  if (!data) return null;

  try {
    return JSON.parse(data) as T;
  } catch (error) {
    console.error(`Failed to parse ${eventName}:`, error);
    return null;
  }
}

// react-native-sse tidak menyambung ulang setelah error jaringan dan tidak mendeteksi koneksi
// yang mati diam-diam, sehingga di sini disambung ulang sendiri. Setiap koneksi baru
// dimulai dengan event `snapshot`, jadi daftar buku otomatis sinkron lagi.
export function subscribeToRfidEvents(handlers: RfidEventHandlers) {
  let source: EventSource<RfidEventType> | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let lastActivity = Date.now();
  let disposed = false;

  const touch = () => {
    lastActivity = Date.now();
  };

  const scheduleReconnect = () => {
    if (disposed || reconnectTimer) return;

    source?.close();
    source = null;
    handlers.onConnectionChange(false);

    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, RECONNECT_DELAY_MS);
  };

  const connect = () => {
    if (disposed) return;

    touch();
    const current = new EventSource<RfidEventType>(`${API_URL}/rfid/events/stream`);
    source = current;

    current.addEventListener('open', () => {
      touch();
      handlers.onConnectionChange(true);
    });

    current.addEventListener('error', () => {
      if (source === current) scheduleReconnect();
    });

    current.addEventListener('ping', touch);

    current.addEventListener('snapshot', event => {
      touch();
      const payload = parse<{ books: RfidBook[] }>('data' in event ? event.data : null, 'snapshot');
      if (payload) handlers.onSnapshot(payload.books ?? []);
    });

    current.addEventListener('book_added', event => {
      touch();
      const book = parse<RfidBook>('data' in event ? event.data : null, 'book_added');
      if (book) handlers.onBookAdded(book);
    });

    current.addEventListener('book_updated', event => {
      touch();
      const book = parse<RfidBook>('data' in event ? event.data : null, 'book_updated');
      if (book) handlers.onBookUpdated(book);
    });

    current.addEventListener('book_removed', event => {
      touch();
      const payload = parse<{ uid: string }>('data' in event ? event.data : null, 'book_removed');
      if (payload) handlers.onBookRemoved(payload.uid);
    });
  };

  const watchdog = setInterval(() => {
    if (!disposed && !reconnectTimer && Date.now() - lastActivity > STALE_AFTER_MS) {
      scheduleReconnect();
    }
  }, WATCHDOG_INTERVAL_MS);

  connect();

  return () => {
    disposed = true;
    clearInterval(watchdog);
    if (reconnectTimer) clearTimeout(reconnectTimer);
    source?.close();
  };
}
