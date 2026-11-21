import type { Request, Response } from 'express';
import { badRequest, requireString } from '../../shared/validation';
import { chatbotService, toPublicBook } from './chatbot.services';
import type { SearchFilters } from './chatbot.types';

const MAX_MESSAGE_LENGTH = 500;
const SESSION_ID = /^[A-Za-z0-9_-]{1,64}$/;
const FILTER_KEYS = ['publishYearMin', 'publishYearMax', 'pageCountMin', 'pageCountMax'] as const;

function parseFilters(raw: unknown): SearchFilters {
  if (raw === undefined || raw === null) return {};
  if (typeof raw !== 'object' || Array.isArray(raw)) throw badRequest('filters harus berupa objek');

  const input = raw as Record<string, unknown>;
  const filters: SearchFilters = {};

  if (input.language !== undefined) filters.language = requireString(input.language, 'filters.language');

  for (const key of FILTER_KEYS) {
    if (input[key] === undefined) continue;
    if (!Number.isInteger(input[key])) throw badRequest(`filters.${key} harus berupa bilangan bulat`);
    filters[key] = input[key] as number;
  }

  return filters;
}

class ChatbotController {
  // POST /chatbot/search  { query, limit?, filters? }
  // Pencarian semantik murni (belum melibatkan LLM).
  search = async (req: Request, res: Response): Promise<void> => {
    const query = requireString(req.body?.query, 'query');
    const limit = req.body?.limit === undefined ? 10 : Number(req.body.limit);

    if (!Number.isInteger(limit) || limit < 1 || limit > 20) {
      throw badRequest('limit harus bilangan bulat 1-20');
    }

    const results = await chatbotService.searchBooks(query, {
      limit,
      filters: parseFilters(req.body?.filters),
    });

    res.json({
      results: results.map(book => ({ ...toPublicBook(book), similarity: book.similarity })),
    });
  };

  // POST /chatbot/chat  { message, sessionId? }
  chat = async (req: Request, res: Response): Promise<void> => {
    const message = requireString(req.body?.message, 'message');
    if (message.length > MAX_MESSAGE_LENGTH) {
      throw badRequest(`message maksimal ${MAX_MESSAGE_LENGTH} karakter`);
    }

    const sessionId = req.body?.sessionId;
    if (sessionId !== undefined && (typeof sessionId !== 'string' || !SESSION_ID.test(sessionId))) {
      throw badRequest('sessionId tidak valid');
    }

    res.json(await chatbotService.chat(message, sessionId));
  };

  // DELETE /chatbot/sessions/:sessionId  (kiosk: panggil saat mahasiswa selesai)
  resetSession = (req: Request, res: Response): void => {
    chatbotService.resetSession(String(req.params.sessionId));
    res.status(204).end();
  };
}

export const chatbotController = new ChatbotController();
