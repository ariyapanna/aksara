# Aksara Backend — Panduan Integrasi

Backend untuk aplikasi **self-service library** Aksara: mahasiswa meminjam dan mengembalikan buku sendiri di kiosk. Dokumen ini ditujukan untuk tim IoT yang ingin memahami kontrak antara perangkat, backend, dan aplikasi kiosk, lalu membuat implementasi alurnya sendiri.

- Spesifikasi mesin-baca (OpenAPI 3): [`openapi.yaml`](./openapi.yaml), juga disajikan di `GET /openapi.yaml`.
- Implementasi referensi sisi perangkat: [`../gateway/rfid_gateway.py`](../gateway/rfid_gateway.py).
- Implementasi referensi sisi kiosk: [`../pemustaka`](../pemustaka) (React Native).

> Semua yang tertulis di sini dibaca dari kode. Bagian yang belum diuji dengan perangkat asli ditandai eksplisit di [Catatan dan batasan](#14-catatan-dan-batasan).

---

## Daftar isi

1. [Arsitektur](#1-arsitektur)
2. [Akses ke backend](#2-akses-ke-backend)
3. [Konvensi API](#3-konvensi-api)
4. [Kontrak perangkat IoT](#4-kontrak-perangkat-iot)
5. [Alur peminjaman](#5-alur-peminjaman)
6. [Alur pengembalian](#6-alur-pengembalian)
7. [Verifikasi visual buku](#7-verifikasi-visual-buku)
8. [OTP email](#8-otp-email)
9. [Referensi endpoint](#9-referensi-endpoint)
10. [Event realtime (SSE)](#10-event-realtime-sse)
11. [Kode error](#11-kode-error)
12. [Model data](#12-model-data)
13. [Konfigurasi](#13-konfigurasi)
14. [Catatan dan batasan](#14-catatan-dan-batasan)
15. [Mencoba tanpa perangkat keras](#15-mencoba-tanpa-perangkat-keras)

---

## 1. Arsitektur

```
┌──────────────────────────┐        ┌───────────────────────────────────────┐
│ Raspberry Pi (gateway)   │        │ Backend (Express 5 + TypeScript)      │
│  - 2 reader RFID MFRC522 │─HTTP──▶│  /rfid  /captures  /loans  /returns   │
│  - webcam                │◀─SSE───│  /otp   /students  /books  /chatbot   │
└──────────────────────────┘        │                                       │
                                    │  vision (OpenCV WASM) · mailer (SMTP) │
┌──────────────────────────┐        │  PostgreSQL + pgvector · folder uploads│
│ Aplikasi kiosk           │─HTTP──▶│                                       │
│ (pemustaka)              │◀─SSE───│                                       │
└──────────────────────────┘        └───────────────────────────────────────┘
```

Pembagian tugas:

| Pihak | Tugas |
|---|---|
| **Perangkat (Pi)** | Membaca tag RFID dan mengirim event. Memotret saat diminta. Tidak memutuskan apa pun tentang peminjaman. |
| **Backend** | Satu-satunya sumber kebenaran. Menyimpan buku yang sedang terbaca, memverifikasi, dan mencatat transaksi. |
| **Kiosk** | UI mahasiswa: scan QR, OTP, minta foto, lalu memanggil API peminjaman/pengembalian. |

Prinsip: **RFID menjawab "tag apa yang ada di reader"; foto menjawab "apakah buku fisiknya memang itu".** Tag bisa dipindah ke buku lain, jadi keduanya dipakai bersama.

Struktur kode (`src/`):

```
config/            env.ts, constants.ts
infrastructure/    database (pg), events (SSE), mail (SMTP)
shared/            AppError, middleware (deviceAuth, errorHandler), validation
modules/
  rfid/ captures/ photos/ loans/ students/ otp/ books/ chatbot/ vision/
```

Tiap modul berlapis `routes → controller → services → repository`.

---

## 2. Akses ke backend

Backend dijalankan dan dikelola oleh pemilik server. Tim IoT hanya membutuhkan dua hal dari mereka:

| Yang dibutuhkan | Keterangan |
|---|---|
| **Alamat dasar (base URL)** | Mis. `http://<alamat-server>:3000`. Semua path di dokumen ini relatif terhadap alamat itu. Cek hidup: `GET /health` → `{"status":"ok"}`. |
| **Device key** | Nilai rahasia untuk header `x-device-key` pada endpoint perangkat (ditandai 🔑). Simpan di konfigurasi perangkat, jangan di-commit ke repositori. |

Hal-hal yang perlu diperhatikan saat perangkat terhubung lewat jaringan:

- **Stream SSE** (`GET /rfid/events/stream`) adalah koneksi HTTP yang terbuka lama. Bila ada reverse proxy di depan backend, timeout baca/idle-nya harus **lebih dari 60 detik** (backend mengirim `ping` tiap 20 detik) dan buffering respons harus dimatikan. Backend sudah mengirim header `X-Accel-Buffering: no` untuk nginx.
- Foto dan sampul disimpan di server; tim IoT tidak perlu menyiapkan penyimpanan apa pun.
- Bila **buku contoh** di database memakai sampul placeholder (`https://placehold.co/…`), buku itu **tidak akan cocok** dengan buku fisik mana pun saat verifikasi visual aktif. Pastikan buku yang dipakai untuk uji punya `coverImageUrl` berupa foto sampul asli (lihat [bagian 7](#7-verifikasi-visual-buku)).
- Untuk uji awal tanpa kamera dan email, minta pemilik server mengatur `VISION_MODE=off` dan `OTP_MODE=off` pada lingkungan uji ([bagian 15](#15-mencoba-tanpa-perangkat-keras)).

---

## 3. Konvensi API

**Format**: JSON (`Content-Type: application/json`), kecuali unggah gambar yang berupa byte mentah. Batas body JSON 16 KB; gambar 5 MB.

**Autentikasi perangkat**: header `x-device-key: <DEVICE_API_KEY>`. Hanya dicek pada endpoint yang ditandai 🔑 di [bagian 9](#9-referensi-endpoint). Bila `DEVICE_API_KEY` kosong, pengecekan dilewati (mode development). Endpoint lain **tidak punya autentikasi** (lihat [catatan](#14-catatan-dan-batasan)).

**Format error** seragam:

```json
{
  "error": {
    "code": "BOOK_IDENTITY_MISMATCH",
    "message": "Buku di foto tidak sesuai dengan tag RFID yang terbaca: Dasar-Dasar Basis Data",
    "details": { "...": "opsional, tergantung kode" }
  }
}
```

Klien sebaiknya memakai `error.code` untuk logika dan menampilkan `error.message` ke pengguna (sudah berbahasa Indonesia). `details` hanya ada pada sebagian kode (mis. hasil verifikasi per buku, `retryAfterSeconds`, `remainingAttempts`).

**Status code**: `200`/`201` sukses; `400` validasi; `401` OTP/perangkat; `404` tidak ditemukan; `409` konflik keadaan; `422` aturan bisnis ditolak; `429` dibatasi; `502`/`503`/`504` layanan pendukung bermasalah.

---

## 4. Kontrak perangkat IoT

Ada tiga hal yang harus dilakukan perangkat.

### 4.1 Mengirim event RFID — `POST /rfid/events` 🔑

```json
{
  "eventId":   "b3f1c1de-…",
  "readerId":  "RFID-1",
  "uid":       "724CCCF5",
  "eventType": "TAG_DETECTED",
  "timestamp": "2026-11-22T03:15:00.123+00:00"
}
```

| Field | Aturan |
|---|---|
| `eventId` | Wajib, string unik per event (UUID). Dipakai untuk **idempotensi**: event dengan `eventId` yang sudah pernah diproses dijawab `duplicate: true` tanpa efek. Backend mengingat 5000 id terakhir (di memori). |
| `readerId` | Wajib. Nama reader. Penting: backend mencatat reader pertama yang mendeteksi tag dan memakainya untuk mencocokkan posisi buku di foto ([bagian 7](#73-urutan-reader-opsional)). |
| `uid` | Wajib, heksadesimal (`0-9A-Fa-f`). Backend mengubahnya ke huruf besar. |
| `eventType` | `TAG_DETECTED` atau `TAG_REMOVED`. `type` diterima sebagai alias. |
| `timestamp` | Opsional, string (disarankan ISO 8601). Bila kosong, backend memakai waktu sekarang. |

Respons `200`:

```json
{ "received": true, "registered": true }
{ "received": true, "duplicate": true }
```

`registered: false` berarti UID tidak terdaftar di tabel `books` (event tetap diterima). Payload tidak valid → `400 INVALID_RFID_EVENT`; kunci salah → `401 DEVICE_UNAUTHORIZED`.

**Perilaku yang perlu diketahui perangkat:**

- Backend menyimpan *UID → set reader yang sedang mendeteksinya*. Satu tag yang terbaca oleh dua reader sekaligus baru dianggap hilang bila **kedua** reader sudah mengirim `TAG_REMOVED`.
- `TAG_DETECTED` berulang dari reader yang sama aman (diabaikan setelah yang pertama).
- Gunakan **debounce** di sisi perangkat. Referensi: tag baru dikonfirmasi setelah 2 pembacaan konsisten (`STABLE_READS = 2`), dianggap diangkat setelah 0,35 detik tak terbaca (`REMOVED_TIMEOUT`).
- **Kirim ulang bila gagal jaringan/5xx, jangan kirim ulang bila 4xx** (payload atau kunci salah, mengulang tak akan membantu). Karena ada idempotensi, mengirim ulang dengan `eventId` yang sama aman. Referensi memakai antrean dan mencoba lagi tiap 1 detik.
- Proses HTTP dipisah dari loop polling reader agar pembacaan tidak tertahan.

### 4.2 Mendengarkan permintaan foto — `GET /rfid/events/stream`

Server-Sent Events. Perangkat membuka stream ini terus-menerus dan menunggu event `capture_requested`:

```
event: capture_requested
data: {"captureId":"6f0c2f4e-…"}
```

Saat event datang, perangkat memotret dan mengunggah (4.3). Hal yang perlu ditangani:

- Backend mengirim event `ping` tiap **20 detik**. Anggap koneksi mati bila tidak ada data apa pun selama ~60 detik, lalu sambung ulang (referensi: timeout baca 60 detik, ulang setelah 2 detik).
- Stream yang sama juga berisi event lain (`book_added`, dst.). Perangkat cukup mengabaikan yang bukan `capture_requested`.
- Event tidak diputar ulang: permintaan foto yang terlewat saat koneksi putus tidak akan dikirim lagi, dan aplikasi akan menerima timeout 10 detik.

### 4.3 Mengunggah foto — `POST /captures/{captureId}/photo` 🔑

Body adalah **byte gambar mentah**, bukan multipart. Header `Content-Type: image/*`.

```bash
curl -X POST http://BACKEND:3000/captures/<captureId>/photo \
  -H 'x-device-key: <kunci>' -H 'Content-Type: image/jpeg' \
  --data-binary @foto.jpg
```

- Format yang diterima: JPEG, PNG, WebP. Tipe dideteksi dari **byte awal file**, bukan header, jadi `Content-Type` yang salah tidak membantu file yang bukan gambar (`415 UNSUPPORTED_IMAGE`).
- Maksimal 5 MB.
- `404 CAPTURE_NOT_FOUND` bila `captureId` tidak dikenal atau sudah lewat 10 detik.
- Respons `201`: `{ "photoPath": "/uploads/<uuid>.jpg" }`.
- Foto yang masuk lewat endpoint ini otomatis dicatat sebagai **foto terpercaya** (kamera perangkat). Hanya foto seperti ini yang diterima sebagai bukti pinjam/kembali.

Referensi memotret dengan resolusi 1280×720, membuang 8 frame awal agar auto-exposure stabil, kualitas JPEG 85.

**Batas waktu penting:** backend menunggu foto maksimal **10 detik** (`CAPTURE_TIMEOUT_MS`) sejak aplikasi meminta. Pemotretan dan unggahan harus selesai dalam waktu itu; selebihnya aplikasi menerima `504 CAPTURE_TIMEOUT`.

---

## 5. Alur peminjaman

```mermaid
sequenceDiagram
    autonumber
    participant M as Mahasiswa
    participant K as Kiosk
    participant B as Backend
    participant P as Pi (reader + kamera)

    M->>K: Scan QR (NIM)
    K->>B: GET /students/:nim
    B-->>K: data mahasiswa + sisa kuota
    M->>P: Letakkan buku di reader
    P->>B: POST /rfid/events (TAG_DETECTED)
    B-->>K: SSE book_added
    M->>K: Konfirmasi pinjam
    K->>B: POST /otp/send {nim}
    B-->>M: Email berisi kode 6 digit
    M->>K: Ketik kode
    K->>B: POST /otp/verify {nim, code}
    B-->>K: otpToken
    K->>B: POST /captures
    B-->>P: SSE capture_requested {captureId}
    P->>B: POST /captures/:id/photo (byte gambar)
    B-->>K: {photoPath}
    K->>B: POST /loans {nim, uids, photoPath, otpToken}
    Note over B: cek foto, RFID, verifikasi visual, lalu transaksi DB
    B-->>K: 201 LoanResult
    B-->>K: SSE loan_completed, book_updated
```

### Urutan pemeriksaan di `POST /loans`

```json
{
  "nim": "2310101023",
  "uids": ["724CCCF5", "7F10D20F"],
  "photoPath": "/uploads/6f0c….jpg",
  "otpToken": "9d2c…"
}
```

| # | Pemeriksaan | Gagal → |
|---|---|---|
| 1 | `otpToken` ada (bila `OTP_MODE=enforce`) | `401 OTP_REQUIRED` |
| 2 | `photoPath` valid dan filenya ada | `400 INVALID_PHOTO` |
| 3 | Foto wajib ada, berasal dari `/captures`, dan belum dipakai transaksi lain (bila `VISION_MODE=enforce`) | `400 PHOTO_REQUIRED` / `PHOTO_NOT_FROM_CAMERA`, `409 PHOTO_ALREADY_USED` |
| 4 | Semua UID sedang terdeteksi di reader | `409 BOOK_NOT_DETECTED` |
| 5 | **Verifikasi visual**: buku di foto cocok dengan sampul buku pada tag | `422 BOOK_IDENTITY_MISMATCH` / `BOOK_VERIFICATION_FAILED`, `503 VISION_UNAVAILABLE` |
| 6 | *Transaksi DB:* mahasiswa ada; token OTP dikonsumsi; buku dikunci | `404 STUDENT_NOT_FOUND`, `401 OTP_TOKEN_INVALID` |
| 7 | Semua tag terdaftar | `404 BOOK_NOT_REGISTERED` |
| 8 | Tidak ada buku yang sedang dipinjam | `409 BOOK_ALREADY_BORROWED` |
| 9 | Kuota (maks. **2** pinjaman aktif per mahasiswa) | `422 LOAN_LIMIT_EXCEEDED` |
| 10 | Simpan `loans` + `loan_items` (jatuh tempo = sekarang + `LOAN_DURATION_DAYS`) | – |

Catatan desain:

- Verifikasi visual (langkah 5) sengaja berjalan **sebelum** transaksi dibuka karena berat dan tidak boleh menahan kunci baris database.
- Token OTP dikonsumsi **di dalam** transaksi (langkah 6). Bila peminjaman gagal setelahnya, transaksi di-rollback dan token **tidak hangus**. Penolakan di langkah 1–5 juga tidak menyentuh token. Klien boleh mencoba lagi dengan token yang sama (berlaku 10 menit).
- Di level database, satu buku fisik hanya boleh punya satu peminjaman aktif (unique index `loan_items_one_active_per_book`). Dua peminjaman bersamaan atas buku yang sama menghasilkan `409 BOOK_ALREADY_BORROWED`.

Respons `201`:

```json
{
  "loanId": "…",
  "nim": "2310101023",
  "loanedAt": "2026-11-22T03:20:00.000Z",
  "dueAt":    "2026-11-29T03:20:00.000Z",
  "photoPath": "/uploads/6f0c….jpg",
  "books": [
    { "bookId": "…", "uid": "724CCCF5", "title": "…", "author": "…" }
  ]
}
```

Setelah commit, backend menandai buku itu sebagai dipinjam pada tampilan realtime (`book_updated`) dan menyiarkan `loan_completed`.

---

## 6. Alur pengembalian

Dua langkah. Langkah 1 opsional namun dipakai kiosk untuk memberi umpan balik sebelum menyimpan.

```mermaid
sequenceDiagram
    autonumber
    participant K as Kiosk
    participant B as Backend
    participant P as Pi

    K->>B: GET /students/:nim/loans
    B-->>K: pinjaman aktif (loanItemId, buku, jatuh tempo)
    Note over K: mahasiswa memilih buku, meletakkannya di reader
    P->>B: POST /rfid/events (TAG_DETECTED)
    K->>B: POST /returns/check {nim, loanItemIds}
    B-->>K: items[].detected, allDetected
    K->>B: POST /captures
    B-->>P: SSE capture_requested
    P->>B: POST /captures/:id/photo
    B-->>K: {photoPath}
    K->>B: POST /returns {nim, loanItemIds, photoPath}
    Note over B: identitas menghalangi, kondisi hanya dicatat
    B-->>K: 200 ReturnResult (conditionChecks, needsReview)
    B-->>K: SSE return_completed
```

### `POST /returns/check`

Body `{ "nim", "loanItemIds": ["…"] }`. Mengembalikan tiap buku dengan `detected` (sedang terbaca RFID atau tidak) dan `allDetected`. Hanya membaca; tidak mengubah apa pun. `404 LOAN_ITEM_NOT_FOUND` bila ada id yang bukan pinjaman aktif mahasiswa itu.

### `POST /returns`

Body `{ "nim", "loanItemIds": [...], "photoPath" }`.

| # | Pemeriksaan | Gagal → |
|---|---|---|
| 1 | `photoPath` valid, dari kamera, belum dipakai (bila `VISION_MODE=enforce`) | `400` / `409` seperti peminjaman |
| 2 | Semua `loanItemIds` adalah pinjaman aktif mahasiswa itu | `404 LOAN_ITEM_NOT_FOUND` |
| 3 | Semua buku terpilih sedang terbaca RFID | `409 BOOK_NOT_DETECTED` |
| 4 | **Verifikasi identitas** (sampul vs foto) | `422 BOOK_IDENTITY_MISMATCH` / `BOOK_VERIFICATION_FAILED` |
| 5 | **Cek kondisi** vs foto saat dipinjam | *tidak pernah menolak* |
| 6 | Transaksi DB: kunci, cek ulang, isi `returned_at`, simpan hasil cek kondisi | – |

Perbedaan penting dengan peminjaman: **pengembalian tidak memakai OTP** dan boleh **sebagian** (mengembalikan 1 dari 2 buku yang dipinjam bersamaan).

Respons `200` (ringkas):

```json
{
  "returnId": "…",
  "returnedAt": "…",
  "photoPath": "/uploads/….jpg",
  "books": [ { "loanItemId": "…", "title": "…", "dueAt": "…", "overdue": false } ],
  "conditionChecks": [
    {
      "loanItemId": "…", "bookId": "…", "title": "…",
      "status": "DIFFERENCE_DETECTED",
      "ssim": 95, "differenceCount": 1,
      "evidencePath": "/uploads/….jpg",
      "note": null
    }
  ],
  "needsReview": true
}
```

`conditionChecks[].status`:

| Status | Arti |
|---|---|
| `OK` | Tidak ada perbedaan visual berarti. |
| `DIFFERENCE_DETECTED` | Ada perbedaan. `evidencePath` menunjuk foto dengan lingkaran merah di titik perbedaan. |
| `UNAVAILABLE` | Tidak bisa dibandingkan (mis. pinjaman lama tanpa foto, foto tidak bisa disejajarkan). Lihat `note`. |

Hasil juga disimpan di tabel `return_condition_checks` dan dikirim lewat SSE `return_completed`. **Belum ada endpoint untuk membacanya setelah transaksi selesai** (lihat [catatan](#14-catatan-dan-batasan)).

---

## 7. Verifikasi visual buku

Berjalan **di dalam backend** (OpenCV.js/WASM + `sharp`), bukan layanan terpisah. Kodenya ada di `src/modules/vision/`.

### 7.1 Cara kerja singkat

1. **Isolasi buku**: foto diperkecil (sisi terpanjang 1280), lalu dicari kontur buku (blur → Canny → closing → kontur luar). Hanya `N` kontur terbesar yang dipakai, `N` = jumlah buku yang diharapkan.
2. **Sampul referensi** diunduh dari `books.cover_image_url` dan di-cache di disk (`COVER_CACHE_DIR`, default `cache/covers/`).
3. **Pencocokan**: fitur ORB sampul dibandingkan dengan tiap crop, dengan ratio test dan verifikasi geometri RANSAC. Skornya adalah jumlah *inlier*. Buku dianggap cocok bila skor ≥ `VISION_MIN_IDENTITY_INLIERS` (default **50**).
4. **Penugasan**: tiap buku dipasangkan ke satu crop berbeda dengan total skor terbesar, jadi 1 buku, 2 buku, atau pengembalian sebagian ikut bekerja.
5. **Kondisi** (pengembalian saja): crop buku di foto pinjam dan foto kembali disejajarkan (homography), lalu dihitung SSIM dan area selisih.

### 7.2 Syarat pemotretan (penting bagi tim IoT)

Kualitas hasil hampir sepenuhnya ditentukan oleh foto. Praktik yang disarankan:

- **Buku terpisah.** Buku yang saling menempel akan menyatu menjadi satu kontur, dan backend melaporkan `BOOK_VERIFICATION_FAILED` ("kamera hanya mendeteksi N dari M buku").
- **Seluruh buku terlihat di bingkai**, menghadap kamera (sampul depan), tidak tertutup tangan.
- **Latar polos dan kontras** dengan buku. Latar bertekstur atau garis tepi meja menghasilkan kontur liar.
- Tiap buku sebaiknya memenuhi sekitar **1% sampai 60%** luas bingkai, dengan rasio lebar/tinggi 0,3 sampai 3.
- **Kamera dan posisinya tetap** antara peminjaman dan pengembalian, dengan pencahayaan sekonsisten mungkin. Cek kondisi membandingkan dua foto dan sensitif terhadap bayangan serta pergeseran.
- Foto diambil **saat buku berada di reader**, karena itu yang diverifikasi terhadap tag.
- **`cover_image_url` harus foto sampul asli**. Sampul placeholder (seperti pada data seed) tidak akan pernah cocok.

### 7.3 Urutan reader (opsional)

Secara bawaan buku dicocokkan ke crop mana pun yang paling cocok (mode `assignment`). Bila dua buku ditukar tag-nya **di antara keduanya**, himpunan buku tetap sama sehingga tidak terdeteksi.

Untuk menangkap kasus itu, isi urutan reader dari **kiri ke kanan pada foto**:

```
VISION_READER_ORDER=RFID-1,RFID-2
```

Nama harus sama dengan `readerId` yang dikirim perangkat. Mode berubah menjadi `positional` (buku pada reader pertama dicocokkan ke crop paling kiri, dst.) dan hanya berlaku bila jumlah crop sama dengan jumlah buku. Bila kamera terpasang terbalik, urutannya juga harus dibalik. Salah urut akan menolak semua peminjaman dua buku.

### 7.4 Hasil verifikasi

Pada `422`, `error.details` berisi:

```json
{
  "allVerified": false,
  "mode": "assignment",
  "detectedBooks": 2,
  "expectedBooks": 2,
  "books": [
    { "uid": "724CCCF5", "bookId": "…", "title": "…", "verified": true,  "inliers": 406 },
    { "uid": "7F10D20F", "bookId": "…", "title": "…", "verified": false, "inliers": 14,
      "note": "Sampul tidak cocok dengan buku di foto" }
  ]
}
```

Setiap verifikasi juga dicetak di log backend (`[VISION] identitas …`) lengkap dengan skor, yang berguna untuk menyetel ambang.

### 7.5 Kebijakan

- **Identitas menghalangi**; **kondisi hanya memberi peringatan** (metodenya sensitif terhadap bayangan dan posisi).
- **Fail-closed** untuk identitas: bila sampul tidak bisa diunduh atau OpenCV gagal, transaksi ditolak `503 VISION_UNAVAILABLE`. Cek kondisi sebaliknya hanya berstatus `UNAVAILABLE`.
- **Satu foto = satu transaksi**, dan hanya foto dari `/captures` yang diterima. `POST /photos` terbuka untuk siapa saja, jadi foto dari sana ditolak (`PHOTO_NOT_FROM_CAMERA`) agar foto sampul tidak bisa dipakai sebagai "bukti".
- `VISION_MODE=off` mematikan seluruhnya: foto menjadi opsional dan tidak ada verifikasi.

**Angka pada pengukuran awal** (12 sampul sintetis, bukan foto asli): pasangan sampul salah median 12 inlier, p99 44, maksimum 48; pasangan benar 300–492 pada kondisi normal dan minimum 56 pada kondisi gelap, blur, dan JPEG kasar. Ambang 50 belum dikalibrasi dengan foto Pi yang sebenarnya.

---

## 8. OTP email

OTP hanya dipakai pada **peminjaman**.

| Endpoint | Body | Hasil |
|---|---|---|
| `POST /otp/send` | `{ "nim" }` | `{ email (ter-mask), expiresInSeconds: 300, resendAfterSeconds: 30 }` |
| `POST /otp/verify` | `{ "nim", "code" }` (6 digit) | `{ otpToken, expiresInSeconds: 600 }` |

Aturan:

- Kode 6 digit dikirim ke `students.email`, berlaku **5 menit**. Hanya hash-nya yang disimpan.
- Jeda minimal **30 detik** antar permintaan (`429 OTP_COOLDOWN`, `details.retryAfterSeconds`), maksimal **5 pengiriman per jam** per mahasiswa (`429 OTP_RATE_LIMITED`).
- Salah memasukkan kode **5 kali** menghanguskan kode itu (`429 OTP_TOO_MANY_ATTEMPTS`); `OTP_INVALID` menyertakan `details.remainingAttempts`.
- Bila email gagal terkirim: `502 OTP_SEND_FAILED`, dan jatah kirim ulang tidak terpakai.
- `otpToken` berlaku **10 menit**, **sekali pakai**, terikat ke satu mahasiswa, dan wajib dikirim ke `POST /loans`.
- `OTP_MODE=off` membuat `/loans` tidak mewajibkan token (untuk uji lewat Postman). Endpoint OTP tetap berfungsi.

**Pengiriman email** memakai SMTP (nodemailer), jadi penyedia bebas dipilih lewat `.env`. **Bila `SMTP_HOST` kosong, email tidak dikirim** dan seluruh isinya, termasuk kode OTP, dicetak di log backend. Itu cukup untuk development, tetapi mahasiswa tidak akan menerima apa pun.

Contoh konfigurasi (nilai asli jangan di-commit):

```
SMTP_HOST=smtp-relay.brevo.com
SMTP_PORT=587
SMTP_USER=<login SMTP>
SMTP_PASS=<SMTP key>
MAIL_FROM=Aksara Library <alamat-terverifikasi@domain.com>
```

Penyedia SMTP gratis yang dipertimbangkan (batas dapat berubah, cek halaman resminya): Brevo (sekitar 300 email/hari), Gmail dengan *app password* (sekitar 500 penerima/24 jam), Resend (100/hari), Mailtrap (150/hari untuk pengiriman).

---

## 9. Referensi endpoint

🔑 = butuh header `x-device-key` (bila `DEVICE_API_KEY` diisi).

### Sistem

| Method | Path | Keterangan |
|---|---|---|
| GET | `/health` | Cek hidup |
| GET | `/openapi.yaml` | Spesifikasi OpenAPI |
| GET | `/uploads/{file}` | Berkas foto (foto bukti, foto perbedaan kondisi) |

### RFID dan perangkat

| Method | Path | Keterangan |
|---|---|---|
| POST 🔑 | `/rfid/events` | Event tag dari perangkat ([4.1](#41-mengirim-event-rfid--post-rfidevents-)) |
| GET | `/rfid/books/active` | Buku yang sedang terbaca di reader: `{ books: ActiveBook[] }` |
| GET | `/rfid/events/stream` | Stream SSE ([bagian 10](#10-event-realtime-sse)) |
| POST | `/captures` | Aplikasi meminta foto; **menggantung** hingga foto tiba (maks. 10 dtk). `201 { photoPath }`, atau `504 CAPTURE_TIMEOUT` |
| POST 🔑 | `/captures/{captureId}/photo` | Perangkat mengunggah foto ([4.3](#43-mengunggah-foto--post-capturescaptureidphoto-)) |
| POST | `/photos` | Unggah gambar mentah. **Tidak dipercaya** sebagai bukti transaksi bila `VISION_MODE=enforce` |

### Mahasiswa, OTP, transaksi

| Method | Path | Keterangan |
|---|---|---|
| GET | `/students/{nim}` | `{ student, loanStatus }`. `nim` = isi QR. `loanStatus`: `activeLoans`, `activeCount`, `maxLoans`, `remainingQuota`, `canBorrow` |
| GET | `/students/{nim}/loans` | `{ student, loans }`: pinjaman aktif |
| POST | `/otp/send` | [Bagian 8](#8-otp-email) |
| POST | `/otp/verify` | [Bagian 8](#8-otp-email) |
| POST | `/loans` | Pinjam ([bagian 5](#5-alur-peminjaman)), `201` |
| POST | `/returns/check` | Cek buku yang akan dikembalikan, `200` |
| POST | `/returns` | Kembalikan ([bagian 6](#6-alur-pengembalian)), `200` |

### Katalog buku

| Method | Path | Keterangan |
|---|---|---|
| GET | `/books?q=&limit=&offset=` | `q` mencari judul/penulis (ILIKE) atau ISBN persis. `limit` 1–100 (bawaan 20) |
| GET | `/books/{id}` | Detail satu buku (UUID) |
| POST 🔑 | `/books` | Tambah buku, `201` |
| PATCH 🔑 | `/books/{id}` | Ubah sebagian field |
| DELETE 🔑 | `/books/{id}` | `204`. Ditolak `409 BOOK_HAS_LOAN_HISTORY` bila pernah dipinjam |

Field buku: wajib `rfidUid` (hex, disimpan huruf besar), `title`, `author`, `isbn` (ISBN-10/13, tanda hubung dibuang), `coverImageUrl` (URL http/https). Opsional: `description`, `subjects`, `publisher`, `publishYear`, `language`, `pageCount`, `shelfLocation`. Satu baris `books` = **satu buku fisik dengan satu tag RFID**; dua salinan judul yang sama adalah dua baris dengan UID berbeda.

Menambah atau mengubah buku otomatis membuat embedding chatbot. Bila itu gagal (mis. kunci Gemini kosong), buku tetap tersimpan dengan `indexed: false`.

### Chatbot pencarian buku

Opsional; butuh `GEMINI_API_KEY`. Tanpa itu endpoint membalas `503 CHATBOT_NOT_CONFIGURED`.

| Method | Path | Keterangan |
|---|---|---|
| POST | `/chatbot/search` | `{ query, limit?, filters? }`: pencarian semantik tanpa LLM |
| POST | `/chatbot/chat` | `{ message (≤500 karakter), sessionId? }`: tanya-jawab dengan konteks percakapan |
| DELETE | `/chatbot/sessions/{sessionId}` | Reset sesi (panggil saat mahasiswa selesai) |

---

## 10. Event realtime (SSE)

`GET /rfid/events/stream` dipakai kiosk dan perangkat. Setiap koneksi baru langsung menerima satu event `snapshot`.

| Event | Data | Kapan |
|---|---|---|
| `snapshot` | `{ books: ActiveBook[] }` | Sekali, saat terhubung |
| `book_added` | `ActiveBook` | Tag terdaftar pertama kali terdeteksi |
| `book_removed` | `{ uid, copyId }` | Tag sudah diangkat dari semua reader |
| `book_updated` | `ActiveBook` | Status pinjam berubah saat buku masih di reader |
| `capture_requested` | `{ captureId }` | Aplikasi meminta foto |
| `loan_completed` | `LoanResult` | Peminjaman tersimpan |
| `return_completed` | `ReturnResult` | Pengembalian tersimpan (memuat `conditionChecks`, `needsReview`) |
| `ping` | `{}` | Tiap 20 detik; untuk mendeteksi koneksi mati |

`ActiveBook`:

```json
{
  "uid": "724CCCF5",
  "copyId": "<books.id>",
  "title": "…", "author": "…", "isbn": "…", "coverUrl": "…",
  "isBorrowed": false,
  "readerId": "RFID-1",
  "detectedAt": "2026-11-22T03:15:00.123+00:00"
}
```

Event tidak disimpan dan tidak diputar ulang. Klien yang baru terhubung (atau tersambung ulang) mendapat keadaan terkini dari `snapshot`.

Keep-alive: server menutup koneksi menganggur setelah 65 detik. Klien Android sebelumnya bermasalah dengan koneksi basi, sehingga `keepAliveTimeout` dinaikkan di `server.ts`.

---

## 11. Kode error

| Kode | HTTP | Penyebab |
|---|---|---|
| `VALIDATION_ERROR` | 400 | Field wajib kosong atau tidak valid |
| `INVALID_JSON` | 400 | Body bukan JSON |
| `PAYLOAD_TOO_LARGE` | 413 | Body melebihi batas |
| `NOT_FOUND` | 404 | Endpoint tidak ada |
| `INTERNAL_SERVER_ERROR` | 500 | Kesalahan tak terduga |
| `DEVICE_UNAUTHORIZED` | 401 | `x-device-key` salah |
| `INVALID_RFID_EVENT` | 400 | Payload event RFID tidak valid |
| `STUDENT_NOT_FOUND` | 404 | NIM tidak ada |
| `BOOK_NOT_FOUND` | 404 | Buku tidak ada |
| `BOOK_NOT_REGISTERED` | 404 | Tag tidak terdaftar pada buku mana pun |
| `LOAN_ITEM_NOT_FOUND` | 404 | Bukan pinjaman aktif mahasiswa itu |
| `BOOK_NOT_DETECTED` | 409 | Buku belum terbaca di reader |
| `BOOK_ALREADY_BORROWED` | 409 | Buku sedang dipinjam |
| `LOAN_LIMIT_EXCEEDED` | 422 | Melebihi kuota 2 buku |
| `INVALID_PHOTO` | 400 | `photoPath` tidak valid atau file tidak ada; atau body bukan gambar |
| `UNSUPPORTED_IMAGE` | 415 | Bukan JPEG/PNG/WebP |
| `PHOTO_REQUIRED` | 400 | Foto wajib (verifikasi aktif) |
| `PHOTO_NOT_FROM_CAMERA` | 400 | Foto tidak lewat `/captures` |
| `PHOTO_ALREADY_USED` | 409 | Foto sudah dipakai transaksi lain |
| `CAPTURE_TIMEOUT` | 504 | Perangkat tidak mengirim foto dalam 10 detik |
| `CAPTURE_NOT_FOUND` | 404 | `captureId` tidak dikenal/kedaluwarsa |
| `BOOK_IDENTITY_MISMATCH` | 422 | Buku di foto tidak sesuai dengan tag (`details` = hasil verifikasi) |
| `BOOK_VERIFICATION_FAILED` | 422 | Kamera tidak berhasil mengisolasi semua buku |
| `VISION_UNAVAILABLE` | 503 | Verifikasi tidak bisa dijalankan (sampul tak terunduh, OpenCV error) |
| `OTP_REQUIRED` | 401 | `otpToken` tidak dikirim |
| `OTP_TOKEN_INVALID` | 401 | Token salah, kedaluwarsa, atau sudah dipakai |
| `OTP_NOT_FOUND` | 400 | Belum ada kode OTP aktif |
| `OTP_EXPIRED` | 400 | Kode kedaluwarsa |
| `OTP_INVALID` | 400 | Kode salah (`details.remainingAttempts`) |
| `OTP_TOO_MANY_ATTEMPTS` | 429 | Percobaan habis |
| `OTP_COOLDOWN` | 429 | Terlalu cepat meminta (`details.retryAfterSeconds`) |
| `OTP_RATE_LIMITED` | 429 | Lebih dari 5 pengiriman per jam |
| `OTP_SEND_FAILED` | 502 | Email gagal dikirim |
| `RFID_UID_ALREADY_REGISTERED` | 409 | UID sudah dipakai buku lain |
| `ISBN_ALREADY_REGISTERED` | 409 | ISBN sudah dipakai buku lain |
| `BOOK_HAS_LOAN_HISTORY` | 409 | Buku pernah dipinjam, tidak bisa dihapus |
| `CHATBOT_NOT_CONFIGURED` | 503 | `GEMINI_API_KEY` kosong |
| `CHATBOT_BUSY` | 429 | Kuota Gemini habis |
| `CHATBOT_LLM_FAILED` | 502 | Panggilan LLM gagal |

---

## 12. Model data

```
students            id, nim (unik), name, email, created_at
books               id, rfid_uid (unik), title, author, isbn (unik), cover_image_url,
                    description, subjects, publisher, publish_year, language,
                    page_count, shelf_location, created_at, updated_at
book_embeddings     book_id, kind ('text'|'cover'), document, content_hash, embedding halfvec(3072)
loans               id, student_id, loaned_at, due_at, photo_path
returns             id, student_id, returned_at, photo_path
loan_items          id, loan_id, book_id, return_id, returned_at
                    (returned_at NULL = masih dipinjam)
captured_photos     photo_path (PK), created_at          ← foto terpercaya dari kamera
return_condition_checks
                    id, return_id, loan_item_id, status, ssim_score,
                    difference_count, evidence_path, note, created_at
otp_challenges      id, student_id, code_hash, expires_at, attempts,
                    verified_at, token_hash, token_expires_at, consumed_at, created_at
```

Relasi dan aturan penting:

- Satu `loan` bisa berisi beberapa `loan_items`; satu `return` juga. Pengembalian boleh sebagian.
- **Status "dipinjam"** diturunkan dari `loan_items.returned_at IS NULL`, tidak disimpan di `books`.
- Unique index parsial `loan_items_one_active_per_book` menjamin satu peminjaman aktif per buku walau ada request bersamaan.
- Foto bukti disimpan sebagai berkas di `UPLOAD_DIR` (bawaan `uploads/`); tabel hanya menyimpan path-nya.

---

## 13. Konfigurasi

Diatur oleh pemilik server lewat variabel environment kontainer (berkas `.env`, contoh: `.env.example`). Tim IoT umumnya hanya perlu mengetahui nilai yang memengaruhi perilaku perangkat: `DEVICE_API_KEY`, `VISION_*`, dan `OTP_MODE`.

| Variabel | Bawaan | Fungsi |
|---|---|---|
| `PORT` | `3000` | Port server |
| `DB_HOST` `DB_PORT` `DB_USER` `DB_PASSWORD` `DB_NAME` | `localhost` `5432` – – – | Koneksi aplikasi ke PostgreSQL |
| `DATABASE_URL` | – | Dipakai **hanya** oleh migrasi; pada Docker disusun otomatis dari `DB_*` |
| `DEVICE_API_KEY` | kosong | Kunci header `x-device-key`. Kosong = tanpa autentikasi perangkat |
| `LOAN_DURATION_DAYS` | `7` | Lama peminjaman |
| `UPLOAD_DIR` | `uploads` | Folder penyimpanan foto |
| `VISION_MODE` | `enforce` | `enforce` / `off` |
| `VISION_READER_ORDER` | kosong | Urutan reader kiri ke kanan, mis. `RFID-1,RFID-2` |
| `VISION_MIN_IDENTITY_INLIERS` | `50` | Ambang kecocokan sampul |
| `COVER_CACHE_DIR` | `cache/covers` | Cache sampul yang diunduh |
| `OTP_MODE` | `enforce` | `enforce` / `off` |
| `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASS` | kosong, `587`, – , – | Server email. `SMTP_HOST` kosong = email hanya dicetak di log |
| `MAIL_FROM` | `Aksara Library <no-reply@localhost>` | Pengirim; harus alamat yang terverifikasi di penyedia SMTP |
| `GEMINI_API_KEY` | kosong | Chatbot. Kosong = chatbot nonaktif |
| `GEMINI_LLM_MODEL` `GEMINI_EMBEDDING_MODEL` | `gemini-3.1-flash-lite`, `gemini-embedding-2` | Ganti model embedding membutuhkan `npm run index:books -- --force` |

Konstanta tetap di `src/config/constants.ts`: maksimal 2 pinjaman aktif, batas tunggu foto 10 detik, parameter OTP (6 digit, 5 menit, jeda 30 detik, 5 kirim per jam, 5 percobaan, token 10 menit), dan parameter verifikasi visual.

---

## 14. Catatan dan batasan

Hal-hal berikut perlu diketahui sebelum membuat implementasi sendiri.

**Keadaan di memori proses** (hilang saat backend restart; tidak dibagi antar-instance): buku yang sedang terbaca, daftar `eventId` yang sudah diproses, permintaan foto yang menunggu, dan sesi chatbot.

- Akibatnya, **backend hanya satu instance**.
- Perangkat referensi hanya mengirim event saat ada **perubahan**. Setelah backend restart, buku yang sudah ada di reader tidak diumumkan ulang sampai diangkat dan diletakkan lagi. *Saran (belum dicoba):* perangkat mengirim `TAG_DETECTED` berkala untuk tag yang masih terbaca. Backend sudah menoleransi pengulangan dengan `eventId` baru dari reader yang sama.

**Keamanan.** Hanya endpoint perangkat dan tulis katalog yang memakai `x-device-key`. `/loans`, `/returns`, `/students`, `/otp`, `/captures` (sisi aplikasi), `/photos`, `/chatbot`, dan stream SSE **terbuka** bagi siapa pun di jaringan. Aplikasi ini dirancang untuk jaringan lokal kiosk; jangan diekspos ke internet apa adanya. Stream SSE juga memuat `captureId`.

> **Set `DEVICE_API_KEY` di lingkungan sebenarnya.** Anggapan "foto ini dari kamera perangkat" hanya berlaku karena `POST /captures/{id}/photo` dilindungi `x-device-key`. Bila `DEVICE_API_KEY` kosong, siapa pun yang membuka stream SSE (yang memuat `captureId`) bisa mengunggah foto yang dicatat sebagai foto terpercaya, dan itu meniadakan perlindungan terhadap foto palsu. Hal yang sama berlaku untuk `POST /rfid/events`: tanpa kunci, siapa pun dapat memalsukan tag yang terbaca.

**Verifikasi visual.**

- Ambang belum dikalibrasi dengan foto asli dari Pi (semua angka berasal dari gambar sintetis).
- Dua salinan buku berjudul sama punya sampul identik, jadi tag yang tertukar di antara keduanya tidak terbedakan secara visual.
- OpenCV WASM berjalan di thread utama: sekitar 0,3 detik untuk verifikasi identitas dan sekitar 0,7 detik tambahan untuk cek kondisi. Pekerjaan diantrekan satu per satu. Cukup untuk satu kiosk; untuk beban lebih besar perlu worker thread.
- Cek kondisi sensitif terhadap pencahayaan dan posisi; bacalah sebagai petunjuk bagi pustakawan.

**Hasil cek kondisi belum bisa dibaca ulang lewat API.** Datanya ada di tabel `return_condition_checks` (baca langsung dari database) dan muncul sesaat di respons `/returns` serta event `return_completed`. Aplikasi pustakawan belum terhubung ke fitur ini.

**Lainnya.**

- File foto di `uploads/` (termasuk dari percobaan yang gagal) dan cache sampul tidak dibersihkan otomatis.
- Cache sampul berbasis URL: mengganti gambar pada URL yang sama tidak memperbarui cache; hapus file di `cache/covers/` atau ganti URL-nya.
- OTP hanya untuk peminjaman, tidak untuk pengembalian.
- Tidak ada perhitungan denda keterlambatan; `overdue` hanya penanda saat dibaca.

---

## 15. Mencoba tanpa perangkat keras

Semua perangkat bisa disimulasikan dengan `curl`. Untuk mencoba **tanpa kamera dan email**, minta pemilik server menyetel pada lingkungan uji:

```
VISION_MODE=off
OTP_MODE=off
```

Ganti `BACKEND` dengan alamat backend. Endpoint bertanda 🔑 (mis. `POST /rfid/events`) **wajib** menyertakan `-H 'x-device-key: <device key>'`. `NIM` dan UID di bawah hanyalah contoh; ganti dengan mahasiswa dan buku yang ada di database server.

**Terminal A**: pantau event realtime.

```bash
curl -N http://BACKEND:3000/rfid/events/stream
```

**Terminal B**: simulasikan reader dan transaksi.

```bash
# 1. Cek mahasiswa dan kuota
curl http://BACKEND:3000/students/2310101023

# 2. Buku diletakkan di reader  (terminal A menampilkan book_added)
curl -X POST http://BACKEND:3000/rfid/events \
  -H 'Content-Type: application/json' -H 'x-device-key: <device key>' \
  -d '{"eventId":"t-001","readerId":"RFID-1","uid":"724CCCF5","eventType":"TAG_DETECTED"}'

# 3. Pinjam (VISION_MODE=off dan OTP_MODE=off)
curl -X POST http://BACKEND:3000/loans \
  -H 'Content-Type: application/json' \
  -d '{"nim":"2310101023","uids":["724CCCF5"]}'

# 4. Cek pinjaman aktif untuk mengambil loanItemId
curl http://BACKEND:3000/students/2310101023/loans

# 5. Kembalikan (buku masih di reader)
curl -X POST http://BACKEND:3000/returns \
  -H 'Content-Type: application/json' \
  -d '{"nim":"2310101023","loanItemIds":["<loanItemId>"]}'

# 6. Buku diangkat dari reader
curl -X POST http://BACKEND:3000/rfid/events \
  -H 'Content-Type: application/json' -H 'x-device-key: <device key>' \
  -d '{"eventId":"t-002","readerId":"RFID-1","uid":"724CCCF5","eventType":"TAG_REMOVED"}'
```

**Mencoba alur penuh** (OTP + foto + verifikasi visual), kosongkan `VISION_MODE` dan `OTP_MODE` (atau isi `enforce`):

1. **OTP.** `POST /otp/send` mengirim kode ke email mahasiswa. Tukarkan kode itu lewat `POST /otp/verify` untuk mendapat `otpToken`. (Bila server belum memiliki SMTP, kode hanya muncul di log backend; mintalah ke pemilik server.)
2. **Foto.** Di terminal A akan muncul `capture_requested` dengan `captureId`. Jalankan `POST /captures` (menggantung hingga 10 detik), dan **sebelum itu habis** unggah foto dari terminal lain:

   ```bash
   curl -X POST http://BACKEND:3000/captures/<captureId>/photo \
     -H 'x-device-key: <device key>' -H 'Content-Type: image/jpeg' --data-binary @foto-buku.jpg
   ```

   `POST /captures` kemudian membalas `{ "photoPath": "…" }`.
3. **Pinjam.** Kirim `POST /loans` dengan `photoPath` dan `otpToken`. Agar verifikasi visual lolos, buku di `foto-buku.jpg` harus sesuai dengan sampul pada `cover_image_url` buku tersebut (bukan placeholder).

**Menulis klien sendiri.** Urutan minimal untuk implementasi baru:

- *Perangkat:* kirim event RFID dengan `eventId` unik dan antrean percobaan ulang → buka stream SSE dan balas `capture_requested` dengan unggahan foto dalam 10 detik.
- *Kiosk:* ambil data mahasiswa → (peminjaman) kirim dan verifikasi OTP → minta foto → panggil `/loans` atau `/returns` dengan `photoPath` → tampilkan `error.message` bila gagal. Pada kegagalan 422 dari verifikasi visual, `otpToken` yang sama masih boleh dipakai ulang sampai 10 menit.
