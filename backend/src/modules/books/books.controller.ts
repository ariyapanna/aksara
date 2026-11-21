import type { Request, Response } from 'express';
import { badRequest } from '../../shared/validation';
import { booksService } from './books.services';
import { parseBookInput } from './books.validation';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function bookId(req: Request): string {
  const id = String(req.params.id);
  if (!UUID.test(id)) throw badRequest('id buku harus berupa UUID');
  return id;
}

function intQuery(value: unknown, field: string, fallback: number, min: number, max: number): number {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw badRequest(`${field} harus bilangan bulat ${min}-${max}`);
  return n;
}

class BooksController {
  // POST /books
  create = async (req: Request, res: Response): Promise<void> => {
    res.status(201).json(await booksService.create(parseBookInput(req.body, false)));
  };

  // GET /books?q=&limit=&offset=
  list = async (req: Request, res: Response): Promise<void> => {
    const q = typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim() : undefined;
    const limit = intQuery(req.query.limit, 'limit', 20, 1, 100);
    const offset = intQuery(req.query.offset, 'offset', 0, 0, 1_000_000);

    res.json({ ...(await booksService.list({ q, limit, offset })), limit, offset });
  };

  // GET /books/:id
  get = async (req: Request, res: Response): Promise<void> => {
    res.json(await booksService.get(bookId(req)));
  };

  // PATCH /books/:id
  update = async (req: Request, res: Response): Promise<void> => {
    res.json(await booksService.update(bookId(req), parseBookInput(req.body, true)));
  };

  // DELETE /books/:id
  remove = async (req: Request, res: Response): Promise<void> => {
    await booksService.remove(bookId(req));
    res.status(204).end();
  };
}

export const booksController = new BooksController();
