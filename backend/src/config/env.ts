import 'dotenv/config';

export const env = {
  port: Number(process.env.PORT ?? 3000),
  // Kosongkan untuk menonaktifkan autentikasi perangkat (mode development).
  deviceApiKey: process.env.DEVICE_API_KEY ?? '',
  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  loanDurationDays: Number(process.env.LOAN_DURATION_DAYS ?? 7),
  // Verifikasi visual buku (foto vs sampul) saat pinjam/kembali.
  // 'enforce' = foto hasil kamera Pi wajib dan buku yang tidak cocok ditolak; 'off' = dimatikan.
  visionMode: (process.env.VISION_MODE ?? 'enforce') === 'off' ? ('off' as const) : ('enforce' as const),
  // Urutan reader dari KIRI ke KANAN pada foto, mis. "RFID-1,RFID-2". Bila diisi, tag yang
  // tertukar posisi di antara dua buku ikut terdeteksi. Kosong = urutan diabaikan.
  visionReaderOrder: (process.env.VISION_READER_ORDER ?? '')
    .split(',')
    .map(name => name.trim())
    .filter(Boolean),
  // Cache gambar sampul yang diunduh dari cover_image_url (tidak disajikan ke publik).
  coverCacheDir: process.env.COVER_CACHE_DIR ?? 'cache/covers',
  // Chatbot pencarian buku. Kosongkan untuk menonaktifkan.
  // GOOGLE_API_KEY (nama yang dipakai Google SDK dan project referensi) juga diterima.
  geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
  geminiLlmModel: process.env.GEMINI_LLM_MODEL ?? 'gemini-3.1-flash-lite',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-2',
};
