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
  // OTP email untuk peminjaman. 'enforce' = POST /loans wajib menyertakan otpToken hasil
  // POST /otp/verify; 'off' = tidak diwajibkan (mis. untuk uji lewat Postman).
  otpMode: (process.env.OTP_MODE ?? 'enforce') === 'off' ? ('off' as const) : ('enforce' as const),
  // Server SMTP untuk mengirim email. Kosongkan SMTP_HOST untuk development: isi email
  // (termasuk kode OTP) hanya dicetak di log backend, tidak dikirim ke mana pun.
  smtpHost: process.env.SMTP_HOST ?? '',
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  // Port 465 memakai TLS langsung; port lain (587) memakai STARTTLS.
  smtpSecure: (process.env.SMTP_SECURE ?? '') === 'true' || Number(process.env.SMTP_PORT ?? 587) === 465,
  smtpUser: process.env.SMTP_USER ?? '',
  smtpPass: process.env.SMTP_PASS ?? '',
  // Alamat pengirim; harus alamat/domain yang sudah diverifikasi di penyedia SMTP.
  mailFrom: process.env.MAIL_FROM ?? 'Aksara Library <no-reply@localhost>',
  // Cache gambar sampul yang diunduh dari cover_image_url (tidak disajikan ke publik).
  coverCacheDir: process.env.COVER_CACHE_DIR ?? 'cache/covers',
  // Chatbot pencarian buku. Kosongkan untuk menonaktifkan.
  // GOOGLE_API_KEY (nama yang dipakai Google SDK dan project referensi) juga diterima.
  geminiApiKey: process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '',
  geminiLlmModel: process.env.GEMINI_LLM_MODEL ?? 'gemini-3.1-flash-lite',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL ?? 'gemini-embedding-2',
};
