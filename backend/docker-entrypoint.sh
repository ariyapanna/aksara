#!/bin/sh
set -e

# node-pg-migrate hanya membaca DATABASE_URL, sedangkan aplikasi memakai DB_*.
# Susun URL dari DB_* (dengan URL-encoding, jadi karakter khusus pada password aman)
# agar hanya ada satu sumber konfigurasi.
if [ -z "$DATABASE_URL" ]; then
  DATABASE_URL=$(node -e '
    const e = process.env, enc = encodeURIComponent;
    process.stdout.write(
      "postgres://" + enc(e.DB_USER || "") + ":" + enc(e.DB_PASSWORD || "") +
      "@" + (e.DB_HOST || "localhost") + ":" + (e.DB_PORT || 5432) + "/" + enc(e.DB_NAME || "")
    );
  ')
  export DATABASE_URL
fi

if [ "$MIGRATE_ON_START" = "true" ]; then
  echo "[entrypoint] Menjalankan migrasi database..."

  attempt=1
  until node_modules/.bin/node-pg-migrate up; do
    if [ "$attempt" -ge 10 ]; then
      echo "[entrypoint] Migrasi gagal setelah $attempt percobaan." >&2
      exit 1
    fi
    echo "[entrypoint] Migrasi gagal (percobaan $attempt/10), mencoba lagi dalam 3 detik..." >&2
    attempt=$((attempt + 1))
    sleep 3
  done
fi

# exec: server menjadi proses utama sehingga menerima sinyal stop dari Docker.
exec "$@"
