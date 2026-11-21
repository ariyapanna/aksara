import { env } from '../../config/env';
import { AppError } from '../../shared/exceptions/AppError';
import { getGeminiClient } from './chatbot.embeddings';

// LLM diminta membalas JSON; blok ```json ... ``` dibuang bila ada.
function parseJson<T>(text: string): T {
  return JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, '')) as T;
}

export async function generateJson<T>(prompt: string, retries = 1): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await getGeminiClient().models.generateContent({
        model: env.geminiLlmModel,
        contents: prompt,
        config: { responseMimeType: 'application/json', temperature: 0.2 },
      });

      return parseJson<T>(response.text ?? '');
    } catch (error) {
      if (error instanceof AppError) throw error; // mis. API key belum diatur
      if ((error as { status?: number })?.status === 429) {
        // Kuota Gemini habis; mengulang seketika tidak membantu.
        console.error('[CHATBOT] Kuota Gemini terlampaui (429)');
        throw new AppError('Asisten sedang sibuk. Coba lagi beberapa saat lagi.', {
          statusCode: 429,
          code: 'CHATBOT_BUSY',
        });
      }
      if (attempt >= retries) {
        console.error('[CHATBOT] Panggilan LLM gagal:', error);
        throw new AppError('Asisten sedang tidak dapat menjawab. Coba lagi sebentar.', {
          statusCode: 502,
          code: 'CHATBOT_LLM_FAILED',
        });
      }
    }
  }
}
