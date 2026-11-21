import { env } from '../../config/env';
import { buildDocument, hashDocument } from './chatbot.document';
import { embedText, toVectorLiteral } from './chatbot.embeddings';
import { generateJson } from './chatbot.llm';
import { analyzePrompt, respondPrompt } from './chatbot.prompts';
import { chatbotRepository } from './chatbot.repository';
import { sessionStore } from './chatbot.sessions';
import type {
  BookForIndexing,
  BookSearchResult,
  ChatResult,
  Intent,
  PublicBook,
  SearchFilters,
} from './chatbot.types';

const CANDIDATES = 8;
const LANGUAGES_TTL_MS = 5 * 60_000;

type Analysis = { intent: Intent; searchQuery: string; filters: SearchFilters; reply: string };

export function toPublicBook({ document: _document, similarity: _similarity, ...book }: BookSearchResult): PublicBook {
  return book;
}

const asInt = (value: unknown): number | undefined =>
  Number.isInteger(value) ? (value as number) : undefined;

export type IndexOptions = {
  force?: boolean;
  limit?: number;
  onProgress?: (message: string) => void;
};

class ChatbotService {
  private languages?: { values: string[]; fetchedAt: number };

  private async knownLanguages(): Promise<string[]> {
    if (!this.languages || Date.now() - this.languages.fetchedAt > LANGUAGES_TTL_MS) {
      this.languages = { values: await chatbotRepository.listLanguages(), fetchedAt: Date.now() };
    }
    return this.languages.values;
  }

  // Rapikan keluaran LLM: intent harus dikenal, filter harus bilangan bulat, bahasa
  // harus salah satu yang ada di koleksi. Apa pun yang janggal dibuang.
  private sanitize(raw: any, languages: string[], hasPrevious: boolean): Analysis {
    let intent: Intent = ['SEARCH', 'FOLLOWUP', 'GENERAL'].includes(raw?.intent) ? raw.intent : 'SEARCH';
    if (intent === 'FOLLOWUP' && !hasPrevious) intent = 'SEARCH';

    const language = languages.find(
      known => typeof raw?.filters?.language === 'string' && known.toLowerCase() === raw.filters.language.toLowerCase(),
    );
    const filters: SearchFilters = {
      language,
      publishYearMin: asInt(raw?.filters?.publishYearMin),
      publishYearMax: asInt(raw?.filters?.publishYearMax),
      pageCountMin: asInt(raw?.filters?.pageCountMin),
      pageCountMax: asInt(raw?.filters?.pageCountMax),
    };

    return {
      intent,
      searchQuery: typeof raw?.searchQuery === 'string' ? raw.searchQuery.trim() : '',
      filters: Object.fromEntries(Object.entries(filters).filter(([, v]) => v !== undefined)),
      reply: typeof raw?.reply === 'string' ? raw.reply.trim() : '',
    };
  }

  // Satu giliran percakapan: analisis (LLM #1) -> cari di database -> jawab (LLM #2).
  async chat(message: string, sessionId?: string): Promise<ChatResult> {
    const session = sessionStore.getOrCreate(sessionId);
    const hasPrevious = session.lastBookIds.length > 0;

    const analysis = this.sanitize(
      await generateJson(
        analyzePrompt({
          message,
          history: session.history(),
          hasPreviousResults: hasPrevious,
          languages: await this.knownLanguages(),
        }),
      ),
      await this.knownLanguages(),
      hasPrevious,
    );

    if (analysis.intent === 'GENERAL') {
      const answer = analysis.reply || 'Halo! Saya bisa membantu mencari buku dan memberi tahu lokasi rak serta ketersediaannya.';
      session.addTurn(message, answer);
      return { sessionId: session.id, intent: 'GENERAL', answer, books: [] };
    }

    let candidates: BookSearchResult[];

    if (analysis.intent === 'FOLLOWUP') {
      // Ambil ulang dari database agar status pinjam yang ditampilkan terbaru.
      candidates = await chatbotRepository.findByIds(session.lastBookIds);
    } else {
      const query = analysis.searchQuery || message;
      candidates = await this.searchBooks(query, { limit: CANDIDATES, filters: analysis.filters });

      // Filter yang ditebak LLM bisa terlalu ketat; jangan jawab "kosong" karenanya.
      if (candidates.length === 0 && Object.keys(analysis.filters).length > 0) {
        candidates = await this.searchBooks(query, { limit: CANDIDATES });
      }
    }

    const reply = await generateJson<{ answer?: unknown; bookNumbers?: unknown }>(
      respondPrompt({ message, history: session.history(), candidates }),
    );

    const answer =
      typeof reply.answer === 'string' && reply.answer.trim()
        ? reply.answer.trim()
        : 'Maaf, saya tidak dapat menyusun jawaban. Silakan coba lagi.';

    // Hanya nomor yang memang ada di kandidat; angka karangan LLM dibuang.
    const numbers = Array.isArray(reply.bookNumbers) ? reply.bookNumbers : [];
    const chosen = [...new Set(numbers.filter((n): n is number => Number.isInteger(n)))]
      .map(n => candidates[n - 1])
      .filter((book): book is BookSearchResult => book !== undefined)
      .slice(0, 5);

    // Daftar rujukan "yang pertama / yang kedua" hanya diganti oleh pencarian baru; pertanyaan
    // lanjutan tentang satu buku tidak boleh mempersempitnya.
    if (analysis.intent === 'SEARCH' && chosen.length > 0) {
      session.lastBookIds = chosen.map(book => book.id);
    }
    session.addTurn(message, answer);

    return {
      sessionId: session.id,
      intent: analysis.intent,
      answer,
      books: chosen.map(toPublicBook),
    };
  }

  resetSession(sessionId: string): boolean {
    return sessionStore.delete(sessionId);
  }

  private async indexOne(book: BookForIndexing, force: boolean): Promise<boolean> {
    const document = buildDocument(book);
    const hash = hashDocument(env.geminiEmbeddingModel, document);

    if (!force && book.old_hash === hash) return false;

    const vector = await embedText(document);
    await chatbotRepository.upsertTextEmbedding(book.id, document, hash, toVectorLiteral(vector));
    return true;
  }

  // Embed satu buku (dipanggil setelah buku ditambah/diubah lewat API).
  async indexBook(bookId: string): Promise<boolean> {
    const book = await chatbotRepository.getBookForIndexing(bookId);
    return book ? this.indexOne(book, false) : false;
  }

  // Embed buku yang belum punya embedding atau teksnya berubah. Idempotent.
  async indexBooks(options: IndexOptions = {}) {
    const books = await chatbotRepository.listBooksForIndexing(options.limit);
    let embedded = 0;
    let unchanged = 0;

    for (const book of books) {
      if (await this.indexOne(book, options.force ?? false)) {
        embedded++;
        options.onProgress?.(`[${embedded + unchanged}/${books.length}] ${book.title}`);
      } else {
        unchanged++;
      }
    }

    return { embedded, unchanged, total: books.length };
  }

  async searchBooks(
    query: string,
    options: { limit?: number; filters?: SearchFilters } = {},
  ): Promise<BookSearchResult[]> {
    const vector = await embedText(query);

    return chatbotRepository.searchByTextEmbedding(
      toVectorLiteral(vector),
      options.filters ?? {},
      options.limit ?? 10,
    );
  }
}

export const chatbotService = new ChatbotService();
