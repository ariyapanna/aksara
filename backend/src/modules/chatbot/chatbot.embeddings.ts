import { GoogleGenAI } from '@google/genai';
import { env } from '../../config/env';
import { EMBEDDING_DIM } from '../../config/constants';
import { AppError } from '../../shared/exceptions/AppError';

let client: GoogleGenAI | undefined;

export function getGeminiClient(): GoogleGenAI {
  if (!env.geminiApiKey) {
    throw new AppError('GEMINI_API_KEY belum diatur', {
      statusCode: 503,
      code: 'CHATBOT_NOT_CONFIGURED',
    });
  }

  client ??= new GoogleGenAI({ apiKey: env.geminiApiKey });
  return client;
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function embedText(text: string, retries = 4): Promise<number[]> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await getGeminiClient().models.embedContent({
        model: env.geminiEmbeddingModel,
        contents: text,
      });
      const values = response.embeddings?.[0]?.values;

      if (!values || values.length !== EMBEDDING_DIM) {
        // Bukan error sementara; jangan di-retry.
        throw new AppError(
          `Embedding berukuran ${values?.length ?? 0}, skema membutuhkan ${EMBEDDING_DIM}`,
          { statusCode: 500, code: 'EMBEDDING_DIM_MISMATCH' },
        );
      }

      return values;
    } catch (error) {
      if (error instanceof AppError || attempt >= retries) throw error;
      await sleep(2 ** attempt * 1000); // rate limit / gangguan sementara
    }
  }
}

// Format literal yang dibaca pgvector: '[0.1,0.2,...]'
export const toVectorLiteral = (values: number[]): string => `[${values.join(',')}]`;
