import 'dotenv/config';

export const env = {
  port: Number(process.env.PORT ?? 3000),
  // Kosongkan untuk menonaktifkan autentikasi perangkat (mode development).
  deviceApiKey: process.env.DEVICE_API_KEY ?? '',
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  loanDurationDays: Number(process.env.LOAN_DURATION_DAYS ?? 7),
  // Chatbot pencarian buku. Kosongkan untuk menonaktifkan.
  // GOOGLE_API_KEY (nama yang dipakai Google SDK dan project referensi) juga diterima.
  geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
  geminiLlmModel: process.env.GEMINI_LLM_MODEL ?? 'gemini-3.1-flash-lite',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-2',
};
