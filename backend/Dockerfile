# syntax=docker/dockerfile:1

# ---- Tahap 1: dependensi -------------------------------------------------------
# Semua dependensi (termasuk devDependencies) dipasang karena backend dijalankan dengan
# tsx (`npm start`) dan migrasi memakai node-pg-migrate; keduanya ada di devDependencies.
# Debian (glibc), bukan Alpine: sharp memakai binary prebuilt untuk glibc.
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

# ---- Tahap 2: image akhir --------------------------------------------------------
FROM node:24-bookworm-slim
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    # Semua data yang harus bertahan saat kontainer dibuat ulang ada di /data (volume).
    UPLOAD_DIR=/data/uploads \
    COVER_CACHE_DIR=/data/cache/covers \
    # Jalankan migrasi database otomatis saat kontainer start. Matikan dengan "false".
    MIGRATE_ON_START=true

COPY --from=deps /app/node_modules ./node_modules
COPY package.json package-lock.json tsconfig.json openapi.yaml ./
COPY migrations ./migrations
COPY src ./src
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

RUN chmod +x /usr/local/bin/docker-entrypoint.sh \
    && mkdir -p /data/uploads /data/cache/covers \
    && chown -R node:node /data

# Tidak berjalan sebagai root.
USER node

VOLUME /data
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

ENTRYPOINT ["docker-entrypoint.sh"]
CMD ["node", "--import", "tsx", "src/server.ts"]
