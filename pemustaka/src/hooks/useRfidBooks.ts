import { useEffect, useState } from 'react';

import { RfidBook, subscribeToRfidEvents } from '../services/rfidService';
import { Book } from '../types/book';

export function rfidBookToBook(book: RfidBook): Book {
  return {
    rfidTag: book.uid,
    isbn: book.isbn,
    title: book.title,
    author: book.author,
    coverUrl: book.coverUrl,
    isBorrowed: book.isBorrowed,
  };
}

// Daftar buku yang saat ini terbaca di pembaca RFID, diperbarui realtime lewat SSE.
export function useRfidBooks() {
  const [books, setBooks] = useState<RfidBook[]>([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    return subscribeToRfidEvents({
      onSnapshot: setBooks,

      onBookAdded: book =>
        setBooks(current =>
          current.some(item => item.uid === book.uid) ? current : [...current, book],
        ),

      onBookUpdated: book =>
        setBooks(current => current.map(item => (item.uid === book.uid ? book : item))),

      onBookRemoved: uid => setBooks(current => current.filter(item => item.uid !== uid)),

      onConnectionChange: setConnected,
    });
  }, []);

  return { books, connected };
}
