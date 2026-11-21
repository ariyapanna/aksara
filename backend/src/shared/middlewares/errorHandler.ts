import type { ErrorRequestHandler } from 'express';
import { AppError } from '../exceptions/AppError';

export const errorHandler: ErrorRequestHandler = (err: any, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined && { details: err.details }),
      },
    });
    return;
  }

  // Body JSON rusak dari express.json().
  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({
      error: { code: 'INVALID_JSON', message: 'Body request bukan JSON yang valid' },
    });
    return;
  }

  // Gambar melebihi batas ukuran.
  if (err?.type === 'entity.too.large') {
    res.status(413).json({
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'Ukuran request terlalu besar' },
    });
    return;
  }

  // Pelanggaran unique index loan_items_one_active_per_book (peminjaman bersamaan).
  if (err?.code === '23505' && err?.constraint === 'loan_items_one_active_per_book') {
    res.status(409).json({
      error: { code: 'BOOK_ALREADY_BORROWED', message: 'Buku sedang dipinjam' },
    });
    return;
  }

  console.error(err);

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Terjadi kesalahan pada server',
    },
  });
};
