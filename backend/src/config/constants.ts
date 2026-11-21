// Jumlah maksimal buku yang boleh dipinjam mahasiswa pada saat yang sama.
export const MAX_ACTIVE_LOANS = 2;

// Lama menunggu Raspberry Pi memotret dan mengunggah foto setelah diminta.
export const CAPTURE_TIMEOUT_MS = 10_000;

// Ukuran vektor embedding; harus sama dengan halfvec(3072) di tabel book_embeddings.
export const EMBEDDING_DIM = 3072;

// --- Verifikasi visual buku (modules/vision) -----------------------------------
// Foto diperkecil ke sisi terpanjang ini sebelum diproses agar OpenCV (WASM) tetap cepat.
export const VISION_FRAME_MAX_SIDE = 1280;
export const VISION_CROP_MAX_SIDE = 640;

// Kontur dianggap buku bila luasnya antara kedua rasio ini terhadap luas foto
// (10000 px pada 1280x720 di prototipe awal ~ 1%). Batas atas membuang tepi meja/seluruh bingkai.
export const VISION_MIN_BOOK_AREA_RATIO = 0.01;
export const VISION_MAX_BOOK_AREA_RATIO = 0.6;

// Identitas: jumlah pasangan fitur ORB yang konsisten secara geometri (inlier RANSAC)
// antara sampul referensi dan crop buku. Pada uji dengan 12 sampul sintetis: pasangan salah
// median 12, p99 44, maks 48; pasangan benar 300-492 (normal) dan min 56 (gelap+blur+JPEG kasar).
// Belum dikalibrasi dengan foto asli dari Pi: skor tiap verifikasi dicatat di log ([VISION]);
// naikkan bila ada buku salah yang lolos, turunkan bila buku benar ditolak.
export const VISION_MIN_IDENTITY_INLIERS = Number(process.env.VISION_MIN_IDENTITY_INLIERS ?? 50);

// Kondisi: ambang kemiripan SSIM keseluruhan dan batas piksel selisih lokal.
export const CONDITION_MIN_SSIM = 0.65;
export const CONDITION_LOCAL_SSIM_THRESHOLD = 180 / 255;
// Selisih lokal lebih kecil dari rasio luas crop ini dianggap noise (300 px pada crop ~500x700).
export const CONDITION_MIN_DIFF_AREA_RATIO = 0.001;
// Minimal inlier homography agar dua foto bisa disejajarkan.
export const CONDITION_MIN_ALIGN_INLIERS = 10;

// --- OTP email (modules/otp) ---------------------------------------------------
export const OTP_LENGTH = 6;
// Masa berlaku kode setelah dikirim.
export const OTP_TTL_SECONDS = 5 * 60;
// Jeda minimal sebelum kode baru boleh diminta untuk mahasiswa yang sama.
export const OTP_RESEND_COOLDOWN_SECONDS = 30;
// Batas pengiriman per mahasiswa dalam satu jam (mencegah spam ke email orang).
export const OTP_MAX_SENDS_PER_HOUR = 5;
// Salah memasukkan kode lebih dari ini = kode hangus, harus minta baru.
export const OTP_MAX_ATTEMPTS = 5;
// Setelah OTP benar, token bukti verifikasi berlaku selama ini untuk menyelesaikan peminjaman.
export const OTP_TOKEN_TTL_SECONDS = 10 * 60;
