import { badRequest } from '../../shared/validation';
import type { BookInput } from './books.types';

const MAX_VARCHAR = 255;

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || value.trim() === '') throw badRequest(`${field} wajib diisi`);
  if (value.trim().length > max) throw badRequest(`${field} maksimal ${max} karakter`);
  return value.trim();
}

// null / string kosong = hapus nilai.
function nullableText(value: unknown, field: string, max: number): string | null {
  if (value === null || (typeof value === 'string' && value.trim() === '')) return null;
  return text(value, field, max);
}

function nullableInt(value: unknown, field: string, min: number, max: number): number | null {
  if (value === null) return null;
  if (!Number.isInteger(value) || (value as number) < min || (value as number) > max) {
    throw badRequest(`${field} harus berupa bilangan bulat ${min}-${max}`);
  }
  return value as number;
}

function coverUrl(value: unknown): string {
  const url = text(value, 'coverImageUrl', MAX_VARCHAR);
  try {
    if (!['http:', 'https:'].includes(new URL(url).protocol)) throw new Error();
  } catch {
    throw badRequest('coverImageUrl harus berupa URL http(s) yang valid');
  }
  return url;
}

// partial=false (POST): field wajib harus ada. partial=true (PATCH): semua opsional.
export function parseBookInput(body: unknown, partial: boolean): BookInput {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw badRequest('Body harus berupa objek JSON');
  }

  const input = body as Record<string, unknown>;
  const out: BookInput = {};
  const has = (key: string) => input[key] !== undefined;

  for (const key of ['rfidUid', 'title', 'author', 'isbn', 'coverImageUrl']) {
    if (!has(key) && !partial) throw badRequest(`${key} wajib diisi`);
  }

  if (has('rfidUid')) {
    const uid = text(input.rfidUid, 'rfidUid', MAX_VARCHAR).toUpperCase();
    // Sama dengan validasi event RFID: UID heksadesimal; disimpan huruf besar.
    if (!/^[0-9A-F]+$/.test(uid)) throw badRequest('rfidUid harus berupa heksadesimal (0-9, A-F)');
    out.rfidUid = uid;
  }
  if (has('title')) out.title = text(input.title, 'title', MAX_VARCHAR);
  if (has('author')) out.author = text(input.author, 'author', MAX_VARCHAR);
  if (has('isbn')) {
    // Tanda hubung/spasi dibuang agar "978-0-14..." dan "978014..." dianggap sama.
    const isbn = text(input.isbn, 'isbn', MAX_VARCHAR).replace(/[\s-]/g, '').toUpperCase();
    if (!/^(\d{13}|\d{9}[\dX])$/.test(isbn)) throw badRequest('isbn harus ISBN-10 atau ISBN-13');
    out.isbn = isbn;
  }
  if (has('coverImageUrl')) out.coverImageUrl = coverUrl(input.coverImageUrl);

  if (has('description')) out.description = nullableText(input.description, 'description', 20_000);
  if (has('subjects')) out.subjects = nullableText(input.subjects, 'subjects', 2_000);
  if (has('publisher')) out.publisher = nullableText(input.publisher, 'publisher', MAX_VARCHAR);
  if (has('language')) out.language = nullableText(input.language, 'language', 64);
  if (has('shelfLocation')) out.shelfLocation = nullableText(input.shelfLocation, 'shelfLocation', MAX_VARCHAR);
  if (has('publishYear')) out.publishYear = nullableInt(input.publishYear, 'publishYear', 1000, 2100);
  if (has('pageCount')) out.pageCount = nullableInt(input.pageCount, 'pageCount', 1, 100_000);

  if (partial && Object.keys(out).length === 0) throw badRequest('Tidak ada field yang diubah');

  return out;
}
