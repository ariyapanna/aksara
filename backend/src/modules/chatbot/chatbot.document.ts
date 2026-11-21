import { createHash } from 'node:crypto';
import type { BookForIndexing } from './chatbot.types';

const clean = (value: unknown): string =>
  value === null || value === undefined ? '' : String(value).trim();

// Teks yang di-embed untuk satu buku. Hanya field yang terisi yang dimasukkan,
// jadi buku dengan metadata minim tetap bisa di-index (hanya judul + penulis).
export function buildDocument(book: BookForIndexing): string {
  const parts = [`TITLE: ${clean(book.title)}`];

  if (clean(book.author)) parts.push(`AUTHOR(S): ${clean(book.author)}`);
  if (clean(book.description)) parts.push(`DESCRIPTION: ${clean(book.description)}`);
  if (clean(book.subjects)) parts.push(`SUBJECTS & TOPICS: Subjects: ${clean(book.subjects)}`);

  const publication: string[] = [];
  if (clean(book.publisher)) publication.push(`Publisher: ${clean(book.publisher)}`);
  if (clean(book.publish_year)) publication.push(`Published: ${clean(book.publish_year)}`);
  if (publication.length) parts.push(`PUBLICATION: ${publication.join('; ')}`);

  const details: string[] = [];
  if (clean(book.language)) details.push(`Language: ${clean(book.language)}`);
  if (clean(book.page_count)) details.push(`Pages: ${clean(book.page_count)}`);
  if (details.length) parts.push(`FORMAT & DETAILS: ${details.join('; ')}`);

  return parts.join('\n\n');
}

// Hash menyertakan nama model: ganti model => semua buku di-embed ulang.
export function hashDocument(model: string, document: string): string {
  return createHash('sha256').update(`${model}\n${document}`).digest('hex');
}
