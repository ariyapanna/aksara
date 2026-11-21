// Kartu buku dari respons POST /chatbot/chat (lihat backend/openapi.yaml).
export interface ChatBook {
  id: string;
  title: string;
  author: string;
  isbn: string;
  coverImageUrl: string;
  // Null bila lokasi rak belum dicatat.
  shelfLocation: string | null;
  // false bila buku sedang dipinjam.
  available: boolean;
}

export interface ChatReply {
  sessionId: string;
  intent: 'SEARCH' | 'FOLLOWUP' | 'GENERAL';
  answer: string;
  books: ChatBook[];
}

export type ChatMessage =
  | { id: string; role: 'user'; text: string }
  | { id: string; role: 'assistant'; text: string; books: ChatBook[] }
  | { id: string; role: 'error'; text: string };
