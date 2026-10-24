import { app } from './app';
import { env } from './config/env';

const server = app.listen(env.port, '0.0.0.0', () => {
  console.log(`Aksara backend is running on port ${env.port}`);
});

// Bawaan Node menutup koneksi keep-alive yang menganggur setelah 5 detik, lebih cepat dari
// klien Android; koneksi yang sudah ditutup server tapi masih dipakai klien bisa membuat request macet.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
